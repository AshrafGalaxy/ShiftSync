"use client";

import { motion } from "framer-motion";
import {
  Brain,
  AlertTriangle,
  Search,
  Download,
  Building2,
  UserCheck,
  FileSpreadsheet,
  FileText,
  CalendarRange,
} from "lucide-react";

/** §9 — Bento Grid Feature Layout */

// ─── Mini visuals ────────────────────────────────────────────────────────────

function MiniTimetable() {
  const rows = [
    ["bg-primary",       null,               "bg-foreground/60"],
    [null,               "bg-foreground/40", "bg-foreground/40"],
    ["bg-primary",       "bg-foreground/20", null              ],
    [null,               "bg-foreground/60", "bg-primary"      ],
  ] as (string | null)[][];

  return (
    <div className="grid gap-1.5 mt-4" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
      {rows.flatMap((row, ri) =>
        row.map((tone, ci) =>
          tone ? (
            <motion.div
              key={`${ri}-${ci}`}
              initial={{ opacity: 0, scale: 0.7 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: (ri * 3 + ci) * 0.04, type: "spring", stiffness: 300, damping: 22 }}
              className={`h-8 rounded-md ${tone} border border-border/40`}
            />
          ) : (
            <div key={`${ri}-${ci}`} className="h-8 rounded-md bg-muted border border-border" />
          )
        )
      )}
    </div>
  );
}

function GhostRoomVisual() {
  return (
    <div className="mt-4 space-y-2">
      {[1, 2].map((i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -10 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.12 }}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30"
        >
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse flex-shrink-0" />
          <span className="text-[11px] text-amber-800 dark:text-amber-300 font-mono truncate">
            CS-301 → Ghost Room (TBD) · Slot {i === 1 ? "Wed 10AM" : "Fri 2PM"}
          </span>
        </motion.div>
      ))}
    </div>
  );
}

function ExportVisual() {
  const formats = [
    { icon: FileSpreadsheet, label: "XLSX" },
    { icon: FileText,        label: "PDF"  },
    { icon: CalendarRange,   label: "iCal" },
  ];
  return (
    <div className="mt-4 flex gap-2">
      {formats.map(({ icon: Icon, label }, i) => (
        <motion.div
          key={label}
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.1 }}
          whileHover={{ y: -2, transition: { type: "spring", stiffness: 300 } }}
          className="flex-1 flex flex-col items-center gap-1 py-2.5 rounded-lg border border-border bg-muted/50 cursor-default"
        >
          <Icon className="w-4 h-4 text-foreground" />
          <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
        </motion.div>
      ))}
    </div>
  );
}

