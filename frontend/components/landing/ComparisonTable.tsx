"use client";

import { motion } from "framer-motion";
import { Check, Minus, X } from "lucide-react";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";

interface ComparisonRow {
  readonly title: string;
  readonly desc: string;
  readonly shiftsync: string;
  readonly metaheuristics: string;
  readonly sheets: string;
  readonly manual: string;
}

const ROWS: readonly ComparisonRow[] = [
  {
    title: "Core Approach",
    desc: "Underlying scheduling method.",
    shiftsync: "Hybrid CP-SAT (CDCL + LP)",
    metaheuristics: "Stochastic search (GA / Tabu / SA)",
    sheets: "Grid formulas & formatting",
    manual: "Human trial-and-error",
  },
  {
    title: "Hard Constraints",
    desc: "Faculty, room, and batch clash prevention.",
    shiftsync: "Strictly enforced when feasible",
    metaheuristics: "Penalty-weighted; may stall",
    sheets: "Reactive formula flags",
    manual: "Easy to miss cascades",
  },
  {
    title: "Infeasibility Diagnostics",
    desc: "Explaining why a timetable cannot fit.",
    shiftsync: "Isolates conflicting rule core",
    metaheuristics: "High penalty without proof",
    sheets: "Manual sheet audit",
    manual: "No formal explanation",
  },
  {
    title: "Contiguous Lab Blocks",
    desc: "Keeping multi-hour practicals locked together.",
    shiftsync: "Native multi-slot lock",
    metaheuristics: "Custom swap operators needed",
    sheets: "Fragile copy-paste",
    manual: "Easily fragmented",
  },
  {
    title: "Room Capacity & Tags",
    desc: "Matching specialized rooms and overflow.",
    shiftsync: "Auto-route + Ghost fallback",
    metaheuristics: "Encoded as penalty terms",
    sheets: "Manual filter & lookup",
    manual: "Memory & checklists",
  },
  {
    title: "Setup & Tuning Effort",
    desc: "Effort to adapt rules each term.",
    shiftsync: "Declarative rules & import",
    metaheuristics: "Tunes weights & parameters",
    sheets: "Repetitive formula rework",
    manual: "Heavy manual revision",
  },
  {
    title: "Distribution & Sync",
    desc: "Sharing schedules across campus.",
    shiftsync: "Excel, PDF, iCal & Google Cal",
    metaheuristics: "Usually raw CSV / matrix",
    sheets: "Static link or PDF",
    manual: "Printed noticeboards",
  },
];

export function ComparisonTable() {
  const reduceMotion = usePrefersReducedMotion();

  return (
    <section id="comparison" className="mt-28 scroll-mt-24 relative">
      <div className="mb-12 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary mb-2">
          Research Context
        </p>
        <motion.h2
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          className="text-3xl md:text-4xl font-semibold mb-3 tracking-tight text-foreground"
        >
          Why not just use a spreadsheet?
        </motion.h2>
        <motion.p
          initial={reduceMotion ? false : { opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ delay: 0.08 }}
          className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto"
        >
          How modern constraint solving compares with classic metaheuristics, spreadsheets, and manual planning on the University Course Timetabling Problem.
        </motion.p>
      </div>

      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: "some" }}
        className="mx-auto max-w-6xl overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
      >
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Header row */}
            <div className="grid grid-cols-[1.45fr_1.35fr_1.25fr_1.05fr_1fr] items-center border-b border-border bg-muted/40 text-xs font-semibold uppercase tracking-wider">
              <div className="px-5 py-4 text-muted-foreground">Dimension</div>
              <div className="border-x border-primary/20 bg-primary/8 px-4 py-4 text-center text-primary">
                ShiftSync · CP-SAT
              </div>
              <div className="px-4 py-4 text-center text-foreground/80">
                Metaheuristics
              </div>
              <div className="px-4 py-4 text-center text-muted-foreground">
                Spreadsheets
              </div>
              <div className="px-4 py-4 text-center text-muted-foreground">
                Manual Grids
              </div>
            </div>

            {/* Body rows */}
            <div className="divide-y divide-border">
              {ROWS.map((row, idx) => (
                <motion.div
                  key={row.title}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ delay: idx * 0.035, duration: 0.28 }}
                  className="grid grid-cols-[1.45fr_1.35fr_1.25fr_1.05fr_1fr] items-center transition-colors hover:bg-muted/25"
                >
                  <div className="px-5 py-3.5">
                    <p className="text-sm font-semibold text-foreground">{row.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{row.desc}</p>
                  </div>

                  <div className="flex h-full items-center justify-center border-x border-primary/15 bg-primary/[0.045] px-3 py-3.5 text-center">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground shadow-xs">
                      <Check className="size-3 shrink-0" strokeWidth={2.8} />
                      <span>{row.shiftsync}</span>
                    </span>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 px-3 py-3.5 text-center text-xs text-foreground/80">
                    <Minus className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{row.metaheuristics}</span>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 px-3 py-3.5 text-center text-xs text-muted-foreground">
                    <X className="size-3.5 shrink-0 opacity-60" />
                    <span>{row.sheets}</span>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 px-3 py-3.5 text-center text-xs text-muted-foreground">
                    <X className="size-3.5 shrink-0 opacity-45" />
                    <span>{row.manual}</span>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      <p className="mx-auto mt-4 max-w-4xl text-center text-[11px] leading-relaxed text-muted-foreground">
        Based on standard University Course Timetabling Problem (UCTTP) operations-research literature. UCTTP is a classical NP-hard combinatorial problem where exact/hybrid constraint solvers such as Google OR-Tools CP-SAT guarantee hard-constraint satisfaction when a feasible solution exists, unlike purely penalty-based metaheuristics or manual grids.
      </p>
    </section>
  );
}
