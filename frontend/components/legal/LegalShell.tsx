import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { ShiftSyncIcon } from "@/components/brand/ShiftSyncIcon";
import { ThemeToggle } from "@/components/ThemeToggle";

interface LegalShellProps {
  readonly title: string;
  readonly summary: string;
  readonly lastUpdated: string;
  readonly active: "terms" | "privacy";
  readonly children: React.ReactNode;
}

export function LegalShell({
  title,
  summary,
  lastUpdated,
  active,
  children,
}: LegalShellProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ShiftSyncIcon size={30} variant="tile" />
            <span className="text-base font-semibold tracking-tight text-foreground">
              ShiftSync
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Home
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="border-b border-border pb-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Legal
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {summary}
          </p>
          <p className="mt-4 text-xs text-muted-foreground tabular-nums">
            Last updated: {lastUpdated}
          </p>
        </div>

        <article className="mt-10 space-y-10 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          {children}
        </article>

        <footer className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground">
          <div className="flex items-center gap-5">
            <Link
              href="/terms"
              className={
                active === "terms"
                  ? "font-medium text-foreground"
                  : "transition-colors hover:text-foreground"
              }
            >
              Terms of Service
            </Link>
            <Link
              href="/privacy"
              className={
                active === "privacy"
                  ? "font-medium text-foreground"
                  : "transition-colors hover:text-foreground"
              }
            >
              Privacy Policy
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="transition-colors hover:text-foreground">
              Sign In
            </Link>
            <Link href="/register" className="transition-colors hover:text-foreground">
              Create Account
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}

export function LegalSection({
  heading,
  children,
}: {
  readonly heading: string;
  readonly children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight text-foreground">
        {heading}
      </h2>
      {children}
    </section>
  );
}
