import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifySameOrigin } from "@/lib/security";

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
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const admin = createAdminClient();
        const { error: delErr } = await admin.rpc("delete_google_oauth_token", {
            p_user_id: user.id,
        });
        if (delErr) {
            console.error("[calendar/disconnect] Failed:", delErr.message);
            return NextResponse.json({ error: "Failed to disconnect Google Calendar." }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error("[calendar/disconnect] Error:", err);
        return NextResponse.json({ error: "Failed to disconnect Google Calendar." }, { status: 500 });
    }
}
