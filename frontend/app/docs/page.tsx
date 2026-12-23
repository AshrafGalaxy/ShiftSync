import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";

import { ShiftSyncIcon } from "@/components/brand/ShiftSyncIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Documentation",
  description:
    "Public documentation for ShiftSync's CP-SAT scheduling engine, data formats, constraints, exports, and security model.",
};

const HARD_CONSTRAINTS = [
  ["HC-1", "Shift window", "Classes are scheduled strictly within each faculty member's allowed hours."],
  ["HC-2", "Weekly hours", "Every workload receives its exact required weekly slot count."],
  ["HC-3", "Lunch exclusion", "Per-day lunch breaks stay completely clear of scheduled classes."],
  ["HC-4", "Blocked slots", "Explicit faculty unavailability slots are never assigned."],
  ["HC-5", "Faculty load cap", "Assigned weekly hours never exceed the configured contract limit."],
  ["HC-6", "Non-overlap", "No double-booking across rooms, faculty, or student groups."],
  ["HC-7", "Batch hierarchy", "Parent and child subgroup sessions (e.g., SY vs SY-A) do not collide."],
  ["HC-8", "Fatigue limit", "Prevents excessive consecutive teaching hours across contiguous slots."],
  ["HC-9", "Custom rules", "Supports FORCE_PIN, RESTRICT_TIME, and FORCE_ROOM constraints."],
] as const;

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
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
              className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              <ArrowLeft className="size-3.5" />
              Home
            </Link>
            <ThemeToggle />
            <Button asChild size="sm" variant="outline">
              <Link href="/login">Sign In</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="border-b border-border pb-8">
          <Badge variant="outline" className="mb-3 uppercase tracking-wider text-[10px]">
            Public Guide
          </Badge>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            ShiftSync Documentation
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Overview of how the Google OR-Tools CP-SAT engine models academic
            timetables, supported data inputs, exports, and multi-tenant isolation.
          </p>
        </div>

        <div className="mt-12 space-y-14">
          <section className="space-y-4">
            <h2 className="text-xl font-semibold tracking-tight">1. Canonical Class Types</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              ShiftSync uses exactly three canonical class types across forms, CSV
              imports, API schemas, and solver constraints:
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  name: "Theory",
                  detail: "Standard single-slot lectures assigned to matching theory rooms or online.",
                },
                {
                  name: "Lab",
                  detail: "Contiguous multi-hour practical blocks requiring matching lab tags and capacity. Legacy 'Practical' aliases normalize to Lab.",
                },
                {
                  name: "Tutorial",
                  detail: "Smaller group sessions respecting subgroup overlap rules and shift windows.",
                },
              ].map((t) => (
                <div key={t.name} className="rounded-xl border border-border bg-card p-4">
                  <p className="text-sm font-semibold text-foreground">{t.name}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {t.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-xl font-semibold tracking-tight">2. Hard Constraints (HC-1 to HC-9)</h2>
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Rule</th>
                    <th className="px-4 py-3 font-medium">Behavior</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {HARD_CONSTRAINTS.map(([id, rule, desc]) => (
                    <tr key={id}>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-primary tabular-nums">
                        {id}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                        {rule}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Domain pruning filters rooms by required tags and capacity before solving.
              When no physical room fits, workloads can degrade to amber{" "}
              <strong className="font-medium text-foreground">Ghost-Room (TBD)</strong>{" "}
              overflow slots instead of failing the full schedule silently. Soft objectives
              minimize ghost-room assignments, late-start slots, idle gaps, and daily
              peak load imbalance.
            </p>
          </section>

          <section className="grid gap-6 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-6 space-y-2.5">
              <h2 className="text-base font-semibold tracking-tight">3. Onboarding &amp; Data Input</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                <li>Upload CSV files with live preview and field validation.</li>
                <li>Paste structured tables directly into the Spreadsheet Editor.</li>
                <li>Manage faculty, rooms, and workloads in CRUD forms and grids.</li>
                <li>Save and reapply constraint templates per institution.</li>
                <li>Explore three built-in demo presets before importing live data.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 space-y-2.5">
              <h2 className="text-base font-semibold tracking-tight">4. Exports &amp; Integrations</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                <li>Excel (<code>.xlsx</code>) exports for master timetables and heatmaps.</li>
                <li>Printable PDF view from the browser with print styling.</li>
                <li>Timezone-aware iCal (<code>.ics</code>) calendar exports.</li>
                <li>Optional Google Calendar OAuth sync with weekly recurrence.</li>
                <li>Opt-in SMTP email notifications for substitute workflows.</li>
              </ul>
            </div>
          </section>

          <section className="grid gap-6 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-6 space-y-2.5">
              <h2 className="text-base font-semibold tracking-tight">5. Multi-Tenant Security</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Institutional records are scoped by <code>institution_id</code> via
                PostgreSQL Row Level Security (RLS). Privileged operations — institution
                bootstrap, solver requests, OAuth token handling, email dispatch, and
                account deletion — execute inside authenticated server route handlers.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 space-y-2.5">
              <h2 className="text-base font-semibold tracking-tight">6. Source &amp; Self-Hosting</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                ShiftSync is built with Next.js 16, FastAPI, Python 3.11, PostgreSQL,
                and Google OR-Tools CP-SAT under the MIT License. See the repository for
                setup instructions, environment variables, and local tests.
              </p>
              <a
                href="https://github.com/ahmwx/ShiftSync"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              >
                View on GitHub
                <ExternalLink className="size-3.5" />
              </a>
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-muted/40 p-6 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                Ready to configure your institution?
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Create an administrator workspace or sign in to access the full in-app guide.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <Button asChild variant="outline">
                <Link href="/login">Sign In</Link>
              </Button>
              <Button asChild>
                <Link href="/register">
                  Get Started
                  <ArrowRight className="ml-2 size-4" />
                </Link>
              </Button>
            </div>
          </section>
        </div>

        <footer className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground">
          <div className="flex items-center gap-5">
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Terms of Service
            </Link>
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              Privacy Policy
            </Link>
          </div>
          <p>© 2026 ShiftSync</p>
        </footer>
      </main>
    </div>
  );
}
