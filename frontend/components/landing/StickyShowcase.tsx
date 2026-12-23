"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from "framer-motion";
import {
  Upload,
  Cpu,
  BarChart3,
  Download,
  CheckCircle2,
  FileSpreadsheet,
  CalendarRange,
  FileText,
} from "lucide-react";

// ─── Section definitions ──────────────────────────────────────────────────────

const sections = [
  {
    id: "configure",
    step: "01",
    title: "Configure",
    headline: "Upload in seconds",
    description:
      "Import your faculty list, room inventory, and workload assignments via CSV or the interactive web form. Set constraints — no clashes, min/max lectures, lab continuity — in plain language.",
    icon: Upload,
  },
  {
    id: "generate",
    step: "02",
    title: "Generate",
    headline: "Seconds, not weeks",
    description:
      "Click Generate. The CP-SAT engine evaluates thousands of constraint combinations and produces a conflict-free timetable — or tells you exactly which constraint is impossible.",
    icon: Cpu,
  },
  {
    id: "analyze",
    step: "03",
    title: "Analyze",
    headline: "Real-time insights",
    description:
      "View your resource heatmap — see which faculty are overloaded, which rooms sit empty all week, and which time-slots are bottlenecks. Drill into any constraint conflict.",
    icon: BarChart3,
  },
  {
    id: "export",
    step: "04",
    title: "Export & Share",
    headline: "Every format",
    description:
      "Export to Excel, PDF, or iCal — or push directly to Google Calendar. Every faculty member has their personal schedule on their phone the same day you generate.",
    icon: Download,
  },
] as const;

// ─── Trace Animations ────────────────────────────────────────────────────────

const PILL_LEFT_PATH = "M 24 0 L 16 0 A 16 16 0 0 0 0 16 L 0 32 A 16 16 0 0 0 16 48 L 24 48";
const PILL_RIGHT_PATH = "M 24 0 L 32 0 A 16 16 0 0 1 48 16 L 48 32 A 16 16 0 0 1 32 48 L 24 48";

function PillCircuit({ active }: { active: boolean }) {
  if (!active) return null;
  const pathLengthVariants = {
    animate: {
      pathLength: [0, 0.3, 0.3, 0],
      pathOffset: [0, 0, 0.7, 1],
      opacity:    [0, 0.8, 0.8, 0],
      transition: { duration: 2.2, repeat: Infinity, ease: "linear" as const }
    }
  };
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none z-30 text-ring" viewBox="0 0 48 48" fill="none">
      <motion.path
        d={PILL_LEFT_PATH} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
        variants={pathLengthVariants} animate="animate"
      />
      <motion.path
        d={PILL_RIGHT_PATH} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
        variants={pathLengthVariants} animate="animate"
      />
    </svg>
  );
}

import { MotionValue, useTransform } from "framer-motion";

function ScrollLine({ scrollYProgress, idx, total }: { scrollYProgress: MotionValue<number>; idx: number; total: number }) {
  const start = idx * (1 / total);
  const end = (idx + 1) * (1 / total);
  const height = useTransform(scrollYProgress, [start, end], ["0%", "100%"]);

  return (
    <motion.div
      className="absolute top-0 left-0 w-full bg-foreground origin-top"
      style={{ height }}
    />
  );
}

// ─── Right-panel visuals ─────────────────────────────────────────────────────

function ConfigureVisual({ active }: { active: boolean }) {
  const fields = [
    { label: "Faculty Name",    value: "Dr. Priya Sharma",     width: "w-4/5" },
    { label: "Subject Code",    value: "CS-301",               width: "w-2/5" },
    { label: "Weekly Lectures", value: "4",                    width: "w-1/4" },
    { label: "Lab Continuity",  value: "Yes — 2-slot blocks",  width: "w-3/4" },
  ];
  return (
    <div className="space-y-3">
      {fields.map((f, i) => (
        <motion.div
          key={f.label}
          initial={{ opacity: 0, x: 20 }}
          animate={active ? { opacity: 1, x: 0 } : { opacity: 0, x: 20 }}
          transition={{ delay: i * 0.08, duration: 0.4 }}
          className="bg-muted/50 border border-border rounded-lg p-3"
        >
          <p className="text-[11px] font-medium text-muted-foreground mb-1">{f.label}</p>
          <div className={`h-1 rounded-full bg-primary/20 ${f.width}`} />
          <p className="text-sm font-medium text-foreground mt-1.5 tabular-nums">{f.value}</p>
        </motion.div>
      ))}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
        transition={{ delay: 0.4 }}
        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted border border-border"
      >
        <CheckCircle2 className="w-4 h-4 text-foreground flex-shrink-0" />
        <span className="text-xs text-foreground">CSV validated — 42 faculty, 18 rooms, 156 workloads</span>
      </motion.div>
    </div>
  );
}

