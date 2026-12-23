"use client";

import { DM_Sans, Outfit } from "next/font/google";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const TRIAL_OPTIONS = [
  {
    id: "1",
    name: "Plus Jakarta Sans",
    note: "Current body font · zero extra load",
    className: "font-sans",
  },
  {
    id: "2",
    name: "DM Sans",
    note: "Balanced minimalist · soft geometric pairing",
    className: dmSans.className,
  },
  {
    id: "3",
    name: "Outfit",
    note: "Modern rounded geometric · lighter weight",
    className: outfit.className,
  },
] as const;

export function FontTrialStrip() {
  return (
    <section className="my-12 rounded-2xl border border-dashed border-primary/40 bg-card p-6 sm:p-8">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Final Font Trial (Lighter Weights)
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">
            Compare Medium (500) &amp; Semibold (600)
          </h2>
        </div>
        <p className="text-xs text-muted-foreground">
          Reply with 1, 2, or 3 (plus 500 or 600) to apply globally and remove this strip.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {TRIAL_OPTIONS.map((opt) => (
          <div
            key={opt.id}
            className="rounded-xl border border-border bg-background p-5"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-primary text-[11px] font-semibold text-primary-foreground">
                {opt.id}
              </span>
              <span className="truncate text-xs font-medium text-foreground">
                {opt.name}
              </span>
            </div>

            <div className={`${opt.className} space-y-4 tabular-nums`}>
              <div>
                <p className="mb-1 text-[10px] font-sans uppercase tracking-wider text-muted-foreground">
                  Medium (500)
                </p>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-medium tracking-tight text-foreground">
                    12s
                  </span>
                  <span className="text-2xl font-medium tracking-tight text-primary">
                    0%
                  </span>
                </div>
                <p className="mt-1 text-base font-medium tracking-tight text-foreground">
                  9 · 40 · 156 · 2026
                </p>
                <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                  CS-301 · Step 01 · Dr. Sharma
                </p>
              </div>

              <div className="border-t border-border pt-3">
                <p className="mb-1 text-[10px] font-sans uppercase tracking-wider text-muted-foreground">
                  Semibold (600)
                </p>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-semibold tracking-tight text-foreground">
                    12s
                  </span>
                  <span className="text-2xl font-semibold tracking-tight text-primary">
                    0%
                  </span>
                </div>
                <p className="mt-1 text-base font-semibold tracking-tight text-foreground">
                  9 · 40 · 156 · 2026
                </p>
                <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                  CS-301 · Step 01 · Dr. Sharma
                </p>
              </div>
            </div>

            <p className="mt-4 border-t border-border pt-2.5 text-[11px] leading-snug text-muted-foreground">
              {opt.note}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
