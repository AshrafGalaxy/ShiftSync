import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

const CalendarPushSchema = z.object({
    timetable_id: z.string().uuid().optional(),
});

const DAY_INFO: Record<string, { byday: string; offset: number }> = {
    mon: { byday: "MO", offset: 0 },
    tue: { byday: "TU", offset: 1 },
    wed: { byday: "WE", offset: 2 },
    thu: { byday: "TH", offset: 3 },
    fri: { byday: "FR", offset: 4 },
    sat: { byday: "SA", offset: 5 },
    sun: { byday: "SU", offset: 6 },
};

interface CalendarSlot {
    workload_id?: string;
    day: string;
    time_slot: number;
    type?: string;
    subject: string;
    room?: string;
    faculty_name?: string;
    faculty_id?: string;
    targets?: string[];
}

interface MergedEventBlock {
    dayKey: string;
    byday: string;
    startDate: string;
    startHour: number;
    endHour: number;
    slot: CalendarSlot;
}

function getNextMondayDate(now: Date): Date {
    const day = now.getDay();
    const diffToMonday = day === 0 ? 1 : (day === 1 ? 0 : 8 - day);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
}

function formatIsoDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function toBase32HexId(input: string): string {
    // Deterministic Google Calendar event ID (only [a-v0-9], 5..1024 chars)
    const alphabet = "0123456789abcdefghijklmnopqrstuv";
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
        const ch = input.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
        h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
    const combined = `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
    let out = "ss";
    for (let i = 0; i < combined.length; i++) {
        out += alphabet[parseInt(combined[i], 16) % 32];
    }
    return out;
}

function mergeContiguousBlocks(schedule: CalendarSlot[], anchorMonday: Date): MergedEventBlock[] {
    const groups = new Map<string, CalendarSlot[]>();
    for (const slot of schedule) {
        const dayKey = (slot.day || "").trim().toLowerCase().slice(0, 3);
        if (!DAY_INFO[dayKey]) continue;
        const groupKey = JSON.stringify([
            dayKey,
            slot.workload_id ?? slot.subject,
            slot.room ?? "",
            slot.faculty_id ?? slot.faculty_name ?? "",
            slot.type ?? "",
            (slot.targets ?? []).slice().sort().join(","),
        ]);
        const list = groups.get(groupKey) ?? [];
        list.push(slot);
        groups.set(groupKey, list);
    }

    const blocks: MergedEventBlock[] = [];
    for (const items of groups.values()) {
        items.sort((a, b) => a.time_slot - b.time_slot);
        const dayKey = items[0].day.trim().toLowerCase().slice(0, 3);
        const info = DAY_INFO[dayKey];
        const dateObj = new Date(
            anchorMonday.getFullYear(),
            anchorMonday.getMonth(),
            anchorMonday.getDate() + info.offset
        );
        const startDate = formatIsoDate(dateObj);

        let curStart = items[0].time_slot;
        let curEnd = items[0].time_slot + 1;
        for (let i = 1; i < items.length; i++) {
            const s = items[i].time_slot;
            if (s === curEnd) {
                curEnd = s + 1;
            } else {
                blocks.push({ dayKey, byday: info.byday, startDate, startHour: curStart, endHour: curEnd, slot: items[i - 1] });
                curStart = s;
                curEnd = s + 1;
            }
        }
        blocks.push({ dayKey, byday: info.byday, startDate, startHour: curStart, endHour: curEnd, slot: items[items.length - 1] });
    }
    return blocks;
}

async function resolveAccessToken(
    userId: string,
    sessionToken?: string | null
): Promise<string | null> {
    if (sessionToken) return sessionToken;

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) return null;

    const admin = createAdminClient();
    const { data: refreshToken } = await admin.rpc("get_google_oauth_token", {
        p_user_id: userId,
    });
    if (!refreshToken || typeof refreshToken !== "string") return null;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: "refresh_token",
        }),
        signal: AbortSignal.timeout(10_000),
    });

    if (!tokenRes.ok) {
        console.error("[calendar/push] Failed to refresh Google token:", tokenRes.status);
        return null;
    }

    const tokenData = await tokenRes.json().catch(() => null);
    return typeof tokenData?.access_token === "string" ? tokenData.access_token : null;
}

export async function POST(req: NextRequest) {
    if (!verifySameOrigin(req)) {
        return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
    }

    try {
        const supabase = await createClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
        }

        const { data: profile, error: profileErr } = await supabase
            .from("profiles")
            .select("institution_id, role")
            .eq("id", user.id)
            .single();

        if (profileErr || !profile?.institution_id) {
            return NextResponse.json({ error: "No institution configured" }, { status: 400 });
        }

        if (profile.role !== "admin") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const rate = checkRateLimit(`calendar:${user.id}`, 5, 60_000);
        if (!rate.ok) {
            return NextResponse.json(
                { error: "Too many calendar sync requests. Please try again later." },
                { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
            );
        }

        const {
            data: { session },
        } = await supabase.auth.getSession();

        const accessToken = await resolveAccessToken(user.id, session?.provider_token);
        if (!accessToken) {
            return NextResponse.json(
                { error: "No valid Google Calendar token found. Please connect or reconnect Google Calendar in Settings." },
                { status: 403 }
            );
        }

        const rawBody = await req.json().catch(() => ({}));
        const parsed = CalendarPushSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
        }

        const { timetable_id } = parsed.data;

        const { data: inst } = await supabase
            .from("institutions")
            .select("timezone")
            .eq("id", profile.institution_id)
            .single();
        const timeZone = inst?.timezone || "Asia/Kolkata";

        let query = supabase
            .from("generated_timetables")
            .select("id, matrix_data, created_at, status")
            .eq("institution_id", profile.institution_id)
            .in("status", ["success", "success_with_overflow"]);

        if (timetable_id) {
            query = query.eq("id", timetable_id);
        } else {
            query = query.eq("is_active", true).order("created_at", { ascending: false }).limit(1);
        }

        const { data: tt } = await query.maybeSingle();
        if (!tt?.matrix_data?.schedule) {
            return NextResponse.json({ error: "No active timetable found" }, { status: 404 });
        }

        const schedule: CalendarSlot[] = tt.matrix_data.schedule;
        const anchorMonday = getNextMondayDate(new Date());
        const blocks = mergeContiguousBlocks(schedule, anchorMonday);
        const results = { created: 0, updated: 0, failed: 0, errors: [] as string[] };

        for (const block of blocks) {
            const { slot, byday, startDate, startHour, endHour } = block;
            const eventId = toBase32HexId(
                `${profile.institution_id}:${tt.id}:${block.dayKey}:${startHour}:${slot.workload_id ?? slot.subject}:${slot.room ?? ""}`
            );

            const startStr = `${String(startHour).padStart(2, "0")}:00:00`;
            const endStr = `${String(endHour).padStart(2, "0")}:00:00`;
            const event = {
                id: eventId,
                summary: `[${slot.type ?? "Class"}] ${slot.subject}`,
                location: slot.room ?? "",
                description: [
                    `Faculty: ${slot.faculty_name ?? slot.faculty_id ?? "TBD"}`,
                    `Batches: ${(slot.targets ?? []).join(", ")}`,
                    `Type: ${slot.type ?? "-"}`,
                    `Generated by ShiftSync`,
                ].join("\n"),
                start: { dateTime: `${startDate}T${startStr}`, timeZone },
                end: { dateTime: `${startDate}T${endStr}`, timeZone },
                recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${byday}`],
                colorId: slot.type === "Lab" || slot.type === "Practical" ? "2" : slot.type === "Tutorial" ? "3" : "1",
                extendedProperties: {
                    private: {
                        shiftsync_timetable_id: tt.id,
                        shiftsync_institution_id: profile.institution_id,
                    },
                },
            };

            const createRes = await fetch(
                "https://www.googleapis.com/calendar/v3/calendars/primary/events",
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(event),
                    signal: AbortSignal.timeout(15_000),
                }
            );

            if (createRes.ok) {
                results.created++;
            } else if (createRes.status === 409) {
                // Idempotent update if event already exists
                const updateRes = await fetch(
                    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`,
                    {
                        method: "PUT",
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify(event),
                        signal: AbortSignal.timeout(15_000),
                    }
                );
                if (updateRes.ok) {
                    results.updated++;
                } else {
                    results.failed++;
                    const errBody = await updateRes.json().catch(() => ({}));
                    results.errors.push(`${slot.subject} (${slot.day}): ${errBody?.error?.message ?? updateRes.status}`);
                }
            } else {
                results.failed++;
                const errBody = await createRes.json().catch(() => ({}));
                results.errors.push(`${slot.subject} (${slot.day}): ${errBody?.error?.message ?? createRes.status}`);
            }
        }

        if (results.created === 0 && results.updated === 0 && results.failed > 0) {
            return NextResponse.json(
                { success: false, message: "Failed to push events to Google Calendar.", ...results },
                { status: 502 }
            );
        }

        return NextResponse.json({
            success: true,
            message: `Synced ${results.created} new and ${results.updated} updated event(s) to Google Calendar.`,
            ...results,
        });
    } catch (err: unknown) {
        console.error("[calendar/push] Error:", err);
        return NextResponse.json({ error: "Calendar sync failed." }, { status: 500 });
    }
}
