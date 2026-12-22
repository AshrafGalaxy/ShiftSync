import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

const DeleteAccountSchema = z.object({
    confirm: z.literal("DELETE"),
});

export async function DELETE(req: NextRequest) {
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
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const rate = checkRateLimit(`account-delete:${user.id}`, 3, 60_000);
        if (!rate.ok) {
            return NextResponse.json(
                { error: "Too many requests. Please try again later." },
                { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
            );
        }

        const rawBody = await req.json().catch(() => null);
        const parsed = DeleteAccountSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                { error: "Confirmation required to delete account." },
                { status: 400 }
            );
        }

        const admin = createAdminClient();
        const { data: profile, error: profileErr } = await admin
            .from("profiles")
            .select("institution_id, role")
            .eq("id", user.id)
            .single();

        if (profileErr || !profile) {
            return NextResponse.json({ error: "Account profile not found." }, { status: 404 });
        }

        const instId = profile.institution_id;

        if (instId && profile.role === "admin") {
            const { data: memberProfiles, error: membersErr } = await admin
                .from("profiles")
                .select("id")
                .eq("institution_id", instId);

            if (membersErr) {
                console.error("[account] Failed to fetch institution members:", membersErr.message);
                return NextResponse.json({ error: "Failed to delete institution." }, { status: 500 });
            }

            const orderedDeletes = [
                admin.from("substitutions").delete().eq("institution_id", instId),
                admin.from("substitute_requests").delete().eq("institution_id", instId),
                admin.from("generated_timetables").delete().eq("institution_id", instId),
                admin.from("constraint_templates").delete().eq("institution_id", instId),
                admin.from("workloads").delete().eq("institution_id", instId),
                admin.from("rooms").delete().eq("institution_id", instId),
                admin.from("faculty_settings").delete().eq("institution_id", instId),
            ];

            for (const op of orderedDeletes) {
                const { error } = await op;
                if (error) {
                    console.error("[account] Institution data delete failed:", error.message);
                    return NextResponse.json({ error: "Failed to delete institution data." }, { status: 500 });
                }
            }

            const { error: profDelErr } = await admin
                .from("profiles")
                .delete()
                .eq("institution_id", instId);
            if (profDelErr) {
                console.error("[account] Profiles delete failed:", profDelErr.message);
                return NextResponse.json({ error: "Failed to delete institution profiles." }, { status: 500 });
            }

            const { error: instDelErr } = await admin
                .from("institutions")
                .delete()
                .eq("id", instId);
            if (instDelErr) {
                console.error("[account] Institution delete failed:", instDelErr.message);
                return NextResponse.json({ error: "Failed to delete institution." }, { status: 500 });
            }

            // Delete auth accounts for all institution members (calling admin last)
            const memberIds = (memberProfiles ?? []).map((p) => p.id).filter((id) => id !== user.id);
            const authErrors: string[] = [];
            for (const memberId of memberIds) {
                const { error: mDelErr } = await admin.auth.admin.deleteUser(memberId);
                if (mDelErr) authErrors.push(mDelErr.message);
            }
            if (authErrors.length > 0) {
                console.error("[account] Member auth cleanup errors:", authErrors.join("; "));
                return NextResponse.json(
                    { error: "Institution deleted, but some member auth accounts could not be removed." },
                    { status: 500 }
                );
            }
        } else {
            const { error: profDelErr } = await admin.from("profiles").delete().eq("id", user.id);
            if (profDelErr) {
                console.error("[account] Profile delete failed:", profDelErr.message);
                return NextResponse.json({ error: "Failed to delete profile." }, { status: 500 });
            }
        }

        const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
        if (delErr) {
            console.error("[account] Calling auth delete failed:", delErr.message);
            return NextResponse.json({ error: "Failed to delete auth account." }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (err: unknown) {
        console.error("[account] Unexpected delete error:", err);
        return NextResponse.json({ error: "Failed to delete account." }, { status: 500 });
    }
}
