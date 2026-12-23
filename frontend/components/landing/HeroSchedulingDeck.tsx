"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";
import { Check, AlertTriangle, Sparkles, ShieldCheck } from "lucide-react";

type Stage = "scanning" | "constraints" | "solved";

interface SlotBlock {
  readonly id: string;
  readonly day: number; // 0 = Mon .. 4 = Fri
  readonly row: number; // 0 = 9AM, 1 = 10AM, 2 = 11AM, 3 = 12PM(lunch), 4 = 1PM, 5 = 2PM
  readonly span?: number; // contiguous hours (2 for lab block)
  readonly title: string;
  readonly meta: string;
  readonly kind: "theory" | "lab" | "tutorial" | "ghost";
  readonly step: number; // reveal order 0..5
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;
const HOURS = ["9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM", "4 PM"] as const;

const CONSTRAINTS = [
  "Faculty Shifts",
  "Room Tags",
  "2h Lab Blocks",
  "Lunch Break",
] as const;

const SLOTS: readonly SlotBlock[] = [
  // Mon (6 slots)
  { id: "cs301-m", day: 0, row: 0, title: "CS-301", meta: "R-204 · Rao", kind: "theory", step: 0 },
  { id: "disc-m", day: 0, row: 1, title: "Discrete Math", meta: "R-102 · Verma", kind: "theory", step: 1 },
  { id: "dbms-m", day: 0, row: 2, title: "DBMS", meta: "R-108 · Joshi", kind: "theory", step: 2 },
  { id: "math2-m", day: 0, row: 4, title: "Math II", meta: "R-102 · Verma", kind: "theory", step: 3 },
  { id: "se-m", day: 0, row: 5, title: "SE-202", meta: "R-205 · Iyer", kind: "theory", step: 4 },
  { id: "algo-tm", day: 0, row: 6, title: "Algo Tut", meta: "R-105 · Nair", kind: "tutorial", step: 5 },

  // Tue (6 slots incl. 2h ML Lab)
  { id: "net-tu", day: 1, row: 0, title: "Networks", meta: "R-204 · Patel", kind: "theory", step: 0 },
  { id: "ml-lab", day: 1, row: 1, span: 2, title: "ML Lab (2h)", meta: "Lab-B · Sharma", kind: "lab", step: 1 },
  { id: "stat-tu", day: 1, row: 4, title: "Statistics", meta: "R-202 · Kulkarni", kind: "theory", step: 3 },
  { id: "os-tu", day: 1, row: 5, title: "OS-204", meta: "R-201 · Mehta", kind: "theory", step: 4 },
  { id: "se-tut", day: 1, row: 6, title: "SE Tut", meta: "R-105 · Iyer", kind: "tutorial", step: 5 },
  { id: "comp-tu", day: 1, row: 7, title: "Compilers", meta: "R-206 · Deshmukh", kind: "theory", step: 6 },

  // Wed (6 slots incl. 2h AI Lab)
  { id: "os204-w", day: 2, row: 0, title: "OS-204", meta: "R-201 · Mehta", kind: "theory", step: 0 },
  { id: "cs301-w", day: 2, row: 1, title: "CS-301", meta: "R-204 · Rao", kind: "theory", step: 2 },
  { id: "math-tw", day: 2, row: 2, title: "Math Tut", meta: "R-102 · Verma", kind: "tutorial", step: 3 },
  { id: "ai-lab", day: 2, row: 4, span: 2, title: "AI Lab (2h)", meta: "Lab-A · Sharma", kind: "lab", step: 4 },
  { id: "algo-w", day: 2, row: 6, title: "Algorithms", meta: "R-206 · Nair", kind: "theory", step: 5 },
  { id: "cloud-w", day: 2, row: 7, title: "Cloud Systems", meta: "R-208 · Patel", kind: "theory", step: 6 },

  // Thu (6 slots incl. 2h OS Lab & 1 Ghost Room)
  { id: "dbms-th", day: 3, row: 0, title: "DBMS", meta: "R-108 · Joshi", kind: "theory", step: 1 },
  { id: "comp-th", day: 3, row: 1, title: "Compilers", meta: "R-206 · Deshmukh", kind: "theory", step: 2 },
  { id: "dbms-tut", day: 3, row: 2, title: "DBMS Tut", meta: "R-108 · Joshi", kind: "tutorial", step: 3 },
  { id: "stat-th", day: 3, row: 4, title: "Statistics", meta: "R-202 · Kulkarni", kind: "theory", step: 4 },
  { id: "os-lab", day: 3, row: 5, span: 2, title: "OS Lab (2h)", meta: "Lab-C · Mehta", kind: "lab", step: 5 },
  { id: "ai-ghost", day: 3, row: 7, title: "AI Seminar", meta: "TBD · Overflow", kind: "ghost", step: 6 },

  // Fri (6 slots)
  { id: "algo-f", day: 4, row: 0, title: "Algorithms", meta: "R-206 · Nair", kind: "theory", step: 1 },
  { id: "net-f", day: 4, row: 1, title: "Networks", meta: "R-204 · Patel", kind: "theory", step: 2 },
  { id: "se-f", day: 4, row: 2, title: "SE-202", meta: "R-205 · Iyer", kind: "theory", step: 3 },
  { id: "dbms-f", day: 4, row: 4, title: "DBMS", meta: "R-108 · Joshi", kind: "theory", step: 4 },
  { id: "cloud-f", day: 4, row: 5, title: "Cloud Systems", meta: "R-208 · Patel", kind: "theory", step: 5 },
  { id: "hci-tf", day: 4, row: 6, title: "HCI Tut", meta: "R-104 · Rao", kind: "tutorial", step: 6 },
];

const KIND_STYLES: Record<SlotBlock["kind"], string> = {
  theory:
    "bg-primary text-primary-foreground border border-primary/80 shadow-xs",
  lab:
    "bg-accent text-accent-foreground border border-primary/35 border-l-2 border-l-primary shadow-xs",
  tutorial:
    "bg-secondary text-secondary-foreground border border-border border-dashed",
  ghost:
    "bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/40",
};

export function HeroSchedulingDeck({ className }: { readonly className?: string } = {}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [stage, setStage] = useState<Stage>("scanning");
  const [revealedStep, setRevealedStep] = useState<number>(-1);
  const [checkedCount, setCheckedCount] = useState<number>(0);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const timers: ReturnType<typeof setTimeout>[] = [];

    const runLoop = () => {
      setStage("scanning");
      setRevealedStep(-1);
      setCheckedCount(0);

      // Reveal slot groups across Mon-Fri (~0.36s apart)
      for (let s = 0; s <= 6; s++) {
        timers.push(
          setTimeout(() => {
            setRevealedStep(s);
          }, 260 + s * 360)
        );
      }

      // Transition to constraint verification
      timers.push(setTimeout(() => setStage("constraints"), 2900));
      for (let c = 1; c <= CONSTRAINTS.length; c++) {
        timers.push(setTimeout(() => setCheckedCount(c), 2950 + c * 320));
      }

      // Solved steady state
      timers.push(setTimeout(() => setStage("solved"), 4350));

      // Hold clean solved state, then loop
      timers.push(setTimeout(runLoop, 8800));
    };

    runLoop();
    return () => timers.forEach(clearTimeout);
  }, [prefersReducedMotion]);

  const effStage: Stage = prefersReducedMotion ? "solved" : stage;
  const effRevealedStep = prefersReducedMotion ? 6 : revealedStep;
  const effCheckedCount = prefersReducedMotion ? 4 : checkedCount;

  const progressPct =
    effStage === "solved"
      ? 100
      : effStage === "constraints"
        ? Math.min(96, 80 + effCheckedCount * 4)
        : Math.max(8, Math.round(((effRevealedStep + 1) / 7) * 78));

  return (
    <div className={`relative mx-auto w-full pt-2 pb-4 ${className ?? "max-w-[600px]"}`}>
      {/* Subtle architectural shadow plane behind main deck */}
      <div
        aria-hidden
        className="absolute inset-x-4 -bottom-1 top-6 rounded-xl border border-border/60 bg-muted/40 -z-10"
      />

      {/* Main scheduling matrix deck */}
      <div className="rounded-xl border border-border bg-card shadow-md shadow-primary/[0.04] overflow-hidden">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/35 px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              className={`size-2 rounded-full transition-colors duration-300 ${
                effStage === "solved"
                  ? "bg-emerald-500"
                  : effStage === "constraints"
                    ? "bg-primary animate-pulse"
                    : "bg-amber-500 animate-pulse"
              }`}
            />
            <span className="text-xs font-semibold tracking-tight text-foreground">
              Weekly Timetable Matrix
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
            {effStage === "scanning"
              ? "Assigning slots…"
              : effStage === "constraints"
                ? "Verifying rules…"
                : "Optimal · 0 clashes"}
          </span>
        </div>

        {/* Live constraint verification strip */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-border bg-background/60 px-4 py-2.5 sm:grid-cols-4">
          {CONSTRAINTS.map((label, idx) => {
            const passed = idx < effCheckedCount || effStage === "solved";
            return (
              <div
                key={label}
                className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-medium transition-all duration-300 ${
                  passed
                    ? "border-primary/25 bg-accent text-accent-foreground"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                <span
                  className={`flex size-3.5 shrink-0 items-center justify-center rounded-sm transition-colors duration-300 ${
                    passed
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {passed ? <Check className="size-2.5" strokeWidth={3} /> : <span className="size-1 rounded-full bg-current opacity-50" />}
                </span>
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>

        {/* 5-day timetable grid with looped scan beam */}
        <div className="relative overflow-x-auto px-3 py-3 sm:px-4">
          <div className="relative min-w-[440px]">
            {/* Calm scanning highlight beam during slot assignment */}
            {!prefersReducedMotion && effStage === "scanning" && (
              <motion.div
                aria-hidden
                initial={{ left: "3rem", opacity: 0 }}
                animate={{ left: ["3rem", "92%"], opacity: [0, 0.9, 0.9, 0] }}
                transition={{ duration: 2.6, ease: "easeInOut" }}
                className="pointer-events-none absolute top-6 bottom-0 w-10 bg-gradient-to-r from-transparent via-primary/15 to-primary/5 border-r border-primary/40 z-20 rounded-sm"
              />
            )}

            {/* Day header row */}
            <div className="grid grid-cols-[2.75rem_repeat(5,1fr)] gap-1.5 pb-1.5">
              <div />
              {DAYS.map((day) => (
                <div
                  key={day}
                  className="text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Body grid */}
            <div className="relative grid grid-cols-[2.75rem_repeat(5,1fr)] grid-rows-8 gap-1.5">
              {/* Time labels */}
              {HOURS.map((hour, r) => (
                <div
                  key={hour}
                  style={{ gridColumn: 1, gridRow: r + 1 }}
                  className="flex h-11 items-center justify-end pr-1.5 text-[10px] font-medium text-muted-foreground tabular-nums"
                >
                  {hour}
                </div>
              ))}

              {/* Empty slot grid cells */}
              {HOURS.map((hour, r) => {
                if (r === 3) {
                  return (
                    <div
                      key={`lunch-${hour}`}
                      style={{ gridColumn: "2 / 7", gridRow: 4 }}
                      className="flex h-11 items-center justify-center rounded-md border border-dashed border-border bg-muted/50 text-[10px] font-medium tracking-wider uppercase text-muted-foreground"
                    >
                      Lunch Break · Excluded
                    </div>
                  );
                }

                return DAYS.map((day, c) => (
                  <div
                    key={`${day}-${hour}`}
                    style={{ gridColumn: c + 2, gridRow: r + 1 }}
                    className="h-11 rounded-md border border-border/60 bg-muted/25"
                  />
                ));
              })}

              {/* Populated timetable blocks */}
              <AnimatePresence>
                {SLOTS.map((slot) => {
                  const visible = prefersReducedMotion || slot.step <= effRevealedStep;
                  if (!visible) return null;

                  return (
                    <motion.div
                      key={slot.id}
                      style={{
                        gridColumn: slot.day + 2,
                        gridRow: `${slot.row + 1} / span ${slot.span ?? 1}`,
                      }}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: -8, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.94 }}
                      transition={{ type: "spring", stiffness: 320, damping: 26 }}
                      className={`z-10 flex flex-col justify-center rounded-md px-2 py-1 ${KIND_STYLES[slot.kind]}`}
                    >
                      <span className="truncate text-[10px] font-semibold leading-tight">
                        {slot.title}
                      </span>
                      <span className="truncate text-[9px] leading-tight opacity-80">
                        {slot.meta}
                      </span>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Footer progress bar + legend */}
        <div className="border-t border-border bg-muted/25 px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-[2px] bg-primary" />
                Theory
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-[2px] border border-primary/50 bg-accent" />
                Lab (2h)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-[2px] border border-dashed border-border bg-secondary" />
                Tutorial
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-[2px] border border-amber-500/50 bg-amber-500/20" />
                TBD
              </span>
            </div>

            <span className="font-semibold text-foreground tabular-nums">
              {progressPct}%
            </span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-border/70">
            <motion.div
              className="h-full rounded-full bg-primary"
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            />
          </div>
        </div>
      </div>

      {/* Floating readout chip — top right (desktop/tablet) */}
      <motion.div
        animate={prefersReducedMotion ? undefined : { y: [0, -4, 0] }}
        transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut" }}
        className="hidden sm:flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-sm absolute -top-2 -right-3 z-30"
      >
        <span className="flex size-6 items-center justify-center rounded-md bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="size-3.5" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-foreground tabular-nums">
            0 Clashes
          </p>
          <p className="text-[10px] text-muted-foreground">
            All 9 hard rules
          </p>
        </div>
      </motion.div>

      {/* Floating readout chip — bottom left (desktop/tablet) */}
      <motion.div
        animate={prefersReducedMotion ? undefined : { y: [0, 4, 0] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
        className="hidden sm:flex items-center gap-2 rounded-lg border border-amber-500/35 bg-card px-3 py-2 shadow-sm absolute -bottom-1 -left-3 z-30"
      >
        <span className="flex size-6 items-center justify-center rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <AlertTriangle className="size-3.5" />
        </span>
        <div className="leading-tight">
          <p className="text-[11px] font-semibold text-foreground tabular-nums">
            Ghost-Room Fallback
          </p>
          <p className="text-[10px] text-muted-foreground">
            1 overflow flagged, not failed
          </p>
        </div>
      </motion.div>

      {/* Compact status caption on small mobile screens */}
      <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground sm:hidden">
        <Sparkles className="size-3 text-primary" />
        <span>Live looped scheduling preview · 0 hard clashes</span>
      </div>
    </div>
  );
}
