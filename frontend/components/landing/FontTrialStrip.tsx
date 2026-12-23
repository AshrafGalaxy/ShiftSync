"use client";

import { Instrument_Sans, Space_Grotesk, DM_Sans, Outfit } from "next/font/google";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const TRIAL_OPTIONS = [
  {
    id: "1",
    name: "Plus Jakarta Sans",
    note: "Current body font · uniform, zero extra load",
    className: "font-sans",
  },
  {
    id: "2",
    name: "Instrument Sans",
    note: "Sharp neo-grotesque · clean SaaS KPI feel",
    className: instrumentSans.className,
  },
  {
    id: "3",
    name: "Space Grotesk",
    note: "Architectural geometric · crisp 0 / 1 / 4 / 9",
    className: spaceGrotesk.className,
  },
  {
    id: "4",
    name: "DM Sans",
    note: "Balanced minimalist · soft geometric pairing",
    className: dmSans.className,
  },
  {
    id: "5",
    name: "Outfit",
    note: "Modern rounded geometric · bold display stats",
    className: outfit.className,
  },
] as const;

export function FontTrialStrip() {
  return (
    <section className="my-12 rounded-2xl border border-dashed border-primary/40 bg-card p-6 sm:p-8">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Temporary Font Trial
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            Compare numeral &amp; label pairings with Plus Jakarta Sans
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Reply with 1–5 to apply globally and remove this strip.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
        {TRIAL_OPTIONS.map((opt) => (
          <div
            key={opt.id}
            className="rounded-xl border border-border bg-background p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
                {opt.id}
              </span>
              <span className="truncate text-xs font-semibold text-foreground">
                {opt.name}
              </span>
            </div>

            <div className={`${opt.className} space-y-2 tabular-nums`}>
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-foreground">
                  12s
                </span>
                <span className="text-2xl font-bold tracking-tight text-primary">
                  0%
                </span>
              </div>
              <p className="text-lg font-semibold tracking-tight text-foreground">
                9 · 40 · 156 · 2026
              </p>
              <p className="text-xs font-medium text-muted-foreground">
                CS-301 · Step 01 · Dr. Sharma
              </p>
            </div>

            <p className="mt-3 border-t border-border pt-2.5 text-[11px] leading-snug text-muted-foreground">
              {opt.note}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
