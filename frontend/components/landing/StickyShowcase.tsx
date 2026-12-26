"use client";

import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import {
  BarChart3,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Upload,
} from "lucide-react";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";

// ─── Step definitions ────────────────────────────────────────────────────────

const SECTIONS = [
  {
    id: "configure",
    step: "01",
    title: "Configure",
    headline: "Structure data in minutes",
    description:
      "Import faculty, rooms, and workload assignments via CSV or the interactive workspace form. Define hard rules, lab continuity, lunch breaks, and shift windows clearly.",
    badge: "Schema Ready",
    icon: Upload,
  },
  {
    id: "generate",
    step: "02",
    title: "Generate",
    headline: "Conflict-free schedules",
    description:
      "Run the Google OR-Tools CP-SAT solver across every active constraint simultaneously. Get an optimal weekly schedule or pinpoint the exact rule causing a deadlock.",
    badge: "CP-SAT Engine",
    icon: Cpu,
  },
  {
    id: "analyze",
    step: "03",
    title: "Analyze",
    headline: "Instant resource clarity",
    description:
      "Inspect faculty load balance, room utilization, and peak bottleneck periods at a glance. Surface flagged Ghost-Room overflow slots before publishing.",
    badge: "Live Heatmap",
    icon: BarChart3,
  },
  {
    id: "export",
    step: "04",
    title: "Export & Share",
    headline: "Ready in every format",
    description:
      "Download formatted Excel workbooks, print-ready PDFs, or universal iCal feeds — or sync directly to Google Calendar for individual faculty schedules.",
    badge: "Multi-Format",
    icon: Download,
  },
] as const;

const TOTAL = SECTIONS.length;

// ─── Connecting vertical rail segment ────────────────────────────────────────

function ConnectorFill({
  scrollYProgress,
  segmentIdx,
  reduceMotion,
}: {
  readonly scrollYProgress: MotionValue<number>;
  readonly segmentIdx: number;
  readonly reduceMotion: boolean;
}) {
  const start = segmentIdx / (TOTAL - 1);
  const end = (segmentIdx + 1) / (TOTAL - 1);
  const scaleY = useTransform(scrollYProgress, [start, end], [0, 1]);

  return (
    <motion.div
      className="absolute inset-x-0 top-0 bottom-0 origin-top rounded-full bg-primary"
      style={{ scaleY: reduceMotion ? 1 : scaleY }}
    />
  );
}

// ─── Right-panel stage visuals ───────────────────────────────────────────────

function ConfigureVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const rows = [
    { faculty: "Dr. A. Nair", subject: "CS-301", type: "Theory", meta: "3 / wk" },
    { faculty: "Prof. K. Mehta", subject: "ML-LAB", type: "Lab · 2h", meta: "Locked" },
    { faculty: "Dr. S. Joshi", subject: "OS-204", type: "Theory", meta: "4 / wk" },
    { faculty: "Ms. R. Rao", subject: "DBMS-T", type: "Tutorial", meta: "1 / wk" },
  ];
  const rules = ["No Clashes", "2h Lab Lock", "Lunch Excluded", "Shift Windows"];

  return (
    <div className="w-full space-y-3">
      {/* Mini workspace header */}
      <div className="rounded-xl border border-border bg-background/90 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-border bg-muted/45 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-5 items-center justify-center rounded-md bg-primary/10 text-primary">
              <FileSpreadsheet className="size-3" />
            </span>
            <span className="text-[11px] font-semibold text-foreground">
              Workloads &amp; Constraints
            </span>
          </div>
          <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            CSV / Form
          </span>
        </div>

        {/* Column labels */}
        <div className="grid grid-cols-[1.3fr_0.85fr_0.85fr_auto] gap-2 border-b border-border/70 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>Faculty</span>
          <span>Subject</span>
          <span>Type</span>
          <span className="text-right">Rule</span>
        </div>

        {/* Rows */}
        <div className="divide-y divide-border/60">
          {rows.map((row, idx) => (
            <motion.div
              key={row.subject}
              initial={reduceMotion ? false : { opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.07, duration: 0.3, ease: "easeOut" }}
              className="grid grid-cols-[1.3fr_0.85fr_0.85fr_auto] items-center gap-2 px-3.5 py-2.5 text-xs"
            >
              <span className="truncate font-medium text-foreground">{row.faculty}</span>
              <span className="truncate text-[11px] font-medium text-muted-foreground">
                {row.subject}
              </span>
              <span
                className={`w-fit rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  row.type.startsWith("Lab")
                    ? "bg-primary/12 text-primary"
                    : row.type === "Tutorial"
                      ? "bg-secondary text-secondary-foreground"
                      : "bg-muted text-foreground"
                }`}
              >
                {row.type}
              </span>
              <span className="text-right text-[11px] text-muted-foreground tabular-nums">
                {row.meta}
              </span>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Constraint rule pills */}
      <div className="flex flex-wrap gap-1.5">
        {rules.map((rule, idx) => (
          <motion.span
            key={rule}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.25 + idx * 0.06, duration: 0.25 }}
            className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-accent/60 px-2 py-1 text-[10px] font-medium text-accent-foreground"
          >
            <Check className="size-2.5 text-primary" strokeWidth={2.8} />
            {rule}
          </motion.span>
        ))}
      </div>

      {/* Validation footer */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45, duration: 0.3 }}
        className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-xs text-foreground"
      >
        <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span className="font-medium">Inputs validated and ready for the solver</span>
      </motion.div>
    </div>
  );
}

function GenerateVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const days = ["MON", "TUE", "WED", "THU", "FRI"] as const;
  const blocks: readonly {
    readonly id: string;
    readonly col: number;
    readonly row: number;
    readonly span?: number;
    readonly label: string;
    readonly kind: "theory" | "lab" | "tut" | "ghost";
    readonly delay: number;
  }[] = [
    { id: "m1", col: 1, row: 1, label: "CS301", kind: "theory", delay: 0.06 },
    { id: "m2", col: 1, row: 2, label: "DBMS", kind: "theory", delay: 0.14 },
    { id: "t1", col: 2, row: 1, span: 2, label: "ML LAB", kind: "lab", delay: 0.1 },
    { id: "w1", col: 3, row: 1, label: "OS204", kind: "theory", delay: 0.18 },
    { id: "w2", col: 3, row: 4, span: 2, label: "AI LAB", kind: "lab", delay: 0.24 },
    { id: "th1", col: 4, row: 2, label: "MATH", kind: "theory", delay: 0.22 },
    { id: "th2", col: 4, row: 4, label: "TUT", kind: "tut", delay: 0.3 },
    { id: "th3", col: 4, row: 5, label: "TBD", kind: "ghost", delay: 0.38 },
    { id: "f1", col: 5, row: 1, label: "NET", kind: "theory", delay: 0.28 },
    { id: "f2", col: 5, row: 4, label: "STAT", kind: "theory", delay: 0.34 },
    { id: "m3", col: 1, row: 4, label: "TUT", kind: "tut", delay: 0.32 },
    { id: "t2", col: 2, row: 5, label: "ALGO", kind: "theory", delay: 0.4 },
    { id: "f3", col: 5, row: 5, label: "TUT", kind: "tut", delay: 0.44 },
  ];

  const kindClass = {
    theory: "bg-primary text-primary-foreground border-primary/80",
    lab: "bg-accent text-accent-foreground border-primary/40 border-l-2 border-l-primary",
    tut: "bg-secondary text-secondary-foreground border-border border-dashed",
    ghost: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/45 border-dashed",
  } as const;

  return (
    <div className="w-full space-y-3">
      <div className="relative rounded-xl border border-border bg-background/90 p-3.5 shadow-xs overflow-hidden">
        {/* Soft solver sweep beam */}
        {!reduceMotion && (
          <motion.div
            aria-hidden="true"
            initial={{ x: "-100%", opacity: 0 }}
            animate={{ x: ["-100%", "520%"], opacity: [0, 0.7, 0.7, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
            className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-primary/14 to-transparent z-20"
          />
        )}

        {/* Day headers */}
        <div className="mb-2 grid grid-cols-5 gap-1.5">
          {days.map((d) => (
            <div
              key={d}
              className="text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {d}
            </div>
          ))}
        </div>

        {/* 5x5 matrix (row 3 = lunch break) */}
        <div className="relative grid grid-cols-5 grid-rows-5 gap-1.5">
          {Array.from({ length: 25 }).map((_, i) => {
            const r = Math.floor(i / 5) + 1;
            const c = (i % 5) + 1;
            if (r === 3 && c === 1) {
              return (
                <div
                  key="lunch"
                  style={{ gridColumn: "1 / 6", gridRow: 3 }}
                  className="flex h-8 items-center justify-center rounded-md border border-dashed border-border bg-muted/55 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                >
                  Lunch Break · Excluded
                </div>
              );
            }
            if (r === 3) return null;
            return (
              <div
                key={`cell-${r}-${c}`}
                style={{ gridColumn: c, gridRow: r }}
                className="h-9 rounded-md border border-border/55 bg-muted/25"
              />
            );
          })}

          {blocks.map((b) => (
            <motion.div
              key={b.id}
              style={{
                gridColumn: b.col,
                gridRow: `${b.row} / span ${b.span ?? 1}`,
              }}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.78, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: b.delay, type: "spring", stiffness: 320, damping: 24 }}
              className={`z-10 flex items-center justify-center rounded-md border px-1 text-[10px] font-semibold tracking-tight ${kindClass[b.kind]}`}
            >
              {b.label}
            </motion.div>
          ))}
        </div>
      </div>

      {/* Honest solver status strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background/85 px-3 py-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          Zero hard-constraint clashes when feasible
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-primary">
          <Sparkles className="size-3" />
          OR-Tools CP-SAT
        </span>
      </div>
    </div>
  );
}

function AnalyzeVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const days = ["M", "T", "W", "T", "F"] as const;
  const rows = [
    { name: "Dr. Nair", cells: [0.9, 0.35, 0.75, 0.55, 0.4] },
    { name: "Prof. Mehta", cells: [0.2, 0.85, 0.65, 0.35, 0.9] },
    { name: "Dr. Joshi", cells: [0.65, 0.5, 0.25, 0.8, 0.3] },
    { name: "Ms. Rao", cells: [0.45, 0.9, 0.4, 0.7, 0.55] },
  ];

  const tone = (v: number) =>
    v >= 0.8
      ? "bg-primary text-primary-foreground"
      : v >= 0.6
        ? "bg-primary/65 text-primary-foreground"
        : v >= 0.4
          ? "bg-primary/30 text-foreground"
          : "bg-muted text-muted-foreground";

  const metrics = [
    { label: "Lecture Halls", pct: 82, bar: "bg-primary" },
    { label: "Compute Labs", pct: 74, bar: "bg-primary/70" },
    { label: "Ghost Overflow", pct: 12, bar: "bg-amber-500" },
  ];

  return (
    <div className="w-full space-y-3">
      <div className="rounded-xl border border-border bg-background/90 p-3.5 shadow-xs space-y-2.5">
        <div className="grid grid-cols-[5.25rem_repeat(5,1fr)] gap-1.5 items-center pb-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Faculty Load
          </span>
          {days.map((d, i) => (
            <span
              key={`${d}-${i}`}
              className="text-center text-[10px] font-semibold text-muted-foreground"
            >
              {d}
            </span>
          ))}
        </div>

        {rows.map((row, ri) => (
          <motion.div
            key={row.name}
            initial={reduceMotion ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: ri * 0.06, duration: 0.28 }}
            className="grid grid-cols-[5.25rem_repeat(5,1fr)] gap-1.5 items-center"
          >
            <span className="truncate text-[11px] font-medium text-foreground">
              {row.name}
            </span>
            {row.cells.map((val, ci) => (
              <motion.div
                key={ci}
                initial={reduceMotion ? false : { scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: ri * 0.05 + ci * 0.03, type: "spring", stiffness: 280, damping: 22 }}
                className={`h-8 rounded-md transition-transform duration-150 hover:scale-105 ${tone(val)}`}
              />
            ))}
          </motion.div>
        ))}

        {/* Heat scale legend */}
        <div className="flex items-center justify-end gap-1.5 pt-1 text-[10px] text-muted-foreground">
          <span>Light</span>
          <span className="h-2 w-4 rounded-sm bg-muted" />
          <span className="h-2 w-4 rounded-sm bg-primary/30" />
          <span className="h-2 w-4 rounded-sm bg-primary/65" />
          <span className="h-2 w-4 rounded-sm bg-primary" />
          <span>Peak</span>
        </div>
      </div>

      {/* Utilization summary bars */}
      <div className="rounded-xl border border-border bg-background/85 p-3 space-y-2">
        {metrics.map((m, idx) => (
          <div key={m.label} className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-foreground">{m.label}</span>
              <span className="text-muted-foreground tabular-nums">Sample balance</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <motion.div
                initial={reduceMotion ? false : { width: 0 }}
                animate={{ width: `${m.pct}%` }}
                transition={{ delay: 0.25 + idx * 0.08, duration: 0.55, ease: "easeOut" }}
                className={`h-full rounded-full ${m.bar}`}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExportVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const formats = [
    {
      icon: FileSpreadsheet,
      label: "Excel (.xlsx)",
      sub: "Formatted department sheets",
      accent: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    },
    {
      icon: FileText,
      label: "PDF Document",
      sub: "Print-ready room & batch views",
      accent: "bg-primary/12 text-primary",
    },
    {
      icon: CalendarRange,
      label: "iCal (.ics)",
      sub: "Apple & Outlook compatible",
      accent: "bg-primary/12 text-primary",
    },
    {
      icon: CalendarRange,
      label: "Google Calendar",
      sub: "Direct personal schedule sync",
      accent: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <div className="w-full space-y-3">
      {/* Published master pill */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex items-center justify-between rounded-xl border border-primary/30 bg-accent/55 px-3.5 py-2.5"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
            <CheckCircle2 className="size-4" />
          </span>
          <div className="leading-tight">
            <p className="text-xs font-semibold text-foreground">Published Master Schedule</p>
            <p className="text-[10px] text-muted-foreground">Ready for department distribution</p>
          </div>
        </div>
        <span className="rounded-md bg-background/90 border border-border px-2 py-0.5 text-[10px] font-semibold text-primary">
          Active
        </span>
      </motion.div>

      {/* Connector divider */}
      <div className="flex items-center justify-center gap-2 px-4">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Export Channels
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>

      {/* 4 distribution format cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {formats.map(({ icon: Icon, label, sub, accent }, i) => (
          <motion.div
            key={label}
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.07, duration: 0.3 }}
            whileHover={reduceMotion ? undefined : { y: -2 }}
            className="flex items-start gap-2.5 rounded-xl border border-border bg-background/90 p-3 shadow-xs transition-colors hover:border-primary/40"
          >
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${accent}`}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-xs font-semibold text-foreground">{label}</p>
              <p className="mt-1 text-[10px] leading-snug text-muted-foreground">{sub}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── Main sticky scroll component ────────────────────────────────────────────

export function StickyShowcase() {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = usePrefersReducedMotion();
  const [activeIdx, setActiveIdx] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const idx = Math.min(Math.floor(v * TOTAL), TOTAL - 1);
    setActiveIdx(idx);
  });

  const scrollToStep = (idx: number) => {
    const el = containerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(TOTAL - 1, idx));
    setActiveIdx(clamped);
    const rect = el.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetRatio = (clamped + 0.15) / TOTAL;
    const targetY = docTop + scrollable * Math.min(0.98, targetRatio);
    window.scrollTo({ top: targetY, behavior: reduceMotion ? "auto" : "smooth" });
  };

  const activeSection = SECTIONS[activeIdx];
  const ActiveIcon = activeSection.icon;

  return (
    <section
      id="how-it-works"
      ref={containerRef}
      style={{ height: `${TOTAL * 85}vh` }}
      className="relative mt-24 border-t border-border"
    >
      {/* Sticky full-viewport stage */}
      <div className="sticky top-0 flex min-h-screen items-center overflow-hidden py-14">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8 flex flex-col items-center justify-between gap-4 sm:flex-row lg:mb-10">
            <div className="text-center sm:text-left">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary mb-1.5">
                How ShiftSync Works
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                From raw inputs to published schedules
              </h2>
            </div>

            {/* Compact step jumper buttons */}
            <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card p-1">
              <button
                type="button"
                aria-label="Previous step"
                disabled={activeIdx === 0}
                onClick={() => scrollToStep(activeIdx - 1)}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35 disabled:pointer-events-none"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="px-2 text-[11px] font-semibold text-foreground tabular-nums">
                {activeSection.step} / 0{TOTAL}
              </span>
              <button
                type="button"
                aria-label="Next step"
                disabled={activeIdx === TOTAL - 1}
                onClick={() => scrollToStep(activeIdx + 1)}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35 disabled:pointer-events-none"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          {/* Mobile compact horizontal step tabs */}
          <div className="mb-5 grid grid-cols-4 gap-2 lg:hidden">
            {SECTIONS.map((sec, idx) => {
              const isActive = idx === activeIdx;
              const isDone = idx < activeIdx;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => scrollToStep(idx)}
                  className={`flex flex-col items-start gap-1 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    isActive
                      ? "border-primary/45 bg-accent/60 text-foreground"
                      : isDone
                        ? "border-primary/20 bg-card text-muted-foreground"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  <span
                    className={`h-1 w-full rounded-full transition-colors ${
                      isActive || isDone ? "bg-primary" : "bg-muted"
                    }`}
                  />
                  <span className="text-[10px] font-semibold tabular-nums">{sec.step}</span>
                </button>
              );
            })}
          </div>

          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
            {/* ── Left: smooth architectural stepper ── */}
            <div className="order-2 lg:order-1 lg:col-span-5">
              <div className="flex flex-col">
                {SECTIONS.map((sec, idx) => {
                  const SIcon = sec.icon;
                  const isActive = idx === activeIdx;
                  const isDone = idx < activeIdx;

                  return (
                    <div key={sec.id} className="relative flex gap-5 items-stretch">
                      {/* Node + smooth brand-cobalt connecting rail */}
                      <div className="hidden lg:flex w-11 shrink-0 flex-col items-center">
                        <button
                          type="button"
                          onClick={() => scrollToStep(idx)}
                          aria-label={`Jump to step ${sec.step}: ${sec.title}`}
                          className={`relative z-10 flex size-11 shrink-0 items-center justify-center rounded-xl border transition-all duration-300 ${
                            isActive
                              ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/25 ring-4 ring-primary/12"
                              : isDone
                                ? "border-primary/40 bg-accent text-primary hover:border-primary"
                                : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                          }`}
                        >
                          {isDone ? (
                            <Check className="size-4.5" strokeWidth={2.5} />
                          ) : (
                            <SIcon className="size-4.5" />
                          )}
                        </button>

                        {idx < TOTAL - 1 && (
                          <div className="relative my-1.5 w-[2px] flex-1 min-h-8 overflow-hidden rounded-full bg-border">
                            <ConnectorFill
                              scrollYProgress={scrollYProgress}
                              segmentIdx={idx}
                              reduceMotion={reduceMotion}
                            />
                          </div>
                        )}
                      </div>

                      {/* Step text aligned strictly to icon top with smooth accordion */}
                      <button
                        type="button"
                        onClick={() => scrollToStep(idx)}
                        className={`flex flex-1 min-w-0 flex-col justify-start self-start text-left rounded-xl px-4 transition-all duration-300 border ${
                          isActive
                            ? "border-primary/25 bg-card pb-3 shadow-xs"
                            : "border-transparent bg-transparent hover:bg-muted/45"
                        } ${idx < TOTAL - 1 ? "mb-3.5" : ""}`}
                      >
                        <div className="flex h-11 w-full items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`text-[11px] font-semibold tabular-nums tracking-wider transition-colors ${
                                isActive
                                  ? "text-primary"
                                  : isDone
                                    ? "text-primary/75"
                                    : "text-muted-foreground"
                              }`}
                            >
                              {sec.step}
                            </span>
                            <span
                              className={`text-sm font-semibold tracking-tight transition-colors ${
                                isActive ? "text-foreground" : "text-muted-foreground"
                              }`}
                            >
                              {sec.title}
                            </span>
                          </div>
                          {isActive && (
                            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                              {sec.badge}
                            </span>
                          )}
                        </div>

                        {/* CSS grid-rows accordion avoids abrupt height pops */}
                        <div
                          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                            isActive ? "grid-rows-[1fr] opacity-100 mt-1 pb-1.5" : "grid-rows-[0fr] opacity-0 mt-0"
                          }`}
                        >
                          <div className="overflow-hidden">
                            <p className="text-lg font-semibold tracking-tight text-foreground">
                              {sec.headline}
                            </p>
                            <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-muted-foreground">
                              {sec.description}
                            </p>
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── Right: technical preview stage card (fixed height across all steps) ── */}
            <div className="order-1 lg:order-2 lg:col-span-7">
              <div className="relative flex h-[500px] sm:h-[490px] lg:h-[500px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                {/* Subtle dot-grid stage backdrop matching CapabilitiesBento */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(var(--border)_0.85px,transparent_0.85px)] [background-size:16px_16px]"
                />

                {/* Top chrome bar */}
                <div className="relative z-10 flex items-center justify-between border-b border-border bg-background/75 px-5 py-3 backdrop-blur-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <ActiveIcon className="size-3.5" />
                    </span>
                    <span className="text-xs font-semibold tracking-tight text-foreground">
                      {activeSection.step} · {activeSection.title}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-accent/60 px-2.5 py-0.5 text-[10px] font-semibold text-primary">
                    <span className="size-1.5 rounded-full bg-primary" />
                    {activeSection.badge}
                  </span>
                </div>

                {/* Animated stage body */}
                <div className="relative z-10 flex flex-1 items-center justify-center p-5 sm:p-8">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeSection.id}
                      initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduceMotion ? undefined : { opacity: 0, y: -12, scale: 0.985 }}
                      transition={{ duration: 0.28, ease: "easeOut" }}
                      className="w-full max-w-lg"
                    >
                      {activeIdx === 0 && <ConfigureVisual reduceMotion={reduceMotion} />}
                      {activeIdx === 1 && <GenerateVisual reduceMotion={reduceMotion} />}
                      {activeIdx === 2 && <AnalyzeVisual reduceMotion={reduceMotion} />}
                      {activeIdx === 3 && <ExportVisual reduceMotion={reduceMotion} />}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Bottom progress rail inside the stage card */}
                <div className="relative z-10 grid grid-cols-4 gap-1.5 border-t border-border bg-background/70 px-5 py-3">
                  {SECTIONS.map((sec, idx) => (
                    <button
                      key={sec.id}
                      type="button"
                      aria-label={`View ${sec.title}`}
                      onClick={() => scrollToStep(idx)}
                      className="group py-1"
                    >
                      <span
                        className={`block h-1 w-full rounded-full transition-colors duration-300 ${
                          idx < activeIdx
                            ? "bg-primary/65"
                            : idx === activeIdx
                              ? "bg-primary"
                              : "bg-border group-hover:bg-primary/35"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
