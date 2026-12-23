"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const ORIGIN_X = 330;
const ORIGIN_Y = 92;
const STEP_X = 48;
const STEP_Y = 27.7;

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
    left: pts([b01, b11, t11, t01]),
    right: pts([b10, b11, t11, t10]),
    ridge: pts([t01, t00, t10]),
    centerTop: iso(u + du / 2, v + dv / 2, zBase + h),
    t00,
    t10,
    t11,
    t01,
    b10,
    b11,
    b01,
  };
}

interface IsoBlock {
  readonly id: string;
  readonly u: number;
  readonly v: number;
  readonly du: number;
  readonly dv: number;
  readonly h: number;
  readonly order: number; // sequential animation step 0..10
  readonly day: number;
  readonly label: string;
  readonly sub?: string;
  readonly kind: "theory" | "lab" | "tutorial" | "ghost";
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI"] as const;
const HOURS = ["9", "10", "11", "12", "1", "2"] as const;

/**
 * Carefully spaced, conflict-free layout with EMPTY buffer cells around both
 * 2-hour lab prisms so ZERO blocks ever visually overlap or clip a neighbor's text.
 */
const RAW_BLOCKS: readonly IsoBlock[] = [
  { id: "cs301", u: 0.15, v: 0.15, du: 0.7, dv: 0.7, h: 14, order: 0, day: 0, label: "CS301", kind: "theory" },
  { id: "os204", u: 2.15, v: 0.15, du: 0.7, dv: 0.7, h: 14, order: 3, day: 2, label: "OS204", kind: "theory" },
  { id: "net", u: 4.15, v: 0.15, du: 0.7, dv: 0.7, h: 14, order: 7, day: 4, label: "NET", kind: "theory" },

  // Open buffer around ML Lab: (0,1), (0,2), (1,0), (2,1) are completely empty!
  { id: "ml-lab", u: 1.14, v: 1.14, du: 0.72, dv: 1.72, h: 20, order: 2, day: 1, label: "ML LAB", sub: "2H", kind: "lab" },

  { id: "math", u: 3.15, v: 1.15, du: 0.7, dv: 0.7, h: 14, order: 5, day: 3, label: "MATH", kind: "theory" },
  { id: "algo", u: 4.15, v: 2.15, du: 0.7, dv: 0.7, h: 14, order: 8, day: 4, label: "ALGO", kind: "theory" },

  // Afternoon (after recessed v=3..4 Lunch channel)
  { id: "dbms", u: 0.15, v: 4.15, du: 0.7, dv: 0.7, h: 14, order: 1, day: 0, label: "DBMS", kind: "theory" },

  // Open buffer around AI Lab: (1,4), (1,5), (2,3=lunch), (3,4) are completely empty!
  { id: "ai-lab", u: 2.14, v: 4.14, du: 0.72, dv: 1.72, h: 20, order: 4, day: 2, label: "AI LAB", sub: "2H", kind: "lab" },

  { id: "stat", u: 4.15, v: 4.15, du: 0.7, dv: 0.7, h: 14, order: 9, day: 4, label: "STAT", kind: "theory" },
  { id: "tut", u: 1.15, v: 5.15, du: 0.7, dv: 0.7, h: 9, order: 6, day: 1, label: "TUT", kind: "tutorial" },

  // Detached Ghost-Room overflow bay (far right, totally clear)
  { id: "ghost", u: 5.56, v: 3.2, du: 0.84, dv: 0.84, h: 12, order: 10, day: 3, label: "TBD", sub: "GHOST", kind: "ghost" },
];

// Strict back-to-front painter's order by center depth
const BLOCKS: readonly IsoBlock[] = [...RAW_BLOCKS].sort(
  (a, b) => a.u + a.du / 2 + (a.v + a.dv / 2) - (b.u + b.du / 2 + (b.v + b.dv / 2))
);

const TOTAL = BLOCKS.length;

export function HeroIsoScheduler() {
  const prefersReducedMotion = useReducedMotion();
  // 0..TOTAL = blocks placed one by one; TOTAL+1 = solved glow hold
  const [placed, setPlaced] = useState<number>(prefersReducedMotion ? TOTAL : 0);

  useEffect(() => {
    if (prefersReducedMotion) return;

    let timer: ReturnType<typeof setTimeout>;
    let step = 0;

    const tick = () => {
      if (step <= TOTAL) {
        setPlaced(step);
        step += 1;
        timer = setTimeout(tick, step === TOTAL + 1 ? 3200 : 460);
      } else {
        // Lift-reset pause then restart assembly loop
        setPlaced(0);
        step = 1;
        timer = setTimeout(tick, 680);
      }
    };

    timer = setTimeout(tick, 400);
    return () => clearTimeout(timer);
  }, [prefersReducedMotion]);

  const baseSlab = prismFaces(0, 0, 5, 6, 15, -15);
  const lunchChannel = prismFaces(0, 3, 5, 1, 1, -1);
  const ghostPad = prismFaces(5.42, 3.06, 1.12, 1.12, 9, -9);

  // Active floor highlight tracks the day of the block currently dropping in
  const currentBlock =
    placed > 0 && placed <= TOTAL
      ? BLOCKS.find((b) => b.order === placed - 1)
      : undefined;
  const activeLaneDay = currentBlock ? currentBlock.day : -1;
  const activeLane =
    activeLaneDay >= 0
      ? pts([
          iso(activeLaneDay + 0.04, 0.04, 0.2),
          iso(activeLaneDay + 0.96, 0.04, 0.2),
          iso(activeLaneDay + 0.96, 5.96, 0.2),
          iso(activeLaneDay + 0.04, 5.96, 0.2),
        ])
      : "";

  // Ghost fallback arc from empty Thu afternoon cell (3.5, 5.5) -> Ghost bay left edge
  const ghostSrc = iso(3.5, 5.5, 0.5);
  const ghostDst = iso(5.42, 3.62, 9);
  const ghostMid: [number, number] = [
    (ghostSrc[0] + ghostDst[0]) / 2,
    (ghostSrc[1] + ghostDst[1]) / 2 - 22,
  ];
  const ghostPath = `M ${ghostSrc[0].toFixed(1)} ${ghostSrc[1].toFixed(1)} Q ${ghostMid[0].toFixed(1)} ${ghostMid[1].toFixed(1)} ${ghostDst[0].toFixed(1)} ${ghostDst[1].toFixed(1)}`;

  // Solve axis arrow line (front-left)
  const axisStart = iso(0.2, 6.72, -6);
  const axisEnd = iso(4.8, 6.72, -6);
  const axisPath = `M ${axisStart[0].toFixed(1)} ${axisStart[1].toFixed(1)} L ${axisEnd[0].toFixed(1)} ${axisEnd[1].toFixed(1)}`;

  // OUTER EDGE anchor points (strictly on outer corners, NEVER over text!)
  const mlLabCorner = iso(1.14, 1.14, 20); // top-back corner of ML LAB
  const netCorner = iso(4.5, 0.15, 14); // top-back edge of NET
  const lunchRim = iso(0, 3.5, 0); // outer left edge of Lunch channel
  const ghostCorner = iso(6.4, 3.62, 6); // outer right corner of Ghost bay

  const isSolved = placed >= TOTAL || Boolean(prefersReducedMotion);

  // True isometric top-plane text projection
  const isoTopText = (cx: number, cy: number, rotate = 0) => {
    const base = `matrix(0.866 0.5 -0.866 0.5 ${cx.toFixed(1)} ${cy.toFixed(1)})`;
    return rotate ? `${base} rotate(${rotate})` : base;
  };

  return (
    <div
      className="relative mx-auto w-full max-w-[700px] select-none
        [--iso-ink:#0D2144] [--iso-slab-top:#F4F7FC] [--iso-slab-left:#DCE6F5] [--iso-slab-right:#BDD0EB] [--iso-grid:#C6D4EA]
        [--iso-lab-top:#1B458C] [--iso-lab-left:#14356B] [--iso-lab-right:#0D244C] [--iso-lab-ink:#F8FAFC]
        [--iso-th-top:#FFFFFF] [--iso-th-left:#DCE7F6] [--iso-th-right:#A9C0E2] [--iso-th-ink:#0F2347]
        [--iso-tut-top:#DCE7F6] [--iso-tut-left:#B4CAE8] [--iso-tut-right:#8CAAD4] [--iso-tut-ink:#14356B]
        [--iso-lunch:#E6EEF8] [--iso-lunch-ink:#52647F] [--iso-ridge:rgba(255,255,255,0.65)]
        [--iso-ghost-top:#FEF3C7] [--iso-ghost-left:#FCD34D] [--iso-ghost-right:#D97706] [--iso-ghost-ink:#92400E] [--iso-ghost-stroke:#B45309]
        [--iso-badge-bg:#FFFFFF] [--iso-badge-ink:#0F1E36] [--iso-muted:#52647F] [--iso-primary:#1B458C] [--iso-shadow:rgba(15,30,54,0.12)]
        dark:[--iso-ink:#7C9FD6] dark:[--iso-slab-top:#172238] dark:[--iso-slab-left:#111A2C] dark:[--iso-slab-right:#0B1220] dark:[--iso-grid:#263653]
        dark:[--iso-lab-top:#5A8CE0] dark:[--iso-lab-left:#3967B8] dark:[--iso-lab-right:#224480] dark:[--iso-lab-ink:#081226]
        dark:[--iso-th-top:#223352] dark:[--iso-th-left:#192740] dark:[--iso-th-right:#111C30] dark:[--iso-th-ink:#EDF2FA]
        dark:[--iso-tut-top:#2C4066] dark:[--iso-tut-left:#1E2E4D] dark:[--iso-tut-right:#142038] dark:[--iso-tut-ink:#C7DAFA]
        dark:[--iso-lunch:#121B2E] dark:[--iso-lunch-ink:#8EA3C1] dark:[--iso-ridge:rgba(255,255,255,0.25)]
        dark:[--iso-ghost-top:#451A03] dark:[--iso-ghost-left:#78350F] dark:[--iso-ghost-right:#B45309] dark:[--iso-ghost-ink:#FCD34D] dark:[--iso-ghost-stroke:#F59E0B]
        dark:[--iso-badge-bg:#121A2A] dark:[--iso-badge-ink:#EDF2FA] dark:[--iso-muted:#8EA3C1] dark:[--iso-primary:#5A8CE0] dark:[--iso-shadow:rgba(0,0,0,0.48)]"
    >
      <svg
        viewBox="-64 8 784 480"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Animated isometric academic scheduling matrix assembling Theory, 2-hour Lab blocks, Tutorials, excluded Lunch channel, and Ghost-Room overflow with zero clashes"
      >
        <defs>
          <pattern
            id="hero-lunch-hatch"
            width="8"
            height="8"
            patternTransform="rotate(30)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--iso-grid)" strokeWidth="1.4" />
          </pattern>
          <filter id="hero-iso-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
          <marker
            id="hero-arrow-primary"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5.2"
            markerHeight="5.2"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--iso-primary)" />
          </marker>
          <marker
            id="hero-arrow-ghost"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5.2"
            markerHeight="5.2"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--iso-ghost-stroke)" />
          </marker>
        </defs>

        {/* Ground contact shadow */}
        <polygon
          points={pts([
            iso(0.12, 0.12, -23),
            iso(5.12, 0.12, -23),
            iso(5.12, 6.12, -23),
            iso(0.12, 6.12, -23),
          ])}
          fill="var(--iso-shadow)"
          filter="url(#hero-iso-blur)"
        />
        <polygon
          points={pts([
            iso(5.52, 3.16, -17),
            iso(6.64, 3.16, -17),
            iso(6.64, 4.28, -17),
            iso(5.52, 4.28, -17),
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

        {/* Machined tick notches along front-left skirt */}
        <g stroke="var(--iso-ink)" strokeOpacity="0.28" strokeWidth="0.8">
          {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5].map((u) => {
            const [x1, y1] = iso(u, 6, -3);
            const [x2, y2] = iso(u, 6, Number.isInteger(u) ? -11 : -7);
            return <line key={`tick-${u}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>

        {/* Animated active-day floor lane highlight (strictly beneath blocks) */}
        {!prefersReducedMotion && activeLane && (
          <motion.polygon
            key={`lane-${activeLaneDay}`}
            points={activeLane}
            fill="var(--iso-primary)"
            fillOpacity="0.12"
            stroke="var(--iso-primary)"
            strokeOpacity="0.5"
            strokeWidth="1.1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
          />
        )}

        {/* Recessed Lunch channel across v=3..4 */}
        <g>
          <polygon points={lunchChannel.top} fill="var(--iso-lunch)" />
          <polygon points={lunchChannel.top} fill="url(#hero-lunch-hatch)" opacity="0.6" />
          <polygon
            points={lunchChannel.top}
            fill="none"
            stroke="var(--iso-grid)"
            strokeWidth="0.9"
            strokeDasharray="3 2"
          />
          <text
            transform={isoTopText(...iso(2.5, 3.52, 0.5))}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--iso-lunch-ink)"
            fontSize="7.4"
            fontWeight="700"
            letterSpacing="2"
          >
            LUNCH · EXCLUDED
          </text>
        </g>

        {/* Fine isometric grid lines */}
        <g stroke="var(--iso-grid)" strokeWidth="0.75">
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

        {/* Axis labels along slab edges */}
        <g fill="var(--iso-muted)" fontSize="8" fontWeight="700" letterSpacing="1.1">
          {DAYS.map((day, idx) => {
            const [lx, ly] = iso(idx + 0.5, 6.32, 0);
            return (
              <text key={day} transform={isoTopText(lx, ly)} textAnchor="middle" dominantBaseline="middle">
                {day}
              </text>
            );
          })}
          {HOURS.map((hr, idx) => {
            const [hx, hy] = iso(-0.34, idx + 0.5, 0);
            return (
              <text key={hr} transform={isoTopText(hx, hy)} textAnchor="middle" dominantBaseline="middle">
                {hr}
              </text>
            );
          })}
        </g>

        {/* Directional solve axis arrow with traveling cobalt pulse */}
        <g>
          <path
            d={axisPath}
            fill="none"
            stroke="var(--iso-primary)"
            strokeWidth="1.1"
            strokeOpacity="0.65"
            markerEnd="url(#hero-arrow-primary)"
          />
          {!prefersReducedMotion && (
            <circle r="2.6" fill="var(--iso-primary)">
              <animateMotion dur="3.4s" repeatCount="indefinite" path={axisPath} />
            </circle>
          )}
          <text
            transform={isoTopText(...iso(2.5, 7.08, -6))}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--iso-primary)"
            fontSize="7"
            fontWeight="700"
            letterSpacing="1.6"
          >
            CP-SAT SOLVE · MON → FRI
          </text>
        </g>

        {/* Detached Ghost-Room overflow pad */}
        <g stroke="var(--iso-ghost-stroke)" strokeWidth="0.9" strokeLinejoin="round">
          <polygon points={ghostPad.left} fill="var(--iso-slab-left)" />
          <polygon points={ghostPad.right} fill="var(--iso-slab-right)" />
          <polygon points={ghostPad.top} fill="var(--iso-ghost-top)" strokeDasharray="3.5 2.5" />
        </g>

        {/* Highlighted empty Thu afternoon source cell feeding Ghost bay */}
        <polygon
          points={pts([
            iso(3.16, 5.16, 0.3),
            iso(3.84, 5.16, 0.3),
            iso(3.84, 5.84, 0.3),
            iso(3.16, 5.84, 0.3),
          ])}
          fill="var(--iso-ghost-top)"
          fillOpacity="0.6"
          stroke="var(--iso-ghost-stroke)"
          strokeWidth="0.9"
          strokeDasharray="2.5 2"
        />

        {/* Extruded schedule blocks (clear buffers, strict center-depth order, dramatic looped drop) */}
        {BLOCKS.map((b) => {
          const faces = prismFaces(b.u, b.v, b.du, b.dv, b.h, 0);
          const active = prefersReducedMotion || placed > b.order;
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

          const floorHint = prismFaces(b.u, b.v, b.du, b.dv, 0, 0).top;

          return (
            <g key={b.id}>
              {/* Dashed footprint slot hint visible while block waits to drop */}
              <polygon
                points={floorHint}
                fill="var(--iso-primary)"
                fillOpacity={active ? 0 : 0.1}
                stroke="var(--iso-primary)"
                strokeOpacity={active ? 0 : 0.35}
                strokeWidth="0.8"
                strokeDasharray="2.5 2"
              />
              <motion.g
                initial={false}
                animate={active ? { y: 0, opacity: 1 } : { y: -32, opacity: 0 }}
                transition={{
                  y: { type: "spring", stiffness: 250, damping: 20 },
                  opacity: { duration: 0.25 },
                }}
              >
                <g stroke={colors.stroke} strokeWidth="0.85" strokeLinejoin="round">
                  <polygon points={faces.left} fill={colors.left} />
                  <polygon points={faces.right} fill={colors.right} />
                  <polygon points={faces.top} fill={colors.top} />
                </g>

                {/* Crisp specular top-ridge highlight */}
                <polyline
                  points={faces.ridge}
                  fill="none"
                  stroke="var(--iso-ridge)"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Top-face isometric lettering centered inside face */}
                <text
                  transform={isoTopText(
                    faces.centerTop[0],
                    faces.centerTop[1] - (b.sub && b.dv <= 1 ? 2.5 : 0),
                    b.dv > 1 ? 90 : 0
                  )}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={colors.ink}
                  fontSize={b.dv > 1 ? "7.8" : "6.8"}
                  fontWeight="700"
                  letterSpacing="0.55"
                >
                  {b.label}
                </text>
                {b.sub && b.dv <= 1 && (
                  <text
                    transform={isoTopText(faces.centerTop[0], faces.centerTop[1] + 5)}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={colors.ink}
                    fillOpacity="0.85"
                    fontSize="5.6"
                    fontWeight="600"
                    letterSpacing="0.5"
                  >
                    {b.sub}
                  </text>
                )}
              </motion.g>
            </g>
          );
        })}

        {/* Ghost-Room fallback arc + continuous traveling amber pulse */}
        <motion.path
          d={ghostPath}
          fill="none"
          stroke="var(--iso-ghost-stroke)"
          strokeWidth="1.25"
          strokeDasharray="4 3"
          markerEnd="url(#hero-arrow-ghost)"
          initial={false}
          animate={{ opacity: placed >= TOTAL || prefersReducedMotion ? 0.95 : 0.45 }}
          transition={{ duration: 0.35 }}
        />
        {!prefersReducedMotion && (
          <circle r="3" fill="var(--iso-ghost-stroke)">
            <animateMotion dur="2.1s" repeatCount="indefinite" path={ghostPath} />
          </circle>
        )}

        {/* Live assembly progress chip in clean bottom-left whitespace */}
        <g transform="translate(-52, 412)">
          <rect
            width="162"
            height="32"
            rx="6"
            fill="var(--iso-badge-bg)"
            stroke={isSolved ? "var(--iso-primary)" : "var(--iso-grid)"}
            strokeOpacity={isSolved ? 0.5 : 1}
            strokeWidth="1"
          />
          <circle
            cx="13"
            cy="16"
            r="3"
            fill={isSolved ? "#10B981" : "var(--iso-primary)"}
          />
          <text
            x="23"
            y="14"
            fill="var(--iso-badge-ink)"
            fontSize="7.8"
            fontWeight="700"
            letterSpacing="0.5"
          >
            {isSolved ? "OPTIMAL · 0 CLASHES" : "ASSEMBLING SCHEDULE"}
          </text>
          <text
            x="23"
            y="24"
            fill="var(--iso-muted)"
            fontSize="7.2"
            fontWeight="500"
          >
            {`${Math.min(placed, TOTAL)} / ${TOTAL} blocks placed`}
          </text>
        </g>

        {/* Outer whitespace callout tags — anchored strictly to OUTER CORNERS (never over text!) */}
        {/* 1. ML Lab (top-back corner -> left whitespace) */}
        <g>
          <polyline
            points={`${mlLabCorner[0].toFixed(1)},${mlLabCorner[1].toFixed(1)} 230,90 88,90`}
            fill="none"
            stroke="var(--iso-primary)"
            strokeOpacity="0.65"
            strokeWidth="0.95"
          />
          <circle cx={mlLabCorner[0]} cy={mlLabCorner[1]} r="2.6" fill="var(--iso-primary)" />
          <g transform="translate(-52, 74)">
            <rect width="142" height="32" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-grid)" strokeWidth="1" />
            <text x="10" y="13.5" fill="var(--iso-badge-ink)" fontSize="8" fontWeight="700" letterSpacing="0.45">
              HC-2 · CONTIGUOUS LAB
            </text>
            <text x="10" y="24.5" fill="var(--iso-muted)" fontSize="7.2" fontWeight="500">
              Locked 2h block · Lab-B
            </text>
          </g>
        </g>

        {/* 2. Solved badge (NET top-back edge -> top-right whitespace) */}
        <motion.g
          initial={false}
          animate={{ opacity: isSolved ? 1 : 0.72 }}
          transition={{ duration: 0.35 }}
        >
          <polyline
            points={`${netCorner[0].toFixed(1)},${netCorner[1].toFixed(1)} 520,56 544,56`}
            fill="none"
            stroke="var(--iso-primary)"
            strokeOpacity="0.65"
            strokeWidth="0.95"
          />
          <circle cx={netCorner[0]} cy={netCorner[1]} r="2.6" fill="var(--iso-primary)" />
          <g transform="translate(544, 38)">
            <rect width="140" height="36" rx="7" fill="var(--iso-badge-bg)" stroke="var(--iso-primary)" strokeOpacity="0.45" strokeWidth="1.1" />
            <circle cx="15" cy="18" r="5" fill="#10B981" fillOpacity="0.18" />
            <motion.circle
              cx="15"
              cy="18"
              r="2.6"
              fill="#10B981"
              animate={prefersReducedMotion ? undefined : { opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
            />
            <text x="26" y="16" fill="var(--iso-badge-ink)" fontSize="9.2" fontWeight="700">
              HC-6 · 0 Clashes
            </text>
            <text x="26" y="27" fill="var(--iso-muted)" fontSize="7.2" fontWeight="500">
              9 hard rules · 12s solve
            </text>
          </g>
        </motion.g>

        {/* 3. Lunch slot (outer left rim -> mid-left whitespace) */}
        <g>
          <polyline
            points={`${lunchRim[0].toFixed(1)},${lunchRim[1].toFixed(1)} 104,${(lunchRim[1] + 22).toFixed(1)} 68,${(lunchRim[1] + 22).toFixed(1)}`}
            fill="none"
            stroke="var(--iso-ink)"
            strokeOpacity="0.5"
            strokeWidth="0.9"
          />
          <circle cx={lunchRim[0]} cy={lunchRim[1]} r="2.4" fill="var(--iso-ink)" />
          <g transform={`translate(-52, ${(lunchRim[1] + 7).toFixed(1)})`}>
            <rect width="120" height="30" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-grid)" strokeWidth="1" />
            <text x="10" y="13" fill="var(--iso-badge-ink)" fontSize="7.8" fontWeight="700" letterSpacing="0.4">
              HC-3 · LUNCH SLOT
            </text>
            <text x="10" y="23" fill="var(--iso-muted)" fontSize="7.2" fontWeight="500">
              Excluded · 12:00 PM
            </text>
          </g>
        </g>

        {/* 4. Ghost room (outer right rim -> bottom-right whitespace) */}
        <motion.g
          initial={false}
          animate={{ opacity: isSolved ? 1 : 0.72 }}
          transition={{ duration: 0.35 }}
        >
          <polyline
            points={`${ghostCorner[0].toFixed(1)},${ghostCorner[1].toFixed(1)} 522,388 544,388`}
            fill="none"
            stroke="var(--iso-ghost-stroke)"
            strokeOpacity="0.72"
            strokeWidth="0.95"
          />
          <circle cx={ghostCorner[0]} cy={ghostCorner[1]} r="2.6" fill="var(--iso-ghost-stroke)" />
          <g transform="translate(544, 371)">
            <rect width="140" height="34" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-ghost-stroke)" strokeOpacity="0.55" strokeWidth="1" />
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
