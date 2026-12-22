import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

export async function GET() {
    try {
        const supabase = await createClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json({ connected: false }, { status: 401 });
        }

        const {
            data: { session },
        } = await supabase.auth.getSession();

        if (session?.provider_token) {
            return NextResponse.json({ connected: true, source: "session" });
        }

        try {
            const admin = createAdminClient();
            const { data: storedToken } = await admin.rpc("get_google_oauth_token", {
                p_user_id: user.id,
            });
            return NextResponse.json({
                connected: Boolean(storedToken),
                source: storedToken ? "stored" : "none",
            });
        } catch {
            return NextResponse.json({ connected: false, source: "none" });
        }
    } catch (err) {
        console.error("[calendar/status] Error:", err);
        return NextResponse.json({ connected: false }, { status: 500 });
    }
}