function GenerateVisual({ active }: { active: boolean }) {
  const rows = [
    ["bg-primary",       null,               "bg-foreground/60"],
    [null,               "bg-foreground/40", "bg-foreground/40"],
    ["bg-primary",       "bg-foreground/20", null              ],
    ["bg-foreground/60", null,               "bg-primary"      ],
    [null,               "bg-foreground/30", "bg-foreground/75"],
  ] as (string | null)[][];

  return (
    <div className="space-y-3">
      <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
        {rows.flatMap((row, ri) =>
          row.map((tone, ci) =>
            tone ? (
              <motion.div
                key={`${ri}-${ci}`}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={active ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }}
                transition={{ delay: (ri * 3 + ci) * 0.04, type: "spring", stiffness: 280 }}
                className={`h-9 rounded-md ${tone} border border-border/40`}
              />
            ) : (
              <div key={`${ri}-${ci}`} className="h-9 rounded-md bg-muted border border-border" />
            )
          )
        )}
      </div>
      <motion.div
        initial={{ opacity: 0 }}
        animate={active ? { opacity: 1 } : { opacity: 0 }}
        transition={{ delay: 0.8 }}
        className="text-center"
      >
        <span className="inline-flex items-center gap-2 text-xs text-muted-foreground font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-foreground animate-pulse" />
          Benchmarked 40-faculty solve — 12s, 0 conflicts
        </span>
      </motion.div>
    </div>
  );
}

