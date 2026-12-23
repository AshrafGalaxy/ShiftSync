"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

type Phase = "empty" | "generating" | "complete";

const COURSES = [
  { code: "CS301",   style: "bg-primary text-primary-foreground" },
  { code: "ML_LAB",  style: "bg-primary/85 text-primary-foreground" },
  { code: "DMS_TUT", style: "bg-accent text-accent-foreground border border-primary/20" },
  { code: "OS_LAB",  style: "bg-primary/15 text-primary border border-primary/30" },
  { code: "MATH_II", style: "bg-secondary text-secondary-foreground border border-border" },
];

const DAYS  = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const TIMES = ["8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM"];

/**
 * Fixed timetable grid layout — no Math.random(), SSR-safe.
 * Each entry is [dayIdx, timeIdx, courseIdx].
 */
const FINAL_GRID: [number, number, number][] = [
  [0, 0, 0], [0, 1, 0], [0, 3, 1], [0, 5, 2], [0, 7, 3],
  [1, 0, 1], [1, 2, 0], [1, 4, 4], [1, 6, 2],
  [2, 1, 3], [2, 2, 3], [2, 4, 0], [2, 6, 1],
  [3, 0, 2], [3, 3, 4], [3, 5, 0], [3, 7, 1],
  [4, 0, 0], [4, 2, 2], [4, 4, 3], [4, 6, 4],
];

/**
 * §10 — Morphing Timetable Demo
 * Cycles through three phases:
 *  1. Empty  — blank grid, "awaiting generation"
 *  2. Generating — cells fill one by one (CP-SAT solving animation)
 *  3. Complete — full grid, benchmarked "12s" badge
 * Then loops back silently.
 */
export function MorphingTimetable() {
  const [phase, setPhase]               = useState<Phase>("empty");
  const [visibleCells, setVisibleCells] = useState(0);
  const [showBadge, setShowBadge]       = useState(false);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];

    const runCycle = () => {
      setPhase("empty");
      setVisibleCells(0);
      setShowBadge(false);

      // 1.8 s in empty state, then start generating
      timers.push(setTimeout(() => {
        setPhase("generating");

        // Fill each cell with a staggered delay
        FINAL_GRID.forEach((_, idx) => {
          timers.push(setTimeout(() => {
            setVisibleCells(idx + 1);
          }, idx * 110));
        });

        const fillDuration = FINAL_GRID.length * 110;

        // Complete state after all cells are filled
        timers.push(setTimeout(() => {
          setPhase("complete");
          setShowBadge(true);
        }, fillDuration + 350));

        // Restart cycle after 4 s in complete state
        timers.push(setTimeout(runCycle, fillDuration + 4500));
      }, 1800));
    };

    runCycle();
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.9, duration: 0.6 }}
      className="mt-20 rounded-2xl border border-border bg-card p-5 max-w-4xl mx-auto shadow-sm"
    >
      {/* Status bar */}
      <div className="flex items-center justify-between mb-4 px-1">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full transition-colors duration-500 ${
              phase === "empty"
                ? "bg-muted-foreground/40"
                : phase === "generating"
                ? "bg-amber-500 animate-pulse"
                : "bg-primary"
            }`}
          />
          <span className="text-xs text-muted-foreground font-medium tracking-wide">
            {phase === "empty"
              ? "Awaiting generation…"
              : phase === "generating"
              ? "CP-SAT solver running…"
              : "Conflict-free timetable ready"}
          </span>
        </div>
        {phase === "generating" && (
          <span className="text-xs text-amber-700 dark:text-amber-400 font-sans font-medium tabular-nums">
            {visibleCells} / {FINAL_GRID.length} slots
          </span>
        )}
      </div>

      {/* Grid (horizontally scrollable on very narrow phones) */}
      <div className="overflow-x-auto">
        <div
          className="grid gap-1.5 min-w-[460px]"
          style={{ gridTemplateColumns: "3.5rem repeat(5, 1fr)" }}
        >
        {/* Header row */}
        <div />
        {DAYS.map((d) => (
          <div key={d} className="text-center text-[11px] font-semibold text-muted-foreground pb-1.5">
            {d}
          </div>
        ))}

        {/* Body */}
        {TIMES.flatMap((time, timeIdx) => [
          <div
            key={`label-${timeIdx}`}
            className="text-[11px] text-muted-foreground flex items-center h-10 pr-1 tabular-nums"
          >
            {time}
          </div>,
          ...DAYS.map((_, dayIdx) => {
            const cellIdx = FINAL_GRID.findIndex(
              ([d, t]) => d === dayIdx && t === timeIdx
            );
            const isVisible =
              cellIdx !== -1 &&
              (phase === "complete" ||
                (phase === "generating" && cellIdx < visibleCells));
            const course =
              cellIdx !== -1 ? COURSES[FINAL_GRID[cellIdx][2]] : null;
            const isJustFilled =
              phase === "generating" && cellIdx === visibleCells - 1;

            return (
              <div key={`cell-${dayIdx}-${timeIdx}`} className="h-10 relative">
                <AnimatePresence>
                  {isVisible && course ? (
                    <motion.div
                      key="filled"
                      initial={{ opacity: 0, scale: 0.55 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.55 }}
                      transition={{ type: "spring", stiffness: 320, damping: 22 }}
                      className={`absolute inset-0 rounded-md ${course.style} flex items-center justify-center text-[10px] font-semibold tracking-wide select-none ${
                        isJustFilled ? "ring-2 ring-ring/60" : ""
                      }`}
                    >
                      {course.code}
                    </motion.div>
                  ) : (
                    <div
                      key="empty"
                      className="absolute inset-0 rounded-md bg-muted/60 border border-border"
                    />
                  )}
                </AnimatePresence>
              </div>
            );
          }),
        ])}
        </div>
      </div>

      {/* Generation badge container (fixed height to prevent layout shift) */}
      <div className="h-10 flex items-center justify-center mt-2">
        <AnimatePresence>
          {showBadge && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.4 }}
              className="text-center"
            >
              <span className="inline-flex items-center gap-2 text-xs text-primary font-medium tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                Conflict-free · benchmarked 40-faculty solve in 12s
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
