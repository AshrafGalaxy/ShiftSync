import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import {
  buildInviteUrl,
  computeInviteExpiresAt,
  computeInviteStatus,
  CreateInviteSchema,
  generateInviteToken,
  hashInviteToken,
} from "@/lib/invites";

const SAFE_INVITE_COLUMNS =
  "id, role, email, batch_group, max_uses, uses_count, expires_at, revoked_at, created_at";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, institution_id")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || profile.role !== "admin" || !profile.institution_id) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return {
    supabase,
    userId: user.id,
    institutionId: profile.institution_id as string,
  };
}

function resolveRequestBaseUrl(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const origin = req.headers.get("origin");
  if (origin) return origin.replace(/\/+$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : "http://localhost:3000";
}

export async function GET() {
  const ctx = await requireAdmin();
  if ("error" in ctx) return ctx.error;

  const { data, error } = await ctx.supabase
    .from("institution_invites")
    .select(SAFE_INVITE_COLUMNS)
    .eq("institution_id", ctx.institutionId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[api/invites] GET error:", error.message);
    return NextResponse.json({ error: "Failed to load invites." }, { status: 500 });
  }

  const nowMs = Date.now();
  const invites = (data ?? []).map((row) => ({
    ...row,
    status: computeInviteStatus(row, nowMs),
  }));

  return NextResponse.json({ invites });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const ctx = await requireAdmin();
  if ("error" in ctx) return ctx.error;

  const rate = checkRateLimit(`invite_create:${ctx.userId}`, 30, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Too many invite requests. Please wait before creating more." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = CreateInviteSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstErr = parsed.error.issues[0]?.message ?? "Invalid invite details.";
    return NextResponse.json({ error: firstErr }, { status: 400 });
  }

  const normalizedEmail = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  const normalizedBatch =
    parsed.data.role === "student" && parsed.data.batchGroup
      ? parsed.data.batchGroup
      : null;
  // Email-locked invites are always single-use for safety.
  const maxUses = normalizedEmail ? 1 : (parsed.data.maxUses ?? 1);
  const rawToken = generateInviteToken();
  const tokenHash = hashInviteToken(rawToken);
  const expiresAt = computeInviteExpiresAt(parsed.data.expiresIn);

  const { data: inserted, error: insertError } = await ctx.supabase
    .from("institution_invites")
    .insert({
      institution_id: ctx.institutionId,
      role: parsed.data.role,
      token_hash: tokenHash,
      email: normalizedEmail,
      batch_group: normalizedBatch,
      max_uses: maxUses,
      expires_at: expiresAt,
      created_by: ctx.userId,
    })
    .select(SAFE_INVITE_COLUMNS)
    .single();

  if (insertError || !inserted) {
    console.error("[api/invites] POST error:", insertError?.message);
    return NextResponse.json({ error: "Failed to create invite link." }, { status: 500 });
  }

  const inviteUrl = buildInviteUrl(resolveRequestBaseUrl(req), rawToken);

  return NextResponse.json(
    {
      invite: { ...inserted, status: computeInviteStatus(inserted) },
      inviteUrl,
    },
    { status: 201 }
  );
}