function AnalyzeVisual({ active }: { active: boolean }) {
  const labels = ["Dr. Sharma", "Prof. Mehta", "Ms. Joshi", "Dr. Rao"];
  const intensities = [
    [0.9, 0.2, 0.8, 0.5, 0.4],
    [0.1, 0.7, 0.6, 0.3, 0.9],
    [0.6, 0.5, 0.1, 0.8, 0.2],
    [0.4, 0.9, 0.3, 0.7, 0.5],
  ];

  const getColor = (v: number) =>
    v > 0.7
      ? "bg-foreground/85"
      : v > 0.4
      ? "bg-foreground/45"
      : "bg-foreground/15";

  return (
    <div className="space-y-2.5">
      {labels.map((label, ri) => (
        <motion.div
          key={label}
          initial={{ opacity: 0, x: -10 }}
          animate={active ? { opacity: 1, x: 0 } : { opacity: 0, x: -10 }}
          transition={{ delay: ri * 0.08 }}
          className="flex items-center gap-2"
        >
          <span className="text-[11px] text-muted-foreground w-20 flex-shrink-0 text-right">{label}</span>
          <div className="flex gap-1.5 flex-1">
            {intensities[ri].map((v, ci) => (
              <motion.div
                key={ci}
                initial={{ scaleY: 0 }}
                animate={active ? { scaleY: 1 } : { scaleY: 0 }}
                transition={{ delay: ri * 0.08 + ci * 0.03, type: "spring" }}
                style={{ transformOrigin: "bottom" }}
                className={`flex-1 h-7 rounded-sm ${getColor(v)}`}
              />
            ))}
          </div>
        </motion.div>
      ))}
      <div className="flex justify-end gap-3 mt-1">
        {([
          ["bg-foreground/85", "High"],
          ["bg-foreground/45", "Medium"],
          ["bg-foreground/15", "Low"],
        ] as const).map(([cls, l]) => (
          <span key={l} className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <span className={`w-2 h-2 rounded-sm ${cls}`} />
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

function ExportVisual({ active }: { active: boolean }) {
  const formats = [
    { icon: FileSpreadsheet, label: "Excel (.xlsx)" },
    { icon: FileText,        label: "PDF"           },
    { icon: CalendarRange,   label: "iCal (.ics)"   },
    { icon: CalendarRange,   label: "Google Cal"    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {formats.map(({ icon: Icon, label }, i) => (
        <motion.div
          key={label}
          initial={{ opacity: 0, y: 12 }}
          animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
          transition={{ delay: i * 0.1 }}
          whileHover={{ y: -2, transition: { type: "spring", stiffness: 300 } }}
          className="flex items-center gap-2.5 p-3 rounded-lg border border-border bg-muted/50 cursor-default"
        >
          <Icon className="w-4 h-4 flex-shrink-0 text-foreground" />
          <span className="text-xs font-medium text-foreground">{label}</span>
        </motion.div>
      ))}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

/**
 * §2 — Sticky Scroll Storytelling
 * Container is 4 × 100vh tall. The inner panel sticks at top: 0 / h-screen.
 * Left: section nav (active highlight + gradient indicator).
 * Right: swaps animated visual per active section.
 */
export function StickyShowcase() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const idx = Math.min(
      Math.floor(v * sections.length),
      sections.length - 1
    );
    setActiveIdx(idx);
  });

  const activeSection = sections[activeIdx];
  const Icon = activeSection.icon;

  return (
    <div
      id="how-it-works"
      ref={containerRef}
      style={{ height: `${sections.length * 100}vh` }}
      className="relative mt-20"
    >
      {/* Sticky viewport */}
      <div className="sticky top-0 h-screen flex items-center overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          {/* Section label */}
          <motion.p
            key={activeIdx + "label"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-xs uppercase tracking-widest text-muted-foreground font-semibold mb-6 text-center lg:text-left"
          >
            How ShiftSync works
          </motion.p>

          <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
            {/* ── Left: navigation ── */}
            <div className="relative order-2 lg:order-1 pl-4 lg:pl-0">
              <div className="relative z-10">
              {sections.map((sec, idx) => {
                const SIcon = sec.icon;
                const isActive = idx === activeIdx;
                return (
                  <div
                    key={sec.id}
                    className="flex gap-6 lg:gap-8 items-stretch relative z-10"
                  >
                    {/* Step pill and connecting segment */}
                    <div className="w-12 flex flex-col items-center flex-shrink-0 hidden lg:flex relative z-20">
                      <motion.div
                        animate={{ scale: isActive ? 1.08 : 1 }}
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center relative transition-colors duration-300 z-10 ${
                          isActive
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-card border border-border text-muted-foreground"
                        }`}
                      >
                        <SIcon className="w-5 h-5" />
                        <PillCircuit active={isActive} />
                      </motion.div>

                      {/* Line Segment behind the Icons */}
                      {idx < sections.length - 1 && (
                        <div className="w-[2px] flex-grow bg-border z-0 overflow-hidden -mt-6 -mb-6 relative">
                          <ScrollLine scrollYProgress={scrollYProgress} idx={idx} total={sections.length} />
                        </div>
                      )}
                    </div>

                    {/* Content */}
                    <motion.div
                      className={`flex-1 min-w-0 pt-2 ${idx < sections.length - 1 ? "pb-14" : "pb-2"}`}
                      animate={{ opacity: isActive ? 1 : 0.45 }}
                      transition={{ duration: 0.35 }}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[11px] font-semibold tabular-nums tracking-wider ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                          {sec.step}
                        </span>
                        <span className={`font-semibold text-base ${isActive ? "text-foreground" : "text-muted-foreground"}`}>
                          {sec.title}
                        </span>
                      </div>
                      {isActive && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.35 }}
                        >
                          <p className="text-3xl lg:text-4xl font-semibold tracking-tight mb-4 text-foreground">{sec.headline}</p>
                          <p className="text-muted-foreground text-base lg:text-lg leading-relaxed max-w-md">{sec.description}</p>
                        </motion.div>
                      )}
                    </motion.div>
                  </div>
                );
              })}
            </div>
          </div>

            {/* ── Right: animated visual ── */}
            <div className="order-1 lg:order-2">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeIdx}
                  initial={{ opacity: 0, x: 30, filter: "blur(8px)" }}
                  animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, x: -30, filter: "blur(8px)" }}
                  transition={{ duration: 0.45, ease: "easeInOut" }}
                  className="bg-card border border-border rounded-2xl p-8 lg:p-12 shadow-sm w-full h-[400px] lg:h-[500px] flex flex-col items-center justify-center relative overflow-hidden"
                >
                  {/* Visual header */}
                  <div className="absolute top-8 left-8 flex items-center gap-3 z-20">
                    <Icon className="w-4 h-4 text-foreground" />
                    <span className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">{activeSection.title}</span>
                  </div>

                  {/* Responsive fluid content visual */}
                  <div className="w-full max-w-full z-10 relative px-2 lg:px-4 flex items-center justify-center">
                    <div className="w-full max-w-sm lg:max-w-md">
                      {activeIdx === 0 && <ConfigureVisual active />}
                      {activeIdx === 1 && <GenerateVisual active />}
                      {activeIdx === 2 && <AnalyzeVisual active />}
                      {activeIdx === 3 && <ExportVisual active />}
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

