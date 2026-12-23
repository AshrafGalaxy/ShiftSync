"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const REGISTER_HIGHLIGHTS = [
  {
    title: "Dedicated Workspace",
    description: "Row-level security isolates every institution's data from day one.",
  },
  {
    title: "Structured Onboarding",
    description: "Upload rooms, faculty, and workloads via CSV, paste, or guided forms.",
  },
  {
    title: "Role-Based Access",
    description: "Dedicated portals for administrators, faculty members, and students.",
  },
] as const;

export default function RegisterPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [institutionName, setInstitutionName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    },
    []
  );

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedInst = institutionName.trim();
    const trimmedEmail = email.trim();
    if (trimmedInst.length < 2) {
      setError("Institution name must be at least 2 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      toast.error("Password mismatch", { description: "Passwords do not match" });
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      toast.error("Weak password", { description: "Password must be at least 8 characters" });
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institutionName: trimmedInst,
          email: trimmedEmail,
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Registration failed.";
        setError(msg);
        toast.error("Registration failed", { description: msg });
        setIsLoading(false);
        return;
      }

      setSuccess(true);
      toast.success("Registration successful!", {
        description: "Check your email to confirm your account.",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred";
      setError(message);
      toast.error("Registration error", { description: message });
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <AuthShell
        headline="Your institution workspace is ready."
        description="Verify your email address to activate your administrator account and begin configuring schedules."
        highlights={REGISTER_HIGHLIGHTS}
      >
        <div className="space-y-4">
          <div className="bg-muted flex size-12 items-center justify-center rounded-xl border">
            <CheckCircle2 className="size-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">Verify your email</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              We&apos;ve sent a confirmation link to{" "}
              <span className="text-foreground font-medium">{email.trim()}</span>. Click the link
              in your inbox to activate your account before signing in.
            </p>
          </div>
          <Button asChild className="w-full">
            <Link href="/login">
              Back to Sign In
              <ArrowRight className="ml-2 size-4" />
            </Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      headline="Start your institution's scheduling workspace."
      description="Create an administrator account to onboard rooms, faculty, and academic workloads in minutes."
      highlights={REGISTER_HIGHLIGHTS}
    >
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Set up your workspace</h1>
        <p className="text-muted-foreground text-sm">
          Create an administrator account for your institution.
        </p>
      </div>

      <div className="space-y-4">
        <GoogleAuthButton label="Sign up with Google" />
        <div className="relative flex items-center justify-center">
          <div className="w-full border-t border-border" />
          <span className="bg-background text-muted-foreground absolute px-3 text-[11px] uppercase tracking-wider">
            or with email
          </span>
        </div>
      </div>

      <form onSubmit={handleRegister} className="space-y-4">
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
          <Label htmlFor="institution">Institution Name</Label>
          <Input
            id="institution"
            type="text"
            autoComplete="organization"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="e.g. Example Engineering College"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Institute Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="coordinator@institute.edu"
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
              Creating Account...
            </>
          ) : (
            <>
              Create account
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
