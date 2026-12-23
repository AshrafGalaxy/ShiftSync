"use client";

import React from "react";
import { motion } from "framer-motion";
import { Database, Cpu, Zap, type LucideIcon } from "lucide-react";

/**
 * 5-second total infinite loop across 5 active stages.
 */
const TOTAL_DURATION = 5;

interface StageTiming {
  start: number; // 0.0 to 1.0
  end: number;
}

const STAGES = {
  node1: { start: 0, end: 0.125 },
  track1: { start: 0.125, end: 0.25 },
  node2: { start: 0.25, end: 0.375 },
  track2: { start: 0.375, end: 0.5 },
  node3: { start: 0.5, end: 0.625 },
};

// Top and Bottom SVG paths for a 96x96 box with 16px border radius
// Starts left-middle (0, 48), goes up/down, to right-middle (96, 48)
const TOP_PATH = "M 0 48 L 0 16 Q 0 0 16 0 L 80 0 Q 96 0 96 16 L 96 48";
const BOTTOM_PATH = "M 0 48 L 0 80 Q 0 96 16 96 L 80 96 Q 96 96 96 80 L 96 48";

function NodeCircuit({ timing }: { timing: StageTiming }) {
  const { start, end } = timing;
  const length = end - start;
  
  // Break down the node stage into: appear/grow, travel, shrink/disappear
  const t0 = start;
  const t1 = start + length * 0.2;
  const t2 = start + length * 0.8;
  const t3 = end;

  const keyframeTimes = [0, t0, t1, t2, t3, 1];

  const pathLengthVariants = {
    animate: {
      pathLength: [0, 0, 0.4, 0.4, 0, 0],
      pathOffset: [0, 0, 0, 0.6, 1, 1],
      opacity:    [0, 0, 1, 1, 0, 0],
      transition: { duration: TOTAL_DURATION, times: keyframeTimes, repeat: Infinity, ease: "linear" as const }
    }
  };

  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none z-30 text-ring" viewBox="0 0 96 96" fill="none">
      <motion.path
        d={TOP_PATH} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
        variants={pathLengthVariants} animate="animate"
      />
      <motion.path
        d={BOTTOM_PATH} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
        variants={pathLengthVariants} animate="animate"
      />
    </svg>
  );
}

function TrackCircuit({ timing }: { timing: StageTiming }) {
  const { start, end } = timing;
  const length = end - start;

  const t0 = start;
  const t1 = start + length * 0.2;
  const t2 = start + length * 0.8;
  const t3 = end;

  const keyframeTimes = [0, t0, t1, t2, t3, 1];

  const trackVariants = {
    animate: {
      pathLength: [0, 0, 0.3, 0.3, 0, 0],
      pathOffset: [0, 0, 0, 0.7, 1, 1],
      opacity:    [0, 0, 0.9, 0.9, 0, 0],
      transition: { duration: TOTAL_DURATION, times: keyframeTimes, repeat: Infinity, ease: "linear" as const }
    }
  };

  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none z-0 text-ring" preserveAspectRatio="none">
      <motion.line
        x1="0%" y1="50%" x2="100%" y2="50%"
        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
        variants={trackVariants}
        animate="animate"
      />
    </svg>
  );
}

export function IntelligenceEngine() {
  const steps: { number: string; title: string; description: string; icon: LucideIcon; timing: StageTiming }[] = [
    {
      number: "01", title: "Ingestion Matrix",
      description: "Your CSVs, room capacities, and workloads translate into a multi-dimensional mathematical matrix.",
      icon: Database, timing: STAGES.node1
    },
    {
      number: "02", title: "Parallel Resolution",
      description: "Google OR-Tools CP-SAT explores millions of permutations to guarantee a zero-conflict schedule.",
      icon: Cpu, timing: STAGES.node2
    },
    {
      number: "03", title: "Tenant Delivery",
      description: "Solved schedules are persisted with row-level tenant isolation and ready for export or calendar sync.",
      icon: Zap, timing: STAGES.node3
    },
  ];

  return (
    <div id="intelligence-engine" className="mt-28 scroll-mt-24 relative">
      <div className="text-center mb-16 px-4">
        <h2 className="text-3xl md:text-5xl font-bold mb-4 tracking-tight text-foreground">
          The CP-SAT Intelligence Engine
        </h2>
        <p className="text-muted-foreground text-base md:text-lg">
          How ShiftSync resolves complex academic constraints in seconds.
        </p>
      </div>

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6">
        {/* Background tracks connecting the nodes */}
        <div className="hidden md:block absolute top-[48px] left-[16%] w-[34%] h-[2px] bg-border z-0" />
        <div className="hidden md:block absolute top-[48px] left-[16%] w-[34%] h-[20px] -mt-[9px] z-0">
          <TrackCircuit timing={STAGES.track1} />
        </div>

        <div className="hidden md:block absolute top-[48px] left-[50%] w-[34%] h-[2px] bg-border z-0" />
        <div className="hidden md:block absolute top-[48px] left-[50%] w-[34%] h-[20px] -mt-[9px] z-0">
          <TrackCircuit timing={STAGES.track2} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 relative z-20">
          {steps.map((step, idx) => {
            const Icon = step.icon;

            const t0 = step.timing.start;
            const t1 = step.timing.start + 0.05;
            const t2 = step.timing.end - 0.05;
            const t3 = step.timing.end;
            const times = [0, t0, t1, t2, t3, 1];

            return (
              <div key={idx} className="relative flex flex-col items-center text-center">
                <div className="w-24 h-24 mb-6 relative flex items-center justify-center">
                  <div className="absolute inset-0 rounded-2xl border border-border bg-card z-10 flex items-center justify-center">
                    <motion.div
                      className="absolute inset-0 rounded-2xl bg-muted"
                      animate={{ opacity: [0, 0, 1, 1, 0, 0] }}
                      transition={{ duration: TOTAL_DURATION, times, repeat: Infinity, ease: "linear" }}
                    />
                    <Icon className="w-8 h-8 text-foreground relative z-20" />
                  </div>
                  <NodeCircuit timing={step.timing} />
                </div>

                <div className="flex flex-col items-center">
                  <span className="text-xs uppercase font-sans font-semibold tracking-widest text-muted-foreground tabular-nums mb-3">
                    Step {step.number}
                  </span>
                  <h3 className="text-lg font-semibold text-foreground mb-2">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-[280px]">
                    {step.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
