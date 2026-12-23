"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Playable isometric CP-SAT Scheduler Console inspired by iso-figure:
 * flat 2D rectangles and text mapped onto true 30° isometric planes via SVG
 * matrix() transforms, non-scaling hairline strokes, and tactile pressable keys.
 */

const C = Math.cos(Math.PI / 6);
const S = Math.sin(Math.PI / 6);
const OX = 262;
const OY = 282;

type Pt3 = readonly [number, number, number];

const project = (x: number, y: number, z: number): readonly [number, number] => [
  (x - y) * C + OX,
  (x + y) * S - z + OY,
];

const dir = (x: number, y: number, z: number): readonly [number, number] => [
  (x - y) * C,
  (x + y) * S - z,
];

function planeMatrix(o: Pt3, u: Pt3, v: Pt3): string {
  const op = project(o[0], o[1], o[2]);
  const up = dir(u[0], u[1], u[2]);
  const vp = dir(v[0], v[1], v[2]);
  return `matrix(${up[0].toFixed(4)} ${up[1].toFixed(4)} ${vp[0].toFixed(4)} ${vp[1].toFixed(4)} ${op[0].toFixed(2)} ${op[1].toFixed(2)})`;
}

const TOP = (x: number, y: number, z: number) => planeMatrix([x, y, z], [1, 0, 0], [0, 1, 0]);
const FRONT = (x: number, y: number, z: number) => planeMatrix([x, y, z], [1, 0, 0], [0, 0, -1]);
const SIDE = (x: number, y: number, z: number) => planeMatrix([x, y, z], [0, -1, 0], [0, 0, -1]);

interface DayData {
  readonly code: string;
  readonly slots: readonly string[];
  readonly clashes: number;
  readonly ghost: number;
  readonly status: string;
}

const DAYS: readonly DayData[] = [
  { code: "MON", slots: ["CS301 · 09:00", "ML_LAB · 10–12", "DMS_TUT · 14:00"], clashes: 0, ghost: 0, status: "optimal" },
  { code: "TUE", slots: ["OS_LAB · 09–11", "CS301 · 13:00", "MATH · 15:00"], clashes: 0, ghost: 0, status: "optimal" },
  { code: "WED", slots: ["DMS · 09:00", "AI_LAB · 11–13", "CS301 · 15:00"], clashes: 0, ghost: 0, status: "optimal" },
  { code: "THU", slots: ["CS301 · 08:00", "ML_LAB · 10–12", "OS_TUT · 14:00"], clashes: 0, ghost: 0, status: "optimal" },
  { code: "FRI", slots: ["MATH · 09:00", "CS301 · 11:00", "TBD · GHOST"], clashes: 0, ghost: 1, status: "overflow" },
];

function IsoBox({
  x,
  y,
  z,
  w,
  d,
  h,
  r = 0,
  active = false,
}: {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  r?: number;
  active?: boolean;
}) {
  const sr = Math.min(r, h / 4);
  const faceFill = active ? "var(--con-live)" : "var(--con-body)";
  const topFill = active ? "var(--con-live)" : "var(--con-deck)";
  const strokeCol = active ? "var(--con-live)" : "var(--con-line)";

  return (
    <>
      <g transform={SIDE(x + w, y + d, z + h)}>
        <rect
          width={d}
          height={h}
          rx={sr}
          fill={faceFill}
          stroke={strokeCol}
          strokeWidth={active ? 1.25 : 1}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </g>
      <g transform={FRONT(x, y + d, z + h)}>
        <rect
          width={w}
          height={h}
          rx={sr}
          fill={faceFill}
          stroke={strokeCol}
          strokeWidth={active ? 1.25 : 1}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </g>
      <g transform={TOP(x, y, z + h)}>
        <rect
          width={w}
          height={d}
          rx={r}
          fill={topFill}
          stroke={strokeCol}
          strokeWidth={active ? 1.25 : 1}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </g>
    </>
  );
}

