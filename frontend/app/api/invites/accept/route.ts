import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import { AcceptInviteSchema, hashInviteToken } from "@/lib/invites";

function mapRpcError(message: string): { status: number; error: string } {
  const lower = message.toLowerCase();
  if (lower.includes("not found")) {
    return { status: 404, error: "Invite link is invalid or no longer exists." };
  }
  if (lower.includes("email")) {
    return { status: 403, error: "This invite link is locked to a different email address." };
  }
  if (lower.includes("another institution")) {
    return { status: 409, error: "This account already belongs to another institution." };
  }
  if (lower.includes("administrators cannot redeem")) {
    return { status: 403, error: "Administrators cannot redeem faculty or student invites." };
  }
  if (
    lower.includes("revoked") ||
    lower.includes("expired") ||
    lower.includes("maximum uses")
  ) {
    return { status: 410, error: message };
  }
  return { status: 400, error: "Could not redeem invite link." };
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rate = checkRateLimit(`invite_accept:${ip}`, 10, 60_000);
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Too many invite attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = AcceptInviteSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message ?? "Invalid invite details.";
      return NextResponse.json({ error: firstErr }, { status: 400 });
    }

    const { token, fullName, password } = parsed.data;
    const email = parsed.data.email.toLowerCase();
    const tokenHash = hashInviteToken(token);
    const admin = createAdminClient();

    // 1. Pre-flight check so invalid/expired tokens never create orphan auth users.
    const { data: invite, error: lookupError } = await admin
      .from("institution_invites")
      .select("id, email, expires_at, revoked_at, uses_count, max_uses")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (lookupError) {
      console.error("[api/invites/accept] Lookup error:", lookupError.message);
      return NextResponse.json({ error: "Failed to verify invite link." }, { status: 500 });
    }
    if (!invite) {
      return NextResponse.json({ error: "Invite link is invalid." }, { status: 404 });
    }
    if (invite.revoked_at) {
      return NextResponse.json({ error: "Invite link has been revoked." }, { status: 410 });
    }
    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Invite link has expired." }, { status: 410 });
    }
    if (invite.uses_count >= invite.max_uses) {
      return NextResponse.json(
        { error: "Invite link has reached its maximum uses." },
        { status: 410 }
      );
    }
    if (invite.email && invite.email.trim().toLowerCase() !== email) {
      return NextResponse.json(
        { error: "This invite link is locked to a different email address." },
        { status: 403 }
      );
    }

    // 2. Create auth account with no client-supplied role or institution metadata.
    const { data: userData, error: userError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
      user_metadata: { full_name: fullName },
    });

    if (userError || !userData.user) {
      const msg = userError?.message || "Could not create account.";
      const status = msg.toLowerCase().includes("already") ? 409 : 400;
      return NextResponse.json({ error: msg }, { status });
    }

    const userId = userData.user.id;

    // 3. Ensure profile row exists without trusting or setting privileged fields.
    const { error: profileUpsertError } = await admin.from("profiles").upsert(
      {
        id: userId,
        full_name: fullName,
        email,
      },
      { onConflict: "id" }
    );

    if (profileUpsertError) {
      await admin.auth.admin.deleteUser(userId).catch(() => {});
      console.error("[api/invites/accept] Profile setup error:", profileUpsertError.message);
      return NextResponse.json({ error: "Failed to initialize account profile." }, { status: 500 });
    }

    // 4. Atomically lock, validate, increment use count, and assign locked role/institution.
    const { data: redeemed, error: rpcError } = await admin.rpc(
      "redeem_institution_invite",
      {
        p_token_hash: tokenHash,
        p_user_id: userId,
        p_user_email: email,
      }
    );

    if (rpcError || !redeemed) {
      await admin.auth.admin.deleteUser(userId).catch(() => {});
      const mapped = mapRpcError(rpcError?.message || "");
      return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    }

    // 5. Best-effort email confirmation link.
    const origin = req.headers.get("origin") ?? process.env.NEXT_PUBLIC_APP_URL ?? "";
    const emailRedirectTo = origin ? `${origin}/auth/callback?next=/login` : undefined;
    await admin.auth
      .resend({
        type: "signup",
        email,
        options: emailRedirectTo ? { emailRedirectTo } : undefined,
      })
      .catch(() => {});

    return NextResponse.json(
      {
        success: true,
        role: redeemed.role,
        batchGroup: redeemed.batch_group ?? null,
        requiresEmailConfirmation: true,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[api/invites/accept] Unexpected error:", err);
    return NextResponse.json({ error: "Failed to redeem invite link." }, { status: 500 });
  }
}
