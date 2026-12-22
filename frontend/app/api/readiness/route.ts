import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { checkRateLimit, getBackendApiConfig, verifySameOrigin } from "@/lib/security";

const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;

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

        const rate = checkRateLimit(`readiness:${user.id}`, 30, 60_000);
        if (!rate.ok) {
            return NextResponse.json(
                { error: "Too many readiness checks. Please slow down." },
                { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
            );
        }

        const rawText = await req.text();
        if (rawText.length > MAX_PAYLOAD_BYTES) {
            return NextResponse.json({ error: "Payload too large" }, { status: 413 });
        }

        let payload: unknown;
        try {
            payload = JSON.parse(rawText);
        } catch {
            return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
        }

        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
            return NextResponse.json({ error: "Payload must be a JSON object" }, { status: 400 });
        }

        const { baseUrl, headers } = getBackendApiConfig();
        const pythonRes = await fetch(`${baseUrl}/api/v1/readiness`, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(20_000),
        });

        const data = await pythonRes.json().catch(() => ({}));
        return NextResponse.json(data, { status: pythonRes.status });
    } catch (err: unknown) {
        console.error("[readiness] Proxy error:", err);
        return NextResponse.json({ error: "Readiness check failed." }, { status: 500 });
    }
}
