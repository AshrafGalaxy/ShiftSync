import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";

import { AuthShell } from "@/components/auth/auth-shell";
import { InviteAcceptForm } from "@/components/auth/invite-accept-form";
import { Button } from "@/components/ui/button";
import { computeInviteStatus, hashInviteToken } from "@/lib/invites";
import { createAdminClient } from "@/utils/supabase/admin";

export const metadata: Metadata = {
  title: "Accept Invite",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const UNAVAILABLE_HIGHLIGHTS = [
  {
    title: "Protected Invitations",
    description: "Every invite link is hashed, time-limited, and bound to a single institution.",
  },
  {
    title: "Need a New Link?",
    description: "Contact your institution administrator to issue a fresh invitation.",
  },
] as const;

function InvalidInviteView({
  title,
  message,
}: {
  readonly title: string;
  readonly message: string;
}) {
  return (
    <AuthShell
      headline="This invitation cannot be used."
      description="Invite links are protected with expiry windows, usage limits, and instant revocation."
      highlights={UNAVAILABLE_HIGHLIGHTS}
    >
      <div className="space-y-4">
        <div className="bg-destructive/10 text-destructive flex size-12 items-center justify-center rounded-xl border border-destructive/25">
          <AlertCircle className="size-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-muted-foreground text-sm leading-relaxed">{message}</p>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button asChild className="flex-1">
            <Link href="/login">Go to Sign In</Link>
          </Button>
          <Button asChild variant="outline" className="flex-1">
            <Link href="/">
              <ArrowLeft className="mr-2 size-4" />
              Back Home
            </Link>
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token: rawParam } = await params;
  const token = decodeURIComponent(rawParam || "").trim();

  if (token.length < 20 || token.length > 200) {
    return (
      <InvalidInviteView
        title="Invalid invite link"
        message="This invitation link appears incomplete or malformed. Ask your administrator to send it again."
      />
    );
  }

  const tokenHash = hashInviteToken(token);
  const admin = createAdminClient();

  const { data: invite, error } = await admin
    .from("institution_invites")
    .select(
      "role, email, batch_group, max_uses, uses_count, expires_at, revoked_at, institutions(name)"
    )
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (error || !invite) {
    return (
      <InvalidInviteView
        title="Invite link not found"
        message="This invitation link does not exist or is no longer available. Ask your administrator for a new link."
      />
    );
  }

  const status = computeInviteStatus(invite);
  if (status === "revoked") {
    return (
      <InvalidInviteView
        title="Invite link revoked"
        message="Your administrator has revoked this invitation link. Request a new one to join the workspace."
      />
    );
  }
  if (status === "expired") {
    return (
      <InvalidInviteView
        title="Invite link expired"
        message="This invitation link has passed its expiration date. Ask your administrator to send a fresh invite."
      />
    );
  }
  if (status === "exhausted") {
    return (
      <InvalidInviteView
        title="Invite link already used"
        message="This invitation link has reached its maximum number of redemptions. Request a new link if you still need access."
      />
    );
  }

  const instRaw = invite.institutions as { name?: string } | { name?: string }[] | null;
  const institutionName = Array.isArray(instRaw)
    ? (instRaw[0]?.name ?? "Your Institution")
    : (instRaw?.name ?? "Your Institution");

  const role = invite.role === "faculty" ? "faculty" : "student";

  return (
    <InviteAcceptForm
      token={token}
      institutionName={institutionName}
      role={role}
      batchGroup={invite.batch_group ?? null}
      lockedEmail={invite.email ?? null}
      expiresAt={invite.expires_at}
    />
  );
}
