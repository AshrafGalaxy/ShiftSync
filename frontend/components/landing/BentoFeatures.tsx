"use client";

import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Building2,
  CalendarRange,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";

// ─── Brand-harmonized miniature previews ─────────────────────────────────────

function SolverMatrixVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const days = ["MON", "TUE", "WED", "THU", "FRI"] as const;
  const slots: readonly {
    readonly id: string;
    readonly col: number;
    readonly row: number;
    readonly span?: number;
    readonly label: string;
    readonly kind: "theory" | "lab" | "tut" | "ghost";
  }[] = [
    { id: "m1", col: 1, row: 1, label: "CS301", kind: "theory" },
    { id: "m2", col: 1, row: 2, label: "TUT", kind: "tut" },
    { id: "m3", col: 1, row: 4, label: "DBMS", kind: "theory" },
    { id: "t1", col: 2, row: 1, span: 2, label: "ML LAB", kind: "lab" },
    { id: "t2", col: 2, row: 4, label: "STAT", kind: "theory" },
    { id: "w1", col: 3, row: 1, label: "OS204", kind: "theory" },
    { id: "w2", col: 3, row: 2, label: "NET", kind: "theory" },
    { id: "w3", col: 3, row: 4, label: "TUT", kind: "tut" },
    { id: "th1", col: 4, row: 1, label: "MATH", kind: "theory" },
    { id: "th2", col: 4, row: 2, label: "ALGO", kind: "theory" },
    { id: "th3", col: 4, row: 4, label: "TBD", kind: "ghost" },
    { id: "f1", col: 5, row: 1, label: "SEC", kind: "theory" },
    { id: "f2", col: 5, row: 2, label: "CLOUD", kind: "theory" },
    { id: "f3", col: 5, row: 4, label: "TUT", kind: "tut" },
  ];

  const kindClass = {
    theory: "bg-primary text-primary-foreground border-primary/80",
    lab: "bg-accent text-accent-foreground border-primary/40 border-l-2 border-l-primary",
    tut: "bg-secondary text-secondary-foreground border-border border-dashed",
    ghost:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/45 border-dashed",
  } as const;

  return (
    <div className="relative mt-4 overflow-hidden rounded-lg border border-border/80 bg-muted/30 p-3">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45 [background-image:radial-gradient(var(--border)_0.75px,transparent_0.75px)] [background-size:14px_14px]"
      />
      <div className="relative z-10">
        <div className="mb-1.5 grid grid-cols-5 gap-1">
          {days.map((day) => (
            <span
              key={day}
              className="text-center text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {day}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-5 grid-rows-4 gap-1">
          <div
            style={{ gridColumn: "1 / 6", gridRow: 3 }}
            className="flex h-6 items-center justify-center rounded border border-dashed border-border bg-background/70 text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
          >
            Lunch Break · Excluded
          </div>

          {slots.map((slot, idx) => (
            <motion.div
              key={slot.id}
              style={{
                gridColumn: slot.col,
                gridRow: `${slot.row} / span ${slot.span ?? 1}`,
              }}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.88 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ delay: idx * 0.025, type: "spring", stiffness: 300, damping: 24 }}
              className={`flex items-center justify-center rounded border px-1 text-[9px] font-semibold tracking-tight ${
                slot.span ? "min-h-7" : "h-7"
              } ${kindClass[slot.kind]}`}
            >
              {slot.label}
            </motion.div>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-[10px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Zero hard clashes when feasible
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-primary">
            <Cpu className="size-3" />
            Google OR-Tools CP-SAT
          </span>
        </div>
      </div>
    </div>
  );
}

function GhostRoomVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const items = [
    { code: "CS-301", slot: "Wed · 10:00 AM", reason: "No matching lab tag" },
    { code: "EE-204", slot: "Fri · 02:00 PM", reason: "Room capacity exceeded" },
  ];

  return (
    <div className="mt-4 space-y-2 rounded-lg border border-border/80 bg-muted/30 p-3">
      {items.map((item, i) => (
        <motion.div
          key={item.code}
          initial={reduceMotion ? false : { opacity: 0, x: -8 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ delay: i * 0.1, duration: 0.3 }}
          className="rounded-md border border-dashed border-amber-500/45 bg-amber-500/10 p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
              {item.code} → TBD
            </span>
            <span className="rounded bg-background/80 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700 dark:text-amber-300">
              Ghost
            </span>
          </div>
          <p className="mt-1 text-[10px] text-amber-800/80 dark:text-amber-200/80">
            {item.slot} · {item.reason}
          </p>
        </motion.div>
      ))}
      <div className="flex items-center justify-between pt-0.5 text-[10px] text-muted-foreground">
        <span>Schedule preserved intact</span>
        <span className="font-semibold text-foreground">Manual review ready</span>
      </div>
    </div>
  );
}

function ExportVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const formats = [
    {
      icon: FileSpreadsheet,
      label: "Excel",
      ext: ".xlsx",
      tint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    },
    {
      icon: FileText,
      label: "PDF",
      ext: "Print",
      tint: "bg-primary/12 text-primary",
    },
    {
      icon: CalendarRange,
      label: "iCal",
      ext: ".ics",
      tint: "bg-primary/12 text-primary",
    },
    {
      icon: CalendarRange,
      label: "Google Cal",
      ext: "OAuth",
      tint: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      {formats.map(({ icon: Icon, label, ext, tint }, i) => (
        <motion.div
          key={label}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ delay: i * 0.06, duration: 0.28 }}
          whileHover={reduceMotion ? undefined : { y: -2 }}
          className="flex items-center gap-2 rounded-lg border border-border/80 bg-muted/35 p-2.5 transition-colors hover:border-primary/40 hover:bg-accent/35"
        >
          <span className={`flex size-7 shrink-0 items-center justify-center rounded-md ${tint}`}>
            <Icon className="size-3.5" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[11px] font-semibold text-foreground">{label}</p>
            <p className="text-[10px] text-muted-foreground">{ext}</p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

function ConflictVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const lines = [
    { label: "Faculty overlap detected", meta: "Dr. A. Nair", state: "error" as const },
    { label: "Capacity shortfall flagged", meta: "Lab-B · Tag", state: "warn" as const },
    { label: "Minimal core isolated", meta: "Ready to relax", state: "ok" as const },
  ];

  return (
    <div className="mt-4 space-y-1.5 rounded-lg border border-border/80 bg-muted/30 p-3">
      {lines.map((line, i) => (
        <motion.div
          key={line.label}
          initial={reduceMotion ? false : { opacity: 0, x: -6 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ delay: i * 0.08, duration: 0.26 }}
          className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/85 px-2.5 py-2"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={`size-1.5 shrink-0 rounded-full ${
                line.state === "ok"
                  ? "bg-emerald-500"
                  : line.state === "warn"
                    ? "bg-amber-500"
                    : "bg-destructive"
              }`}
            />
            <span className="truncate text-[11px] font-medium text-foreground">
              {line.label}
            </span>
          </span>
          <span className="shrink-0 text-[10px] text-muted-foreground">{line.meta}</span>
        </motion.div>
      ))}
    </div>
  );
}

function MultiTenantVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const workspaces = ["Campus A", "Campus B", "Campus C"];

  return (
    <div className="mt-4 rounded-lg border border-border/80 bg-muted/30 p-3">
      <div className="grid grid-cols-3 gap-2">
        {workspaces.map((ws, i) => (
          <motion.div
            key={ws}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ delay: i * 0.08, duration: 0.28 }}
            className="flex flex-col items-center gap-1.5 rounded-md border border-dashed border-primary/35 bg-background/85 px-2 py-3 transition-colors hover:border-primary/65"
          >
            <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Building2 className="size-3.5" />
            </span>
            <span className="text-[10px] font-semibold text-foreground">{ws}</span>
            <span className="inline-flex items-center gap-0.5 text-[9px] text-muted-foreground">
              <Lock className="size-2.5 text-primary" />
              Isolated
            </span>
          </motion.div>
        ))}
      </div>
      <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
        <Layers className="size-3 text-primary" />
        <span>Row-level policies scope every query by institution</span>
      </div>
    </div>
  );
}

function SubstitutionVisual({ reduceMotion }: { readonly reduceMotion: boolean }) {
  const steps = [
    { icon: UserX, label: "Absence Logged", sub: "Dr. A. Nair · Tue", tone: "bg-amber-500/12 text-amber-600 dark:text-amber-400" },
    { icon: ShieldCheck, label: "Conflict Check", sub: "Availability verified", tone: "bg-primary/12 text-primary" },
    { icon: UserCheck, label: "Substitute Assigned", sub: "Prof. K. Mehta", tone: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
    { icon: Bell, label: "Team Notified", sub: "In-app alert sent", tone: "bg-primary/12 text-primary" },
  ];

  return (
    <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
      {steps.map(({ icon: Icon, label, sub, tone }, i) => (
        <motion.div
          key={label}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ delay: i * 0.08, duration: 0.28 }}
          className="relative flex items-center gap-2.5 rounded-lg border border-border/80 bg-muted/30 p-3"
        >
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
            <Icon className="size-4" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs font-semibold text-foreground">{label}</p>
            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{sub}</p>
          </div>
          {i < steps.length - 1 && (
            <ArrowRight
              aria-hidden="true"
              className="hidden sm:block absolute -right-2.5 top-1/2 -translate-y-1/2 size-3 text-primary/60 z-10 bg-card rounded-full"
            />
          )}
        </motion.div>
      ))}
    </div>
  );
}

// ─── Card wrapper ────────────────────────────────────────────────────────────

interface CardProps {
  readonly icon: React.ElementType;
  readonly tag: string;
  readonly title: string;
  readonly description: string;
  readonly children?: React.ReactNode;
  readonly className?: string;
  readonly delay?: number;
  readonly reduceMotion: boolean;
}

function BentoCard({
  icon: Icon,
  tag,
  title,
  description,
  children,
  className = "",
  delay = 0,
  reduceMotion,
}: CardProps) {
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ delay, duration: 0.4, ease: "easeOut" }}
      className={`group relative flex flex-col rounded-xl border border-border bg-card p-5 transition-all duration-300 hover:border-primary/40 hover:shadow-md hover:shadow-primary/[0.05] overflow-hidden ${className}`}
    >
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div className="flex size-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
          <Icon className="size-4.5" />
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {tag}
        </span>
      </div>
      <h3 className="text-sm sm:text-base font-semibold tracking-tight text-foreground">
        {title}
      </h3>
      <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-muted-foreground">
        {description}
      </p>
      <div className="mt-auto">{children}</div>
    </motion.div>
  );
}

// ─── Main export ─────────────────────────────────────────────────────────────

export function BentoFeatures() {
  const reduceMotion = usePrefersReducedMotion();

  return (
    <section id="features" className="mt-24 scroll-mt-24">
      <div className="mb-12 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary mb-2">
          Platform Modules
        </p>
        <motion.h2
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          className="text-3xl md:text-4xl font-semibold mb-3 tracking-tight text-foreground"
        >
          Everything your scheduling team needs
        </motion.h2>
        <motion.p
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ delay: 0.08 }}
          className="text-sm md:text-base text-muted-foreground max-w-2xl mx-auto"
        >
          From faculty shifts and lab continuity to overflow recovery, diagnostics, and distribution.
        </motion.p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Row 1 — CP-SAT Solver hero (spans 2 cols) + Ghost Resource Layer */}
        <BentoCard
          icon={Cpu}
          tag="Core Solver"
          title="Constraint Optimization Engine"
          description="Google OR-Tools CP-SAT evaluates rooms, faculty windows, batch overlaps, and contiguous labs simultaneously to produce feasible weekly schedules."
          className="md:col-span-2"
          delay={0}
          reduceMotion={reduceMotion}
        >
          <SolverMatrixVisual reduceMotion={reduceMotion} />
        </BentoCard>

        <BentoCard
          icon={AlertTriangle}
          tag="Resilience"
          title="Ghost Resource Layer"
          description="Never discard an entire timetable over a single shortage. Overflow slots are isolated and flagged clearly for manual resolution."
          delay={0.06}
          reduceMotion={reduceMotion}
        >
          <GhostRoomVisual reduceMotion={reduceMotion} />
        </BentoCard>

        {/* Row 2 — Export · Conflict Refiner · Multi-Tenant */}
        <BentoCard
          icon={Download}
          tag="Distribution"
          title="Multi-Format Export"
          description="Download Excel, PDF, or iCal feeds — or push personal schedules straight to Google Calendar."
          delay={0.1}
          reduceMotion={reduceMotion}
        >
          <ExportVisual reduceMotion={reduceMotion} />
        </BentoCard>

        <BentoCard
          icon={Search}
          tag="Diagnostics"
          title="Conflict Refiner"
          description="When a schedule is infeasible, ShiftSync isolates the conflicting rule core so you know exactly what to adjust."
          delay={0.14}
          reduceMotion={reduceMotion}
        >
          <ConflictVisual reduceMotion={reduceMotion} />
        </BentoCard>

        <BentoCard
          icon={Building2}
          tag="Security"
          title="Multi-Tenant Architecture"
          description="Row-level security isolates every institution's workspace, schedules, and role permissions."
          delay={0.18}
          reduceMotion={reduceMotion}
        >
          <MultiTenantVisual reduceMotion={reduceMotion} />
        </BentoCard>

        {/* Row 3 — Substitution workflow */}
        <BentoCard
          icon={CheckCircle2}
          tag="Live Ops"
          title="Real-Time Substitution Workflow"
          description="When faculty are unavailable, ShiftSync checks live conflicts, assigns a qualified replacement, and dispatches in-app alerts."
          className="md:col-span-2 lg:col-span-3"
          delay={0.22}
          reduceMotion={reduceMotion}
        >
          <SubstitutionVisual reduceMotion={reduceMotion} />
        </BentoCard>
      </div>
    </section>
  );
}
