"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";

import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/utils/supabase/client";

function getHomeForRole(role: string | null | undefined): string {
  if (role === "faculty") return "/dashboard/faculty";
  if (role === "student") return "/dashboard/student";
  return "/dashboard";
}

const LOGIN_HIGHLIGHTS = [
  {
    title: "CP-SAT Constraint Solver",
    description: "Hard conflict rules paired with configurable soft optimization objectives.",
  },
  {
    title: "Tenant Isolation",
    description: "Row-level security keeps every institution's schedule and roster separate.",
  },
  {
    title: "Calendar & Export Support",
    description: "Export to Excel, PDF, CSV, iCal, or sync directly with Google Calendar.",
  },
] as const;

export default function LoginPage() {
  const [authMode, setAuthMode] = useState<"password" | "magic-link">("password");
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicSentMessage, setMagicSentMessage] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setTimeout(() => setCooldownSec((prev) => prev - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSec]);

  const switchMode = (mode: "password" | "magic-link") => {
    setAuthMode(mode);
    setError(null);
    if (mode === "password") setMagicSentMessage(null);
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Please enter your institute email address.");
      return;
    }
    setIsLoading(true);
    setError(null);
    setMagicSentMessage(null);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = typeof data.error === "string" ? data.error : "Could not send sign-in link.";
        setError(msg);
        toast.error("Request failed", { description: msg });
        return;
      }
      const msg =
        typeof data.message === "string"
          ? data.message
          : "If your institutional email is enabled for passwordless sign-in, a sign-in link has been sent.";
      setMagicSentMessage(msg);
      setCooldownSec(30);
      toast.success("Check your inbox", { description: msg });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setError(msg);
      toast.error("Request failed", { description: msg });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError || !data.user) {
        const msg = authError?.message ?? "Authentication failed.";
        setError(msg);
        toast.error("Authentication failed", { description: msg });
        setIsLoading(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();

      const destination = getHomeForRole(profile?.role);
      toast.success("Signed in successfully", { description: "Redirecting to your portal..." });
      router.push(destination);
      router.refresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred";
      setError(message);
      toast.error("Sign in failed", { description: message });
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      toast.info("Enter your email first", {
        description: "Type your institute email above, then click Forgot password.",
      });
      return;
    }
    setIsResetting(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=/dashboard/settings`;
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(trimmed, { redirectTo });
      if (resetErr) throw resetErr;
      toast.success("Reset link sent", {
        description: `Check ${trimmed} for password reset instructions.`,
      });
    } catch (err: unknown) {
      toast.error("Could not send reset email", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <AuthShell
      headline="Access your institution's scheduling engine."
      description="Sign in to manage rooms, faculty workloads, constraint templates, and generated timetables from one workspace."
      highlights={LOGIN_HIGHLIGHTS}
    >
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in to your account</h1>
        <p className="text-muted-foreground text-sm">
          Enter your institute email to open your workspace.
        </p>
      </div>

      <div className="space-y-4">
        <GoogleAuthButton label="Sign in with Google" />
        <div className="relative flex items-center justify-center">
          <div className="w-full border-t border-border" />
          <span className="bg-background text-muted-foreground absolute px-3 text-[11px] uppercase tracking-wider">
            or with email
          </span>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Sign in method"
        className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/45 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={authMode === "password"}
          onClick={() => switchMode("password")}
          className={`rounded-md py-1.5 text-xs font-semibold transition-all ${
            authMode === "password"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={authMode === "magic-link"}
          onClick={() => switchMode("magic-link")}
          className={`rounded-md py-1.5 text-xs font-semibold transition-all ${
            authMode === "magic-link"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Magic Link
        </button>
      </div>

      {authMode === "magic-link" ? (
        <form onSubmit={handleMagicLink} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {magicSentMessage && (
            <div
              role="status"
              className="border-emerald-500/30 bg-emerald-500/10 text-foreground flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-relaxed"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{magicSentMessage}</span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="magic-email">Institute Email</Label>
            <Input
              id="magic-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@college.edu"
              required
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Available for existing accounts on institutions with domain-verified magic links
              enabled.
            </p>
          </div>

          <Button type="submit" className="w-full" disabled={isLoading || cooldownSec > 0}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Sending link...
              </>
            ) : cooldownSec > 0 ? (
              <>Resend available in {cooldownSec}s</>
            ) : (
              <>
                <Mail className="mr-2 size-4" />
                Send sign-in link
              </>
            )}
          </Button>
        </form>
      ) : (
      <form onSubmit={handleLogin} className="space-y-4">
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
          <Label htmlFor="email">Institute Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@institute.edu"
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <button
              type="button"
              disabled={isResetting}
              onClick={handleForgotPassword}
              className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 transition-colors hover:underline disabled:opacity-50"
            >
              {isResetting ? "Sending..." : "Forgot password?"}
            </button>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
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

        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              Sign In
              <ArrowRight className="ml-2 size-4" />
            </>
          )}
        </Button>
      </form>
      )}

      <p className="text-muted-foreground text-center text-sm">
        New to ShiftSync?{" "}
        <Link href="/register" className="text-foreground font-medium underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>

      <p className="text-muted-foreground text-center text-xs leading-relaxed">
        By continuing, you agree to the{" "}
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
