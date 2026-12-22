import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/utils/supabase/admin";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";

const RegisterSchema = z.object({
    institutionName: z.string().trim().min(2, "Institution name must be at least 2 characters").max(150),
    email: z.string().trim().email("Please enter a valid email address").max(254),
    password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export async function POST(req: NextRequest) {
    if (!verifySameOrigin(req)) {
        return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`register:${ip}`, 5, 60_000);
    if (!rate.ok) {
        return NextResponse.json(
            { error: "Too many registration attempts. Please try again later." },
            { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
        );
    }

    try {
        const rawBody = await req.json().catch(() => null);
        const parsed = RegisterSchema.safeParse(rawBody);
        if (!parsed.success) {
            const firstErr = parsed.error.issues[0]?.message ?? "Invalid registration details.";
            return NextResponse.json({ error: firstErr }, { status: 400 });
        }

        const { institutionName, email, password } = parsed.data;
        const admin = createAdminClient();

        // 1. Create auth user cleanly (no client-supplied role metadata)
        const fullName = email.split("@")[0] || "Administrator";
        const { data: userData, error: userErr } = await admin.auth.admin.createUser({
            email,
            password,
            email_confirm: false,
            user_metadata: { full_name: fullName },
        });

        if (userErr || !userData.user) {
            const msg = userErr?.message || "Could not create account.";
            const status = msg.toLowerCase().includes("already") ? 409 : 400;
            return NextResponse.json({ error: msg }, { status });
        }

        const userId = userData.user.id;

        // 2. Create institution row atomically with rollback on failure
        const { data: instData, error: instErr } = await admin
            .from("institutions")
            .insert({
                name: institutionName,
                days_active: ["Mon", "Tue", "Wed", "Thu", "Fri"],
                time_slots: [8, 9, 10, 11, 12, 13, 14, 15, 16],
                lunch_slot: { Mon: 13, Tue: 13, Wed: 13, Thu: 13, Fri: 13 },
                max_continuous_lectures: 3,
            })
            .select("id")
            .single();

        if (instErr || !instData?.id) {
            await admin.auth.admin.deleteUser(userId).catch(() => {});
            console.error("[auth/register] Institution insert error:", instErr?.message);
            return NextResponse.json({ error: "Failed to initialize institution." }, { status: 500 });
        }

        // 3. Upsert profile as founder admin (handle_new_user trigger may have inserted row already)
        const { error: profErr } = await admin
            .from("profiles")
            .upsert(
                {
                    id: userId,
                    full_name: fullName,
                    email,
                    role: "admin",
                    institution_id: instData.id,
                },
                { onConflict: "id" }
            );

        if (profErr) {
            try { await admin.from("institutions").delete().eq("id", instData.id); } catch { /* rollback best effort */ }
            try { await admin.auth.admin.deleteUser(userId); } catch { /* rollback best effort */ }
            console.error("[auth/register] Profile bootstrap error:", profErr.message);
            return NextResponse.json({ error: "Failed to initialize administrator profile." }, { status: 500 });
        }

        // 4. Send email confirmation link via Supabase Auth (best effort)
        const origin = req.headers.get("origin") ?? process.env.NEXT_PUBLIC_APP_URL ?? "";
        const emailRedirectTo = origin ? `${origin}/auth/callback?next=/login` : undefined;
        await admin.auth.resend({
            type: "signup",
            email,
            options: emailRedirectTo ? { emailRedirectTo } : undefined,
        }).catch(() => {});

        return NextResponse.json({ success: true, requiresEmailConfirmation: true }, { status: 201 });
    } catch (err) {
        console.error("[auth/register] Unexpected error:", err);
        return NextResponse.json({ error: "Registration failed." }, { status: 500 });
    }
}
