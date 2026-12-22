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

        const rate = checkRateLimit(`generate:${user.id}`, 5, 60_000);
        if (!rate.ok) {
            return NextResponse.json(
                { error: "Too many generation requests. Please wait before retrying." },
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

        const instId = profile.institution_id;
        const { baseUrl, headers } = getBackendApiConfig();

        // 1. Call Python solver backend
        const pythonRes = await fetch(`${baseUrl}/api/v1/generate`, {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(120_000),
        });

        const data = await pythonRes.json().catch(() => ({}));

        if (!pythonRes.ok) {
            const detail = data.detail || data;
            let errorMsg = "Unknown error";
            if (typeof detail === "string") errorMsg = detail;
            else if (detail?.message) errorMsg = detail.message;
            else if (detail?.validation_errors) errorMsg = (detail.validation_errors as string[]).join(" | ");
            else errorMsg = JSON.stringify(detail);

            const { error: logErr } = await supabase.from("generated_timetables").insert({
                institution_id: instId,
                is_active: false,
                matrix_data: {
                    error: errorMsg,
                    diagnosis: detail?.diagnosis ?? null,
                    progress_log: detail?.progress_log ?? [],
                },
                status: "failed",
                error_message: errorMsg,
            });
            if (logErr) {
                console.error("[generate] Failed to log failed run:", logErr.message);
            }

            return NextResponse.json(detail, { status: pythonRes.status });
        }

        // 2. Atomically deactivate previous active rows and publish the new timetable
        const { data: publishedId, error: publishErr } = await supabase.rpc(
            "publish_generated_timetable",
            {
                p_matrix_data: {
                    ...data,
                    progress_log: data.progress_log || [],
                    optimality_score: data.optimality_score ?? null,
                },
                p_status: data.status || "success",
            }
        );

        if (publishErr) {
            console.error("[generate] Publish RPC error:", publishErr.message);
            return NextResponse.json(
                { error: "Failed to save generated timetable." },
                { status: 500 }
            );
        }

        return NextResponse.json({ ...data, timetable_id: publishedId });
    } catch (err: unknown) {
        console.error("[generate] Proxy error:", err);
        return NextResponse.json({ error: "Timetable generation failed." }, { status: 500 });
    }
}