function ConflictVisual() {
  const lines = [
    { label: "Faculty overlap · Dr. Sharma",        ok: false },
    { label: "Room capacity · Lab-301 (42 > 40)",   ok: false },
    { label: "Time slot · Mon 9AM resolved",        ok: true  },
  ];
  return (
    <div className="mt-4 space-y-1.5">
      {lines.map((line, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -8 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.1 }}
          className="flex items-center gap-2"
        >
          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${line.ok ? "bg-foreground" : "bg-destructive"}`} />
          <span className={`text-[11px] font-mono ${line.ok ? "text-foreground" : "text-destructive"}`}>{line.label}</span>
        </motion.div>
      ))}
    </div>
  );
}

function MultiTenantVisual() {
  return (
    <div className="mt-4 flex items-center justify-around">
      {["CAMPUS A", "CAMPUS B", "CAMPUS C"].map((inst, i) => (
        <motion.div
          key={inst}
          initial={{ opacity: 0, scale: 0.8 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.1 }}
          className="flex flex-col items-center gap-1.5"
        >
          <div className="w-8 h-8 rounded-lg bg-muted border border-border flex items-center justify-center">
            <Building2 className="w-4 h-4 text-foreground" />
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">{inst}</span>
        </motion.div>
      ))}
    </div>
  );
}

function SubstitutionVisual() {
  return (
    <div className="mt-4 flex items-center gap-3">
      <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-muted border border-border flex items-center justify-center">
        <UserCheck className="w-5 h-5 text-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground">
          <span className="text-foreground font-semibold">Dr. Sharma</span> absent ·{" "}
          <span className="text-foreground font-semibold">Prof. Mehta</span> auto-assigned
        </p>
        <p className="text-[11px] text-muted-foreground mt-0.5">Conflict check passed · Notification sent</p>
      </div>
      <motion.div
        animate={{ scale: [1, 1.15, 1] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        className="w-2 h-2 rounded-full bg-foreground flex-shrink-0"
      />
    </div>
  );
}

// ─── Card component ───────────────────────────────────────────────────────────

interface CardProps {
  icon: React.ElementType;
  title: string;
  description: string;
  children?: React.ReactNode;
  className?: string;
  delay?: number;
}

function BentoCard({
  icon: Icon,
  title,
  description,
  children,
  className = "",
  delay = 0,
}: CardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.45, ease: "easeOut" }}
      className={`group relative bg-card border border-border rounded-xl p-5 hover:border-foreground/25 transition-colors overflow-hidden ${className}`}
    >
      <div className="w-10 h-10 rounded-lg bg-muted border border-border flex items-center justify-center mb-3.5">
        <Icon className="w-5 h-5 text-foreground" />
      </div>
      <h3 className="font-semibold text-foreground mb-1.5">{title}</h3>
      <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
      {children}
    </motion.div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function BentoFeatures() {
  return (
    <div id="features" className="mt-20 scroll-mt-24">
      <div className="text-center mb-12">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-3xl md:text-4xl font-bold mb-3 tracking-tight text-foreground"
        >
          Everything your scheduling team needs
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="text-muted-foreground max-w-2xl mx-auto"
        >
          From faculty shifts to lab continuity — every constraint, handled.
        </motion.p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Row 1 — AI Solver hero (spans 2 cols on lg) + Ghost Room */}
        <BentoCard
          icon={Brain}
          title="AI Constraint Solver"
          description="Google OR-Tools CP-SAT engine solves thousands of constraint variables in seconds — faculty clashes, room limits, workload quotas, all at once."
          className="md:col-span-2 min-h-[220px]"
          delay={0}
        >
          <MiniTimetable />
        </BentoCard>

        <BentoCard
          icon={AlertTriangle}
          title="Ghost Resource Layer"
          description="Never crash on overflow. Ghost rooms absorb excess slots and flag them amber for manual resolution."
          delay={0.08}
        >
          <GhostRoomVisual />
        </BentoCard>

        {/* Row 2 — Export · Conflict · Multi-Tenant */}
        <BentoCard
          icon={Download}
          title="Multi-Format Export"
          description="Excel, PDF, iCal or directly push to Google Calendar — one click."
          delay={0.12}
        >
          <ExportVisual />
        </BentoCard>

        <BentoCard
          icon={Search}
          title="Conflict Refiner"
          description="When generation fails, the refiner pinpoints the exact impossible constraint so you can fix it — not just a generic error."
          delay={0.16}
        >
          <ConflictVisual />
        </BentoCard>

        <BentoCard
          icon={Building2}
          title="Multi-Tenant Architecture"
          description="Row-level security ensures each institution sees only its own data. Register and go in minutes."
          delay={0.2}
        >
          <MultiTenantVisual />
        </BentoCard>

        {/* Row 3 — Substitution full-width */}
        <BentoCard
          icon={UserCheck}
          title="Real-Time Substitution"
          description="Faculty absent? The substitute finder checks conflicts in real-time, auto-assigns the best match, and notifies via the bell system — all within seconds."
          className="lg:col-span-3"
          delay={0.24}
        >
          <SubstitutionVisual />
        </BentoCard>
      </div>
    </div>
  );
}
