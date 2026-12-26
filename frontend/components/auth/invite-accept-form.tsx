"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { AuthShell } from "@/components/auth/auth-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const INVITE_HIGHLIGHTS = [
  {
    title: "Role-Locked Access",
    description: "Your account role is verified server-side from your institution's invite link.",
  },
  {
    title: "Private Workspace",
    description: "You will only see schedules and resources belonging to this institution.",
  },
  {
    title: "Single-Step Onboarding",
    description: "Confirm your email after setup and sign straight into your personal portal.",
  },
] as const;

export interface InviteAcceptFormProps {
  readonly token: string;
  readonly institutionName: string;
  readonly role: "faculty" | "student";
  readonly batchGroup: string | null;
  readonly lockedEmail: string | null;
  readonly expiresAt: string;
}

export function InviteAcceptForm({
  token,
  institutionName,
  role,
  batchGroup,
  lockedEmail,
  expiresAt,
}: InviteAcceptFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(lockedEmail ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const roleLabel = role === "faculty" ? "Faculty" : "Student";
  const expiryLabel = new Date(expiresAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          fullName: fullName.trim(),
          email: (lockedEmail ?? email).trim(),
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Could not accept invite.";
        setError(msg);
        toast.error("Invite error", { description: msg });
        setIsLoading(false);
        return;
      }

      setSuccess(true);
      toast.success("Account created!", {
        description: "Check your email to confirm your account before signing in.",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setError(msg);
      toast.error("Invite error", { description: msg });
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <AuthShell
        headline={`Welcome to ${institutionName}.`}
        description="Your role-locked account has been created. Confirm your email address to access your schedule."
        highlights={INVITE_HIGHLIGHTS}
      >
        <div className="space-y-4">
          <div className="bg-muted flex size-12 items-center justify-center rounded-xl border">
            <CheckCircle2 className="size-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">Verify your email</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              We&apos;ve sent a confirmation link to{" "}
              <span className="text-foreground font-medium">{(lockedEmail ?? email).trim()}</span>.
              Activate your {roleLabel.toLowerCase()} account before signing in.
            </p>
          </div>
          <Button asChild className="w-full">
            <Link href="/login">
              Go to Sign In
              <ArrowRight className="ml-2 size-4" />
            </Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      headline={`Join ${institutionName} on ShiftSync.`}
      description="Complete your account details below to accept your invitation and access your assigned timetable."
      highlights={INVITE_HIGHLIGHTS}
    >
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Accept invitation</h1>
        <p className="text-muted-foreground text-sm">
          Create your account using this role-locked invite link.
        </p>
      </div>

      {/* Locked invite summary */}
      <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
            <Building2 className="size-4 shrink-0 text-primary" />
            <span className="truncate">{institutionName}</span>
          </span>
          <Badge variant="secondary" className="shrink-0 gap-1">
            <ShieldCheck className="size-3 text-primary" />
            {roleLabel}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {batchGroup && (
            <span className="inline-flex items-center gap-1">
              <Lock className="size-3" />
              Batch: <strong className="text-foreground">{batchGroup}</strong>
            </span>
          )}
          <span>Valid until {expiryLabel}</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="fullName">Full Name</Label>
          <Input
            id="fullName"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="email">Email Address</Label>
            {lockedEmail && (
              <span className="text-[11px] font-medium text-muted-foreground inline-flex items-center gap-1">
                <Lock className="size-3" />
                Locked
              </span>
            )}
          </div>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={lockedEmail ?? email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={Boolean(lockedEmail)}
            disabled={Boolean(lockedEmail)}
            placeholder="you@institute.edu"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              required
              minLength={8}
              className="pr-10"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword(!showPassword)}
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 transition-colors"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm Password</Label>
          <div className="relative">
            <Input
              id="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              required
              minLength={8}
              className="pr-10"
            />
            <button
              type="button"
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 transition-colors"
            >
              {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Joining Workspace...
            </>
          ) : (
            <>
              Accept invite &amp; create account
              <ArrowRight className="ml-2 size-4" />
            </>
          )}
        </Button>
      </form>

      <p className="text-muted-foreground text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-foreground font-medium underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>

      <p className="text-muted-foreground text-center text-xs leading-relaxed">
        By creating an account, you agree to the{" "}
        <Link href="/terms" className="text-foreground underline-offset-4 hover:underline">
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="text-foreground underline-offset-4 hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </AuthShell>
  );
}