export interface SchedulerConsoleIsoProps {
  readonly className?: string;
}

export function SchedulerConsoleIso({ className }: SchedulerConsoleIsoProps) {
  const [dayIdx, setDayIdx] = React.useState(0);
  const [solves, setSolves] = React.useState(1);
  const [pressedKey, setPressedKey] = React.useState<string | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const flashKey = React.useCallback((id: string) => {
    setPressedKey(id);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setPressedKey(null), 90);
  }, []);

  const selectDay = React.useCallback(
    (idx: number) => {
      flashKey(`day-${idx}`);
      setDayIdx(idx);
    },
    [flashKey]
  );

  const runSolve = React.useCallback(() => {
    flashKey("solve");
    setSolves((n) => n + 1);
    setDayIdx((prev) => (prev + 1) % DAYS.length);
  }, [flashKey]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key >= "1" && e.key <= "5") {
      e.preventDefault();
      selectDay(Number(e.key) - 1);
    } else if (e.key.toLowerCase() === "g") {
      e.preventDefault();
      runSolve();
    }
  };

  const d = DAYS[dayIdx];

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative rounded-2xl border border-border bg-card p-5 sm:p-6 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        // Light mode #1B458C console palette
        "[--con-body:#EEF3FA] [--con-deck:#FFFFFF] [--con-screen:#F4F7FC] [--con-line:#4C6282] [--con-detail:#BCC8DA] [--con-ink:#0F1E36] [--con-muted:#586C87] [--con-live:#1B458C] [--con-on-live:#FFFFFF] [--con-ghost:#B45309]",
        // Dark mode #5A8CE0 console palette
        "dark:[--con-body:#151F33] dark:[--con-deck:#1B2740] dark:[--con-screen:#0B111D] dark:[--con-line:#5B7294] dark:[--con-detail:#334663] dark:[--con-ink:#EEF3FA] dark:[--con-muted:#8CA0BC] dark:[--con-live:#5A8CE0] dark:[--con-on-live:#0B111D] dark:[--con-ghost:#F59E0B]",
        className
      )}
    >
      {/* Top plate captions */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tracking-wider text-muted-foreground mb-2">
        <span className="text-foreground font-medium">Fig 2</span>
        <span className="uppercase">CP-SAT Scheduler Console</span>
      </div>

      {/* Isometric playable SVG */}
      <svg
        viewBox="0 0 524 448"
        role="img"
        aria-label="Interactive isometric CP-SAT scheduler console with clickable MON through FRI keys and a SOLVE button that updates the live screen readout. Press 1 to 5 or G."
        className="w-full h-auto block select-none"
      >
        {/* Base desk chassis */}
        <IsoBox x={-165} y={-90} z={0} w={330} d={185} h={24} r={10} />

        {/* Right deck vent slits */}
        <g transform={TOP(125, -68, 24)}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <line
              key={`dv-${i}`}
              x1={0}
              y1={i * 10}
              x2={22}
              y2={i * 10}
              stroke="var(--con-detail)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>

        {/* Front-left bevel vents */}
        <g transform={FRONT(-145, 95, 18)}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <line
              key={`fv-${i}`}
              x1={i * 7}
              y1={0}
              x2={i * 7}
              y2={10}
              stroke="var(--con-detail)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>

        {/* Rear display console housing */}
        <IsoBox x={-145} y={-72} z={24} w={240} d={74} h={118} r={8} />

        {/* Live CRT display face */}
        <g transform={FRONT(-128, 2, 128)}>
          <rect
            x={0}
            y={0}
            width={206}
            height={84}
            rx={5}
            fill="var(--con-screen)"
            stroke="var(--con-line)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <text
            x={12}
            y={16}
            fontSize={7.5}
            fontWeight={700}
            fill="var(--con-live)"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {`SHIFT_MATRIX · ${d.code}`}
          </text>
          <text
            x={194}
            y={16}
            fontSize={7}
            textAnchor="end"
            fill="var(--con-muted)"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {`#${String(solves).padStart(3, "0")}`}
          </text>
          <line
            x1={12}
            y1={22}
            x2={194}
            y2={22}
            stroke="var(--con-detail)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          {d.slots.map((slot, idx) => {
            const isGhost = slot.includes("GHOST");
            return (
              <text
                key={`${d.code}-${slot}`}
                x={12}
                y={38 + idx * 14}
                fontSize={7.2}
                fontWeight={isGhost ? 700 : 400}
                fill={isGhost ? "var(--con-ghost)" : "var(--con-ink)"}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {`> ${slot}`}
              </text>
            );
          })}
          <line
            x1={12}
            y1={70}
            x2={194}
            y2={70}
            stroke="var(--con-detail)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <text
            x={12}
            y={80}
            fontSize={6.5}
            fill="var(--con-muted)"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {`GAP 0.00% · ${d.clashes} CLASH · ${d.ghost} GHOST`}
          </text>
        </g>

        {/* Side status module */}
        <IsoBox x={106} y={-68} z={24} w={42} d={62} h={72} r={5} />
        <g transform={FRONT(114, -6, 86)}>
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={`sv-${i}`}
              x1={0}
              y1={i * 9}
              x2={26}
              y2={i * 9}
              stroke="var(--con-detail)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>

        {/* Pressable weekday keys */}
        {DAYS.map((day, idx) => {
          const x = -142 + idx * 44;
          const isSelected = idx === dayIdx;
          const isDown = pressedKey === `day-${idx}`;
          return (
            <g
              key={day.code}
              role="button"
              tabIndex={0}
              aria-label={`Select ${day.code}`}
              onClick={() => selectDay(idx)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  selectDay(idx);
                }
              }}
              className="cursor-pointer transition-transform duration-75 ease-out motion-reduce:transition-none outline-none"
              style={{ transform: isDown ? "translateY(4px)" : "translateY(0px)" }}
            >
              <IsoBox x={x} y={28} z={24} w={38} d={42} h={16} r={4} active={isSelected} />
              <g transform={TOP(x, 28, 40)}>
                <text
                  x={19}
                  y={24}
                  fontSize={8.5}
                  fontWeight={700}
                  textAnchor="middle"
                  fill={isSelected ? "var(--con-on-live)" : "var(--con-ink)"}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {day.code}
                </text>
              </g>
            </g>
          );
        })}

        {/* Pressable SOLVE button */}
        <g
          role="button"
          tabIndex={0}
          aria-label="Run simulated solve"
          onClick={runSolve}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              runSolve();
            }
          }}
          className="cursor-pointer transition-transform duration-75 ease-out motion-reduce:transition-none outline-none"
          style={{ transform: pressedKey === "solve" ? "translateY(4px)" : "translateY(0px)" }}
        >
          <IsoBox x={90} y={28} z={24} w={58} d={42} h={18} r={4} />
          <g transform={TOP(90, 28, 42)}>
            <text
              x={29}
              y={24}
              fontSize={8.5}
              fontWeight={700}
              textAnchor="middle"
              fill="var(--con-live)"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              SOLVE
            </text>
          </g>
        </g>

        {/* Front engraved deck rule */}
        <g transform={TOP(-142, 76, 24)}>
          <line
            x1={0}
            y1={6}
            x2={290}
            y2={6}
            stroke="var(--con-detail)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      </svg>

      {/* Bottom plate captions + live readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] mt-2 pt-3 border-t border-border">
        <span className="uppercase tracking-wider text-muted-foreground">
          Click keys or press 1–5 / G
        </span>
        <span className="text-primary font-medium tabular-nums">
          {`${d.code.toLowerCase()} · ${d.status} · ${d.clashes} clashes · ${d.ghost} ghost · run #${solves}`}
        </span>
      </div>
    </div>
  );
}
