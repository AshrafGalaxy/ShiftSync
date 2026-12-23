"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const ORIGIN_X = 330;
const ORIGIN_Y = 104;
const STEP_X = 46; // cos(30°) * 53.1
const STEP_Y = 26.55; // sin(30°) * 53.1

/** Exact 30° isometric projection: u = day (down-right), v = hour (down-left), z = height (up) */
function iso(u: number, v: number, z = 0): [number, number] {
  return [
    ORIGIN_X + (u - v) * STEP_X,
    ORIGIN_Y + (u + v) * STEP_Y - z,
  ];
}

function pts(coords: readonly (readonly [number, number])[]): string {
  return coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

function prismFaces(
  u: number,
  v: number,
  du: number,
  dv: number,
  h: number,
  zBase = 0
) {
  const b10 = iso(u + du, v, zBase);
  const b11 = iso(u + du, v + dv, zBase);
  const b01 = iso(u, v + dv, zBase);

  const t00 = iso(u, v, zBase + h);
  const t10 = iso(u + du, v, zBase + h);
  const t11 = iso(u + du, v + dv, zBase + h);
  const t01 = iso(u, v + dv, zBase + h);

  return {
    top: pts([t00, t10, t11, t01]),
    left: pts([b01, b11, t11, t01]), // front-left face (+v side)
    right: pts([b10, b11, t11, t10]), // front-right face (+u side)
    centerTop: iso(u + du / 2, v + dv / 2, zBase + h),
    outline: pts([t00, t10, b10, b11, b01, t01]),
    topEdge: pts([t00, t10, t11, t01]),
  };
}

interface IsoBlock {
  readonly id: string;
  readonly u: number;
  readonly v: number;
  readonly du: number;
  readonly dv: number;
  readonly h: number;
  readonly day: number;
  readonly label: string;
  readonly sub?: string;
  readonly kind: "theory" | "lab" | "tutorial" | "ghost";
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI"] as const;
const HOURS = ["9", "10", "11", "12", "1", "2"] as const; // v=3 is lunch channel (12 PM)

/**
 * Conflict-free academic timetable blocks mapped straight onto the 5×6 iso slab.
 * Ordered strictly back-to-front by (u + v) for clean painter's order.
 */
const RAW_BLOCKS: readonly IsoBlock[] = [
  // Row sum 0..1
  { id: "cs301", u: 0.1, v: 0.1, du: 0.8, dv: 0.8, h: 20, day: 0, label: "CS301", kind: "theory" },
  { id: "os204", u: 2.1, v: 0.1, du: 0.8, dv: 0.8, h: 20, day: 2, label: "OS204", kind: "theory" },
  { id: "net", u: 4.1, v: 0.1, du: 0.8, dv: 0.8, h: 20, day: 4, label: "NET", kind: "theory" },

  // Contiguous 2-hour ML Lab block on Tue (v = 1..3)
  { id: "ml-lab", u: 1.08, v: 1.08, du: 0.84, dv: 1.84, h: 30, day: 1, label: "ML LAB", sub: "2H BLOCK", kind: "lab" },

  // Mid-morning row
  { id: "dbms-t", u: 3.1, v: 1.1, du: 0.8, dv: 0.8, h: 11, day: 3, label: "TUT", kind: "tutorial" },

  // Late morning row
  { id: "math2", u: 0.1, v: 2.1, du: 0.8, dv: 0.8, h: 20, day: 0, label: "MATH", kind: "theory" },
  { id: "algo", u: 4.1, v: 2.1, du: 0.8, dv: 0.8, h: 20, day: 4, label: "ALGO", kind: "theory" },

  // Afternoon (after recessed v=3..4 Lunch channel)
  { id: "se-tut", u: 1.1, v: 4.1, du: 0.8, dv: 0.8, h: 11, day: 1, label: "TUT", kind: "tutorial" },
  { id: "ai-lab", u: 2.08, v: 4.08, du: 0.84, dv: 1.84, h: 30, day: 2, label: "AI LAB", sub: "2H BLOCK", kind: "lab" },
  { id: "dbms", u: 0.1, v: 5.1, du: 0.8, dv: 0.8, h: 20, day: 0, label: "DBMS", kind: "theory" },
  { id: "stat", u: 3.1, v: 4.1, du: 0.8, dv: 0.8, h: 20, day: 3, label: "STAT", kind: "theory" },
  { id: "hci", u: 4.1, v: 5.1, du: 0.8, dv: 0.8, h: 11, day: 4, label: "TUT", kind: "tutorial" },

  // Detached overflow bay (Ghost-Room fallback)
  { id: "ghost", u: 5.45, v: 3.3, du: 0.92, dv: 0.92, h: 16, day: 3, label: "TBD", sub: "GHOST", kind: "ghost" },
];

const BLOCKS: readonly IsoBlock[] = [...RAW_BLOCKS].sort(
  (a, b) => a.u + a.v - (b.u + b.v)
);

export function HeroIsoScheduler() {
  const prefersReducedMotion = useReducedMotion();
  // -1 = empty scan start, 0..4 = active day, 5 = solved hold
  const [phase, setPhase] = useState<number>(prefersReducedMotion ? 5 : 0);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const steps = [0, 1, 2, 3, 4, 5];
    let idx = 0;
    let timer: ReturnType<typeof setTimeout>;

    const advance = () => {
      const current = steps[idx];
      setPhase(current);
      const wait = current === 5 ? 3600 : 880;
      idx = (idx + 1) % steps.length;
      timer = setTimeout(advance, wait);
    };

    timer = setTimeout(advance, 650);
    return () => clearTimeout(timer);
  }, [prefersReducedMotion]);

  const baseSlab = prismFaces(0, 0, 5, 6, 16, -16);
  const lunchChannel = prismFaces(0, 3, 5, 1, 1.5, -1.5);
  const ghostPad = prismFaces(5.32, 3.17, 1.18, 1.18, 10, -10);

  // Moving gantry position along day axis (u)
  const gantryU = phase >= 5 ? 4.92 : Math.min(4.92, Math.max(0.08, phase + 0.5));
  const gantryLeftFront = iso(gantryU, 6, 0);
  const gantryLeftTop = iso(gantryU, 6, 52);
  const gantryBackTop = iso(gantryU, 0, 52);
  const gantryBackFloor = iso(gantryU, 0, 0);
  const gantrySheet = pts([gantryBackFloor, gantryBackTop, gantryLeftTop, gantryLeftFront]);

  // Ghost fallback dashed arc from Thu (3.5, 5.5) -> Ghost bay (5.91, 3.76)
  const ghostSrc = iso(3.5, 5.5, 1);
  const ghostDst = iso(5.45, 3.76, 10);
  const ghostMid: [number, number] = [(ghostSrc[0] + ghostDst[0]) / 2, (ghostSrc[1] + ghostDst[1]) / 2 - 22];

  // Callout anchors
  const labPinAnchor = iso(1.5, 1.6, 30);
  const lunchPinAnchor = iso(0.25, 3.5, 0);
  const ghostPinAnchor = iso(5.91, 3.76, 16);
  const solvedPinAnchor = iso(4.5, 0.5, 20);

  // Iso text matrix lying flat on top face (x along +u day axis, y along +v hour axis)
  const isoTopText = (cx: number, cy: number, rotate = 0) => {
    const base = `matrix(0.866 0.5 -0.866 0.5 ${cx.toFixed(1)} ${cy.toFixed(1)})`;
    return rotate ? `${base} rotate(${rotate})` : base;
  };

  return (
    <div
      className="relative mx-auto w-full max-w-[660px] select-none
        [--iso-ink:#0D2144] [--iso-slab-top:#F4F7FC] [--iso-slab-left:#DCE6F5] [--iso-slab-right:#BDD0EB] [--iso-grid:#C8D6EB]
        [--iso-lab-top:#1B458C] [--iso-lab-left:#14356B] [--iso-lab-right:#0D244C] [--iso-lab-ink:#F8FAFC]
        [--iso-th-top:#FFFFFF] [--iso-th-left:#DCE7F6] [--iso-th-right:#A9C0E2] [--iso-th-ink:#0F2347]
        [--iso-tut-top:#DCE7F6] [--iso-tut-left:#B4CAE8] [--iso-tut-right:#8CAAD4] [--iso-tut-ink:#14356B]
        [--iso-lunch:#E6EEF8] [--iso-lunch-ink:#52647F]
        [--iso-ghost-top:#FEF3C7] [--iso-ghost-left:#FCD34D] [--iso-ghost-right:#D97706] [--iso-ghost-ink:#92400E] [--iso-ghost-stroke:#B45309]
        [--iso-badge-bg:#FFFFFF] [--iso-badge-ink:#0F1E36] [--iso-muted:#52647F] [--iso-primary:#1B458C] [--iso-shadow:rgba(15,30,54,0.12)]
        dark:[--iso-ink:#8FB0E6] dark:[--iso-slab-top:#172238] dark:[--iso-slab-left:#111A2C] dark:[--iso-slab-right:#0B1220] dark:[--iso-grid:#263653]
        dark:[--iso-lab-top:#5A8CE0] dark:[--iso-lab-left:#3967B8] dark:[--iso-lab-right:#224480] dark:[--iso-lab-ink:#081226]
        dark:[--iso-th-top:#223352] dark:[--iso-th-left:#192740] dark:[--iso-th-right:#111C30] dark:[--iso-th-ink:#EDF2FA]
        dark:[--iso-tut-top:#2C4066] dark:[--iso-tut-left:#1E2E4D] dark:[--iso-tut-right:#142038] dark:[--iso-tut-ink:#C7DAFA]
        dark:[--iso-lunch:#121B2E] dark:[--iso-lunch-ink:#8EA3C1]
        dark:[--iso-ghost-top:#451A03] dark:[--iso-ghost-left:#78350F] dark:[--iso-ghost-right:#B45309] dark:[--iso-ghost-ink:#FCD34D] dark:[--iso-ghost-stroke:#F59E0B]
        dark:[--iso-badge-bg:#121A2A] dark:[--iso-badge-ink:#EDF2FA] dark:[--iso-muted:#8EA3C1] dark:[--iso-primary:#5A8CE0] dark:[--iso-shadow:rgba(0,0,0,0.45)]"
    >
      <svg
        viewBox="-24 14 700 472"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Isometric academic scheduling matrix demonstrating ShiftSync locking Theory, 2-hour Lab blocks, Tutorials, excluded Lunch break, and Ghost-Room overflow with zero clashes"
      >
        <defs>
          <pattern
            id="hero-lunch-hatch"
            width="8"
            height="8"
            patternTransform="rotate(30)"
            patternUnits="userSpaceOnUse"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="var(--iso-grid)"
              strokeWidth="1.5"
            />
          </pattern>
          <filter id="hero-iso-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
          <marker
            id="hero-arrow-primary"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--iso-primary)" />
          </marker>
          <marker
            id="hero-arrow-ghost"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--iso-ghost-stroke)" />
          </marker>
        </defs>

        {/* Ground contact shadow under main slab + overflow bay */}
        <polygon
          points={pts([
            iso(0.1, 0.1, -24),
            iso(5.1, 0.1, -24),
            iso(5.1, 6.1, -24),
            iso(0.1, 6.1, -24),
          ])}
          fill="var(--iso-shadow)"
          filter="url(#hero-iso-blur)"
        />
        <polygon
          points={pts([
            iso(5.4, 3.25, -18),
            iso(6.58, 3.25, -18),
            iso(6.58, 4.43, -18),
            iso(5.4, 4.43, -18),
          ])}
          fill="var(--iso-shadow)"
          filter="url(#hero-iso-blur)"
        />

        {/* Main chamfered 5x6 scheduling slab */}
        <g stroke="var(--iso-ink)" strokeWidth="0.9" strokeLinejoin="round">
          <polygon points={baseSlab.left} fill="var(--iso-slab-left)" />
          <polygon points={baseSlab.right} fill="var(--iso-slab-right)" />
          <polygon points={baseSlab.top} fill="var(--iso-slab-top)" />
        </g>

        {/* Machined tick notches along slab front-left skirt */}
        <g stroke="var(--iso-ink)" strokeOpacity="0.28" strokeWidth="0.8">
          {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5].map((u) => {
            const [x1, y1] = iso(u, 6, -3);
            const [x2, y2] = iso(u, 6, Number.isInteger(u) ? -12 : -7);
            return <line key={`tick-${u}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>

        {/* Directional solve axis arrow along front-left edge */}
        <g>
          <line
            x1={iso(0.25, 6.72, -6)[0]}
            y1={iso(0.25, 6.72, -6)[1]}
            x2={iso(4.75, 6.72, -6)[0]}
            y2={iso(4.75, 6.72, -6)[1]}
            stroke="var(--iso-primary)"
            strokeWidth="1.1"
            strokeOpacity="0.65"
            markerEnd="url(#hero-arrow-primary)"
          />
          <text
            transform={isoTopText(...iso(2.5, 7.05, -6))}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--iso-primary)"
            fontSize="7.5"
            fontWeight="700"
            letterSpacing="1.8"
          >
            CP-SAT SOLVE · MON → FRI
          </text>
        </g>

        {/* Recessed Lunch channel across v=3..4 */}
        <g>
          <polygon points={lunchChannel.top} fill="var(--iso-lunch)" />
          <polygon points={lunchChannel.top} fill="url(#hero-lunch-hatch)" opacity="0.65" />
          <polygon
            points={lunchChannel.top}
            fill="none"
            stroke="var(--iso-grid)"
            strokeWidth="0.9"
            strokeDasharray="3 2"
          />
          <text
            transform={isoTopText(...iso(2.5, 3.55, 0.5))}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--iso-lunch-ink)"
            fontSize="9"
            fontWeight="600"
            letterSpacing="2.4"
          >
            LUNCH BREAK · EXCLUDED
          </text>
        </g>

        {/* Fine isometric grid lines */}
        <g stroke="var(--iso-grid)" strokeWidth="0.8">
          {[1, 2, 3, 4].map((u) => {
            const [x1, y1] = iso(u, 0, 0);
            const [x2, y2] = iso(u, 6, 0);
            return <line key={`gu-${u}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
          {[1, 2, 3, 4, 5].map((v) => {
            const [x1, y1] = iso(0, v, 0);
            const [x2, y2] = iso(5, v, 0);
            return <line key={`gv-${v}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>

        {/* Isometric axis labels along slab edges (MON..FRI, hours 9..2) */}
        <g fill="var(--iso-muted)" fontSize="8.5" fontWeight="700" letterSpacing="1.2">
          {DAYS.map((day, idx) => {
            const [lx, ly] = iso(idx + 0.5, 6.32, 0);
            return (
              <text
                key={day}
                transform={isoTopText(lx, ly)}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {day}
              </text>
            );
          })}
          {HOURS.map((hr, idx) => {
            const [hx, hy] = iso(-0.34, idx + 0.5, 0);
            return (
              <text
                key={hr}
                transform={isoTopText(hx, hy)}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {hr}
              </text>
            );
          })}
        </g>

        {/* Detached overflow pad (Ghost-Room bay) */}
        <g stroke="var(--iso-ghost-stroke)" strokeWidth="0.9" strokeLinejoin="round">
          <polygon points={ghostPad.left} fill="var(--iso-slab-left)" />
          <polygon points={ghostPad.right} fill="var(--iso-slab-right)" />
          <polygon
            points={ghostPad.top}
            fill="var(--iso-ghost-top)"
            strokeDasharray="3.5 2.5"
          />
        </g>

        {/* Looped vertical CP-SAT constraint scanner plane */}
        {!prefersReducedMotion && (
          <motion.g
            initial={false}
            animate={{
              opacity: phase >= 5 ? 0.14 : 0.72,
            }}
            transition={{ duration: 0.45 }}
            style={{ pointerEvents: "none" }}
          >
            <motion.polygon
              points={gantrySheet}
              fill="var(--iso-primary)"
              fillOpacity="0.09"
              stroke="var(--iso-primary)"
              strokeWidth="1.2"
              strokeDasharray="4 3"
              transition={{ type: "spring", stiffness: 120, damping: 22 }}
            />
            <line
              x1={gantryBackFloor[0]}
              y1={gantryBackFloor[1]}
              x2={gantryLeftFront[0]}
              y2={gantryLeftFront[1]}
              stroke="var(--iso-primary)"
              strokeWidth="2"
              opacity="0.85"
            />
          </motion.g>
        )}

        {/* Dashed fallback path with arrowhead & traveling pulse from blocked Thu slot to Ghost-Room bay */}
        <motion.path
          id="hero-ghost-route"
          d={`M ${ghostSrc[0].toFixed(1)} ${ghostSrc[1].toFixed(1)} Q ${ghostMid[0].toFixed(1)} ${ghostMid[1].toFixed(1)} ${ghostDst[0].toFixed(1)} ${ghostDst[1].toFixed(1)}`}
          fill="none"
          stroke="var(--iso-ghost-stroke)"
          strokeWidth="1.35"
          strokeDasharray="4.5 3"
          markerEnd="url(#hero-arrow-ghost)"
          initial={false}
          animate={{ opacity: phase >= 3 ? 0.92 : 0.22 }}
          transition={{ duration: 0.4 }}
        />
        {!prefersReducedMotion && (
          <circle r="3" fill="var(--iso-ghost-stroke)">
            <animateMotion
              dur="2.4s"
              repeatCount="indefinite"
              path={`M ${ghostSrc[0].toFixed(1)} ${ghostSrc[1].toFixed(1)} Q ${ghostMid[0].toFixed(1)} ${ghostMid[1].toFixed(1)} ${ghostDst[0].toFixed(1)} ${ghostDst[1].toFixed(1)}`}
            />
          </circle>
        )}
        {/* Active blocked slot target indicator on Thu afternoon */}
        <polygon
          points={pts([
            iso(3.14, 5.14, 0.5),
            iso(3.86, 5.14, 0.5),
            iso(3.86, 5.86, 0.5),
            iso(3.14, 5.86, 0.5),
          ])}
          fill="var(--iso-ghost-top)"
          fillOpacity="0.45"
          stroke="var(--iso-ghost-stroke)"
          strokeWidth="0.9"
          strokeDasharray="2.5 2"
        />

        {/* Extruded academic schedule blocks (strict back-to-front painter's order) */}
        {BLOCKS.map((b) => {
          const faces = prismFaces(b.u, b.v, b.du, b.dv, b.h, 0);
          const active = prefersReducedMotion || phase >= b.day;
          const colors =
            b.kind === "lab"
              ? {
                  top: "var(--iso-lab-top)",
                  left: "var(--iso-lab-left)",
                  right: "var(--iso-lab-right)",
                  ink: "var(--iso-lab-ink)",
                  stroke: "var(--iso-ink)",
                }
              : b.kind === "tutorial"
                ? {
                    top: "var(--iso-tut-top)",
                    left: "var(--iso-tut-left)",
                    right: "var(--iso-tut-right)",
                    ink: "var(--iso-tut-ink)",
                    stroke: "var(--iso-ink)",
                  }
                : b.kind === "ghost"
                  ? {
                      top: "var(--iso-ghost-top)",
                      left: "var(--iso-ghost-left)",
                      right: "var(--iso-ghost-right)",
                      ink: "var(--iso-ghost-ink)",
                      stroke: "var(--iso-ghost-stroke)",
                    }
                  : {
                      top: "var(--iso-th-top)",
                      left: "var(--iso-th-left)",
                      right: "var(--iso-th-right)",
                      ink: "var(--iso-th-ink)",
                      stroke: "var(--iso-ink)",
                    };

          // Subtle floor footprint hint while block is waiting to drop in
          const floorHint = prismFaces(b.u, b.v, b.du, b.dv, 0, 0).top;

          return (
            <g key={b.id}>
              <polygon
                points={floorHint}
                fill="var(--iso-primary)"
                fillOpacity={active ? 0 : 0.08}
                stroke="var(--iso-primary)"
                strokeOpacity={active ? 0 : 0.25}
                strokeWidth="0.7"
                strokeDasharray="2 2"
              />
              <motion.g
                initial={false}
                animate={
                  active
                    ? { y: 0, opacity: 1 }
                    : { y: -16, opacity: 0.2 }
                }
                transition={{
                  type: "spring",
                  stiffness: 250,
                  damping: 22,
                }}
              >
                <g stroke={colors.stroke} strokeWidth="0.9" strokeLinejoin="round">
                  <polygon points={faces.left} fill={colors.left} />
                  <polygon points={faces.right} fill={colors.right} />
                  <polygon points={faces.top} fill={colors.top} />
                </g>

                {/* Crisp perspective-projected label on block top face */}
                <text
                  transform={isoTopText(
                    faces.centerTop[0],
                    faces.centerTop[1] - (b.sub ? 3 : 0),
                    b.dv > 1 ? 90 : 0
                  )}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={colors.ink}
                  fontSize={b.dv > 1 ? "9" : "8"}
                  fontWeight="700"
                  letterSpacing="0.8"
                >
                  {b.label}
                </text>
                {b.sub && (
                  <text
                    transform={isoTopText(
                      faces.centerTop[0] + (b.dv > 1 ? 8 : 0),
                      faces.centerTop[1] + (b.dv > 1 ? 4.5 : 5.5),
                      b.dv > 1 ? 90 : 0
                    )}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={colors.ink}
                    fillOpacity="0.8"
                    fontSize="6.5"
                    fontWeight="600"
                    letterSpacing="0.7"
                  >
                    {b.sub}
                  </text>
                )}
              </motion.g>
            </g>
          );
        })}

        {/* Architectural leader callouts (realistic HC rules + solver facts) */}
        {/* 1. Contiguous 2h Lab Block */}
        <g>
          <polyline
            points={`${labPinAnchor[0].toFixed(1)},${labPinAnchor[1].toFixed(1)} ${(labPinAnchor[0] - 28).toFixed(1)},${(labPinAnchor[1] - 42).toFixed(1)} 72,${(labPinAnchor[1] - 42).toFixed(1)}`}
            fill="none"
            stroke="var(--iso-primary)"
            strokeOpacity="0.65"
            strokeWidth="0.95"
            markerStart="url(#hero-arrow-primary)"
          />
          <circle cx={labPinAnchor[0]} cy={labPinAnchor[1]} r="2.6" fill="var(--iso-primary)" />
          <g transform={`translate(-14, ${(labPinAnchor[1] - 58).toFixed(1)})`}>
            <rect width="132" height="32" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-grid)" strokeWidth="1" />
            <text x="10" y="13.5" fill="var(--iso-badge-ink)" fontSize="8" fontWeight="700" letterSpacing="0.5">
              HC-2 · CONTIGUOUS LAB
            </text>
            <text x="10" y="24.5" fill="var(--iso-muted)" fontSize="7.3" fontWeight="500">
              Locked 2h block · Lab-B
            </text>
          </g>
        </g>

        {/* 2. Zero-clash solved badge (top-right) */}
        <motion.g
          initial={false}
          animate={{ opacity: phase >= 4 || prefersReducedMotion ? 1 : 0.6 }}
          transition={{ duration: 0.35 }}
        >
          <polyline
            points={`${solvedPinAnchor[0].toFixed(1)},${solvedPinAnchor[1].toFixed(1)} ${(solvedPinAnchor[0] + 16).toFixed(1)},64 532,64`}
            fill="none"
            stroke="var(--iso-primary)"
            strokeOpacity="0.65"
            strokeWidth="0.95"
            markerStart="url(#hero-arrow-primary)"
          />
          <circle cx={solvedPinAnchor[0]} cy={solvedPinAnchor[1]} r="2.8" fill="var(--iso-primary)" />
          <g transform="translate(520, 46)">
            <rect width="136" height="36" rx="7" fill="var(--iso-badge-bg)" stroke="var(--iso-primary)" strokeOpacity="0.45" strokeWidth="1.1" />
            <circle cx="15" cy="18" r="5" fill="#10B981" fillOpacity="0.18" />
            <motion.circle
              cx="15"
              cy="18"
              r="2.6"
              fill="#10B981"
              animate={prefersReducedMotion ? undefined : { opacity: [1, 0.4, 1] }}
              transition={{ duration: 2.0, repeat: Infinity, ease: "easeInOut" }}
            />
            <text x="26" y="16" fill="var(--iso-badge-ink)" fontSize="9.2" fontWeight="700">
              HC-6 · 0 Clashes
            </text>
            <text x="26" y="27" fill="var(--iso-muted)" fontSize="7.3" fontWeight="500">
              9 hard rules · 12s solve
            </text>
          </g>
        </motion.g>

        {/* 3. Lunch exclusion channel */}
        <g>
          <polyline
            points={`${lunchPinAnchor[0].toFixed(1)},${lunchPinAnchor[1].toFixed(1)} 72,${(lunchPinAnchor[1] + 24).toFixed(1)} 40,${(lunchPinAnchor[1] + 24).toFixed(1)}`}
            fill="none"
            stroke="var(--iso-ink)"
            strokeOpacity="0.55"
            strokeWidth="0.9"
          />
          <circle cx={lunchPinAnchor[0]} cy={lunchPinAnchor[1]} r="2.4" fill="var(--iso-ink)" />
          <g transform={`translate(-14, ${(lunchPinAnchor[1] + 11).toFixed(1)})`}>
            <rect width="114" height="30" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-grid)" strokeWidth="1" />
            <text x="9" y="13" fill="var(--iso-badge-ink)" fontSize="7.8" fontWeight="700" letterSpacing="0.4">
              HC-3 · LUNCH SLOT
            </text>
            <text x="9" y="23" fill="var(--iso-muted)" fontSize="7.2" fontWeight="500">
              Excluded · 12:00 PM
            </text>
          </g>
        </g>

        {/* 4. Ghost-Room Overflow bay */}
        <motion.g
          initial={false}
          animate={{ opacity: phase >= 3 || prefersReducedMotion ? 1 : 0.5 }}
          transition={{ duration: 0.35 }}
        >
          <polyline
            points={`${ghostPinAnchor[0].toFixed(1)},${ghostPinAnchor[1].toFixed(1)} ${(ghostPinAnchor[0] + 12).toFixed(1)},360 540,360`}
            fill="none"
            stroke="var(--iso-ghost-stroke)"
            strokeOpacity="0.75"
            strokeWidth="0.95"
            markerStart="url(#hero-arrow-ghost)"
          />
          <circle cx={ghostPinAnchor[0]} cy={ghostPinAnchor[1]} r="2.8" fill="var(--iso-ghost-stroke)" />
          <g transform="translate(520, 344)">
            <rect width="136" height="34" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-ghost-stroke)" strokeOpacity="0.55" strokeWidth="1" />
            <text x="10" y="14.5" fill="var(--iso-badge-ink)" fontSize="8" fontWeight="700" letterSpacing="0.4">
              GHOST ROOM · TBD
            </text>
            <text x="10" y="25.5" fill="var(--iso-muted)" fontSize="7.2" fontWeight="500">
              Flagged overflow · w=100
            </text>
          </g>
        </motion.g>
      </svg>
    </div>
  );
}
