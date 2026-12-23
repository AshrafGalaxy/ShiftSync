"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";

const ORIGIN_X = 314;
const ORIGIN_Y = 92;
const STEP_X = 43;
const STEP_Y = 24.8;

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
  };
}

interface IsoBlock {
  readonly id: string;
  readonly u: number;
  readonly v: number;
  readonly altU?: number; // Alternate Variant B position for live sliding optimization
  readonly altV?: number;
  readonly du: number;
  readonly dv: number;
  readonly h: number;
  readonly order: number;
  readonly day: number;
  readonly label: string;
  readonly sub?: string;
  readonly kind: "theory" | "lab" | "tutorial" | "ghost";
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const HOURS = ["9", "10", "11", "12", "1", "2"] as const;

/**
 * Rich, conflict-free 6-day academic schedule (MON-SAT) with 17 extruded blocks.
 * Zero collisions in BOTH Variant A and Variant B; v=3 is always excluded Lunch.
 */
const RAW_BLOCKS: readonly IsoBlock[] = [
  // MON (u=0)
  { id: "cs301", u: 0.14, v: 0.14, altU: 5.14, altV: 0.14, du: 0.72, dv: 0.72, h: 13, order: 0, day: 0, label: "CS301", kind: "theory" },
  { id: "tut-m", u: 0.14, v: 2.14, du: 0.72, dv: 0.72, h: 8, order: 1, day: 0, label: "TUT", kind: "tutorial" },
  { id: "dbms", u: 0.14, v: 4.14, altU: 5.14, altV: 4.14, du: 0.72, dv: 0.72, h: 13, order: 2, day: 0, label: "DBMS", kind: "theory" },

  // TUE (u=1) — 2h ML Lab
  { id: "ml-lab", u: 1.14, v: 1.14, du: 0.72, dv: 1.72, h: 19, order: 3, day: 1, label: "ML LAB", sub: "2H", kind: "lab" },
  { id: "tut-tu", u: 1.14, v: 5.14, du: 0.72, dv: 0.72, h: 8, order: 4, day: 1, label: "TUT", kind: "tutorial" },

  // WED (u=2) — 2h AI Lab
  { id: "os204", u: 2.14, v: 0.14, du: 0.72, dv: 0.72, h: 13, order: 5, day: 2, label: "OS204", kind: "theory" },
  { id: "ai-lab", u: 2.14, v: 4.14, du: 0.72, dv: 1.72, h: 19, order: 6, day: 2, label: "AI LAB", sub: "2H", kind: "lab" },

  // THU (u=3) — cell (3,5) stays empty as Ghost-Room overflow source
  { id: "math", u: 3.14, v: 1.14, altU: 0.14, altV: 1.14, du: 0.72, dv: 0.72, h: 13, order: 7, day: 3, label: "MATH", kind: "theory" },
  { id: "stat", u: 3.14, v: 4.14, altU: 4.14, altV: 4.14, du: 0.72, dv: 0.72, h: 13, order: 8, day: 3, label: "STAT", kind: "theory" },

  // FRI (u=4) — 2h OS Lab
  { id: "algo", u: 4.14, v: 0.14, altU: 2.14, altV: 2.14, du: 0.72, dv: 0.72, h: 13, order: 9, day: 4, label: "ALGO", kind: "theory" },
  { id: "os-lab", u: 4.14, v: 1.14, du: 0.72, dv: 1.72, h: 19, order: 10, day: 4, label: "OS LAB", sub: "2H", kind: "lab" },
  { id: "net", u: 4.14, v: 4.14, altU: 3.14, altV: 4.14, du: 0.72, dv: 0.72, h: 13, order: 11, day: 4, label: "NET", kind: "theory" },
  { id: "tut-f", u: 4.14, v: 5.14, du: 0.72, dv: 0.72, h: 8, order: 12, day: 4, label: "TUT", kind: "tutorial" },

  // SAT (u=5)
  { id: "cloud", u: 5.14, v: 0.14, altU: 0.14, altV: 0.14, du: 0.72, dv: 0.72, h: 13, order: 13, day: 5, label: "CLOUD", kind: "theory" },
  { id: "sec", u: 5.14, v: 2.14, du: 0.72, dv: 0.72, h: 13, order: 14, day: 5, label: "SEC", kind: "theory" },
  { id: "graph", u: 5.14, v: 4.14, altU: 0.14, altV: 4.14, du: 0.72, dv: 0.72, h: 13, order: 15, day: 5, label: "GRAPH", kind: "theory" },
  { id: "hci", u: 5.14, v: 5.14, du: 0.72, dv: 0.72, h: 8, order: 16, day: 5, label: "TUT", kind: "tutorial" },

  // Detached Ghost-Room overflow bay (far right of SAT)
  { id: "ghost", u: 6.46, v: 3.22, du: 0.84, dv: 0.84, h: 12, order: 17, day: 3, label: "TBD", sub: "GHOST", kind: "ghost" },
];

const TOTAL = RAW_BLOCKS.length;

function sortedBlocks(variant: "A" | "B"): readonly IsoBlock[] {
  return [...RAW_BLOCKS].sort((a, b) => {
    const au = variant === "B" && a.altU !== undefined ? a.altU : a.u;
    const av = variant === "B" && a.altV !== undefined ? a.altV : a.v;
    const bu = variant === "B" && b.altU !== undefined ? b.altU : b.u;
    const bv = variant === "B" && b.altV !== undefined ? b.altV : b.v;
    return au + a.du / 2 + (av + a.dv / 2) - (bu + b.du / 2 + (bv + b.dv / 2));
  });
}

const BLOCKS_A = sortedBlocks("A");
const BLOCKS_B = sortedBlocks("B");

export function HeroIsoScheduler() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [placed, setPlaced] = useState<number>(0);
  const [variant, setVariant] = useState<"A" | "B">("A");
  const [mode, setMode] = useState<"assemble" | "solved-a" | "shifting" | "solved-b">("assemble");

  useEffect(() => {
    if (prefersReducedMotion) return;

    let timer: ReturnType<typeof setTimeout>;
    let step = 0;

    const runVariantCycle = () => {
      // Shift cleanly to Variant B
      setMode("shifting");
      setVariant("B");
      timer = setTimeout(() => {
        setMode("solved-b");
        timer = setTimeout(() => {
          // Shift smoothly back to Variant A
          setMode("shifting");
          setVariant("A");
          timer = setTimeout(() => {
            setMode("solved-a");
            timer = setTimeout(runVariantCycle, 2600);
          }, 950);
        }, 2400);
      }, 950);
    };

    const runAssemble = () => {
      if (step <= TOTAL) {
        setPlaced(step);
        step += 1;
        timer = setTimeout(runAssemble, step === TOTAL + 1 ? 1500 : 185);
      } else {
        setMode("solved-a");
        timer = setTimeout(runVariantCycle, 1900);
      }
    };

    timer = setTimeout(runAssemble, 300);
    return () => clearTimeout(timer);
  }, [prefersReducedMotion]);

  const effPlaced = prefersReducedMotion ? TOTAL : placed;
  const effVariant = prefersReducedMotion ? "A" : variant;
  const effMode = prefersReducedMotion ? "solved-a" : mode;
  const activeBlocks = effVariant === "B" ? BLOCKS_B : BLOCKS_A;

  const baseSlab = prismFaces(0, 0, 6, 6, 15, -15);
  const lunchChannel = prismFaces(0, 3, 6, 1, 1, -1);
  const ghostPad = prismFaces(6.32, 3.08, 1.12, 1.12, 9, -9);

  // Subtle floor lane highlight tracking assembly day (underneath blocks)
  const currentBlock =
    effMode === "assemble" && effPlaced > 0 && effPlaced <= TOTAL
      ? RAW_BLOCKS.find((b) => b.order === effPlaced - 1)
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

  // Ghost fallback arc from empty Thu cell (3.5, 5.5) -> Ghost bay edge (6.32, 3.64)
  const ghostSrc = iso(3.5, 5.5, 0.5);
  const ghostDst = iso(6.32, 3.64, 9);
  const ghostMid: [number, number] = [
    (ghostSrc[0] + ghostDst[0]) / 2,
    (ghostSrc[1] + ghostDst[1]) / 2 - 22,
  ];
  const ghostPath = `M ${ghostSrc[0].toFixed(1)} ${ghostSrc[1].toFixed(1)} Q ${ghostMid[0].toFixed(1)} ${ghostMid[1].toFixed(1)} ${ghostDst[0].toFixed(1)} ${ghostDst[1].toFixed(1)}`;

  // Solve axis arrow line (front-left, well below skirt & day labels)
  const axisStart = iso(0.2, 6.95, -14);
  const axisEnd = iso(5.8, 6.95, -14);
  const axisPath = `M ${axisStart[0].toFixed(1)} ${axisStart[1].toFixed(1)} L ${axisEnd[0].toFixed(1)} ${axisEnd[1].toFixed(1)}`;

  // Outer-edge anchor points for sleek slanted architectural callouts (never over text!)
  const mlLabCorner = iso(1.14, 1.14, 19);
  const satBackCorner = iso(5.5, 0.14, 13);
  const lunchRim = iso(0, 3.5, 0);
  const ghostCorner = iso(7.3, 3.64, 6);

  const isSolved = effMode === "solved-a" || effMode === "solved-b" || prefersReducedMotion;
  const statusHeadline =
    effMode === "assemble"
      ? "ASSEMBLING SCHEDULE"
      : effMode === "shifting"
        ? "OPTIMIZING VARIANT…"
        : effVariant === "A"
          ? "VARIANT A · 0 CLASHES"
          : "VARIANT B · 0 CLASHES";
  const statusSub =
    effMode === "assemble"
      ? `${Math.min(effPlaced, TOTAL)} / ${TOTAL} blocks placed`
      : effMode === "shifting"
        ? "Sliding slots conflict-free"
        : "6 days · live re-solve loop";

  const isoTopText = (cx: number, cy: number, rotate = 0) => {
    const base = `matrix(0.866 0.5 -0.866 0.5 ${cx.toFixed(1)} ${cy.toFixed(1)})`;
    return rotate ? `${base} rotate(${rotate})` : base;
  };

  return (
    <div
      className="relative mx-auto w-full max-w-[740px] select-none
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
        viewBox="-76 8 836 492"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Animated 6-day isometric academic scheduling matrix assembling and live-shifting Theory, 2-hour Lab blocks, Tutorials, excluded Lunch channel, and Ghost-Room overflow from Monday to Saturday"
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
            iso(6.12, 0.12, -23),
            iso(6.12, 6.12, -23),
            iso(0.12, 6.12, -23),
          ])}
          fill="var(--iso-shadow)"
          filter="url(#hero-iso-blur)"
        />
        <polygon
          points={pts([
            iso(6.42, 3.18, -17),
            iso(7.54, 3.18, -17),
            iso(7.54, 4.3, -17),
            iso(6.42, 4.3, -17),
          ])}
          fill="var(--iso-shadow)"
          filter="url(#hero-iso-blur)"
        />

        {/* Main chamfered 6x6 scheduling slab (MON-SAT) */}
        <g stroke="var(--iso-ink)" strokeWidth="0.9" strokeLinejoin="round">
          <polygon points={baseSlab.left} fill="var(--iso-slab-left)" />
          <polygon points={baseSlab.right} fill="var(--iso-slab-right)" />
          <polygon points={baseSlab.top} fill="var(--iso-slab-top)" />
        </g>

        {/* Machined tick notches along front-left skirt */}
        <g stroke="var(--iso-ink)" strokeOpacity="0.28" strokeWidth="0.8">
          {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5].map((u) => {
            const [x1, y1] = iso(u, 6, -3);
            const [x2, y2] = iso(u, 6, Number.isInteger(u) ? -11 : -7);
            return <line key={`tick-${u}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>

        {/* Active-day floor lane highlight (underneath blocks) */}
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
            transition={{ duration: 0.22 }}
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
            transform={isoTopText(...iso(3, 3.52, 0.5))}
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
          {[1, 2, 3, 4, 5].map((u) => {
            const [x1, y1] = iso(u, 0, 0);
            const [x2, y2] = iso(u, 6, 0);
            return <line key={`gu-${u}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
          {[1, 2, 3, 4, 5].map((v) => {
            const [x1, y1] = iso(0, v, 0);
            const [x2, y2] = iso(6, v, 0);
            return <line key={`gv-${v}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>

        {/* Axis labels placed cleanly BELOW slab skirt (z=-14) so ZERO clipping occurs */}
        <g fill="var(--iso-muted)" fontSize="7.6" fontWeight="700" letterSpacing="0.9">
          {DAYS.map((day, idx) => {
            const [lx, ly] = iso(idx + 0.5, 6.45, -14);
            return (
              <text key={day} transform={isoTopText(lx, ly)} textAnchor="middle" dominantBaseline="middle">
                {day}
              </text>
            );
          })}
          {HOURS.map((hr, idx) => {
            const [hx, hy] = iso(-0.42, idx + 0.5, 0);
            return (
              <text key={hr} transform={isoTopText(hx, hy)} textAnchor="middle" dominantBaseline="middle">
                {hr}
              </text>
            );
          })}
        </g>

        {/* Directional MON -> SAT solve axis arrow with traveling cobalt pulse */}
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
            <circle r="2.5" fill="var(--iso-primary)">
              <animateMotion dur="3.4s" repeatCount="indefinite" path={axisPath} />
            </circle>
          )}
          <text
            transform={isoTopText(...iso(3, 7.36, -14))}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--iso-primary)"
            fontSize="6.9"
            fontWeight="700"
            letterSpacing="1.6"
          >
            CP-SAT SOLVE · MON → SAT
          </text>
        </g>

        {/* Detached Ghost-Room overflow pad */}
        <g stroke="var(--iso-ghost-stroke)" strokeWidth="0.9" strokeLinejoin="round">
          <polygon points={ghostPad.left} fill="var(--iso-slab-left)" />
          <polygon points={ghostPad.right} fill="var(--iso-slab-right)" />
          <polygon points={ghostPad.top} fill="var(--iso-ghost-top)" strokeDasharray="3.5 2.5" />
        </g>

        {/* Empty Thu afternoon source slot feeding Ghost-Room bay */}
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

        {/* 17 extruded schedule blocks — assemble sequentially AND slide between Variants A & B */}
        {activeBlocks.map((b) => {
          const faces = prismFaces(b.u, b.v, b.du, b.dv, b.h, 0);
          const active = prefersReducedMotion || effPlaced > b.order;
          const useAlt = effVariant === "B" && b.altU !== undefined && b.altV !== undefined;
          const shiftX = useAlt
            ? ((b.altU! - b.altV!) - (b.u - b.v)) * STEP_X
            : 0;
          const shiftY = useAlt
            ? ((b.altU! + b.altV!) - (b.u + b.v)) * STEP_Y
            : 0;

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
              {effMode === "assemble" && (
                <polygon
                  points={floorHint}
                  fill="var(--iso-primary)"
                  fillOpacity={active ? 0 : 0.1}
                  stroke="var(--iso-primary)"
                  strokeOpacity={active ? 0 : 0.35}
                  strokeWidth="0.7"
                  strokeDasharray="2.5 2"
                />
              )}
              <motion.g
                initial={false}
                animate={
                  active
                    ? { x: shiftX, y: shiftY, opacity: 1 }
                    : { x: shiftX, y: shiftY - 28, opacity: 0 }
                }
                transition={{
                  x: { type: "spring", stiffness: 150, damping: 20 },
                  y: { type: "spring", stiffness: 150, damping: 20 },
                  opacity: { duration: 0.22 },
                }}
              >
                <g stroke={colors.stroke} strokeWidth="0.85" strokeLinejoin="round">
                  <polygon points={faces.left} fill={colors.left} />
                  <polygon points={faces.right} fill={colors.right} />
                  <polygon points={faces.top} fill={colors.top} />
                </g>

                <polyline
                  points={faces.ridge}
                  fill="none"
                  stroke="var(--iso-ridge)"
                  strokeWidth="0.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                <text
                  transform={isoTopText(
                    faces.centerTop[0],
                    faces.centerTop[1] - (b.sub && b.dv <= 1 ? 2.2 : 0),
                    b.dv > 1 ? 90 : 0
                  )}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill={colors.ink}
                  fontSize={b.dv > 1 ? "7.4" : "6.2"}
                  fontWeight="700"
                  letterSpacing="0.45"
                >
                  {b.label}
                </text>
                {b.sub && b.dv <= 1 && (
                  <text
                    transform={isoTopText(faces.centerTop[0], faces.centerTop[1] + 4.8)}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={colors.ink}
                    fillOpacity="0.85"
                    fontSize="5.2"
                    fontWeight="600"
                    letterSpacing="0.45"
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
          strokeWidth="1.2"
          strokeDasharray="4 3"
          markerEnd="url(#hero-arrow-ghost)"
          initial={false}
          animate={{ opacity: isSolved ? 0.92 : 0.45 }}
          transition={{ duration: 0.35 }}
        />
        {!prefersReducedMotion && (
          <circle r="2.8" fill="var(--iso-ghost-stroke)">
            <animateMotion dur="2.1s" repeatCount="indefinite" path={ghostPath} />
          </circle>
        )}

        {/* Live assembly & variant-shift status chip in bottom-left whitespace */}
        <g transform="translate(-62, 412)">
          <rect
            width="168"
            height="34"
            rx="6"
            fill="var(--iso-badge-bg)"
            stroke={isSolved ? "var(--iso-primary)" : "var(--iso-grid)"}
            strokeOpacity={isSolved ? 0.5 : 1}
            strokeWidth="1"
          />
          <circle
            cx="13"
            cy="17"
            r="3"
            fill={isSolved ? "#10B981" : "var(--iso-primary)"}
          />
          <text
            x="23"
            y="14.5"
            fill="var(--iso-badge-ink)"
            fontSize="7.6"
            fontWeight="700"
            letterSpacing="0.45"
          >
            {statusHeadline}
          </text>
          <text x="23" y="25" fill="var(--iso-muted)" fontSize="7" fontWeight="500">
            {statusSub}
          </text>
        </g>

        {/* Sleek SLANTED diagonal leader callouts (matching outer-edge precision style) */}
        {/* 1. Contiguous 2h Lab (slant up-left into whitespace) */}
        <g>
          <polyline
            points={`${mlLabCorner[0].toFixed(1)},${mlLabCorner[1].toFixed(1)} ${(mlLabCorner[0] - 48).toFixed(1)},90 82,90`}
            fill="none"
            stroke="var(--iso-primary)"
            strokeOpacity="0.6"
            strokeWidth="0.9"
          />
          <circle cx={mlLabCorner[0]} cy={mlLabCorner[1]} r="2.6" fill="var(--iso-primary)" />
          <g transform="translate(-62, 74)">
            <rect width="144" height="32" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-grid)" strokeWidth="1" />
            <text x="10" y="13.5" fill="var(--iso-badge-ink)" fontSize="7.8" fontWeight="700" letterSpacing="0.4">
              HC-2 · CONTIGUOUS LAB
            </text>
            <text x="10" y="24.5" fill="var(--iso-muted)" fontSize="7.1" fontWeight="500">
              Locked 2h block · Lab-B
            </text>
          </g>
        </g>

        {/* 2. HC-6 · 0 Clashes (sleek diagonal slant up-right -> short flat shelf) */}
        <motion.g
          initial={false}
          animate={{ opacity: isSolved ? 1 : 0.72 }}
          transition={{ duration: 0.35 }}
        >
          <polyline
            points={`${satBackCorner[0].toFixed(1)},${satBackCorner[1].toFixed(1)} ${(satBackCorner[0] + 42).toFixed(1)},56 598,56`}
            fill="none"
            stroke="var(--iso-primary)"
            strokeOpacity="0.6"
            strokeWidth="0.9"
          />
          <circle cx={satBackCorner[0]} cy={satBackCorner[1]} r="2.6" fill="var(--iso-primary)" />
          <g transform="translate(598, 38)">
            <rect width="142" height="36" rx="7" fill="var(--iso-badge-bg)" stroke="var(--iso-primary)" strokeOpacity="0.45" strokeWidth="1.1" />
            <circle cx="15" cy="18" r="5" fill="#10B981" fillOpacity="0.18" />
            <motion.circle
              cx="15"
              cy="18"
              r="2.6"
              fill="#10B981"
              animate={prefersReducedMotion ? undefined : { opacity: [1, 0.3, 1] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
            />
            <text x="26" y="16" fill="var(--iso-badge-ink)" fontSize="9" fontWeight="700">
              HC-6 · 0 Clashes
            </text>
            <text x="26" y="27" fill="var(--iso-muted)" fontSize="7.1" fontWeight="500">
              9 hard rules · live solver
            </text>
          </g>
        </motion.g>

        {/* 3. Lunch slot (sleek slant down-left from outer rim) */}
        <g>
          <polyline
            points={`${lunchRim[0].toFixed(1)},${lunchRim[1].toFixed(1)} ${(lunchRim[0] - 32).toFixed(1)},${(lunchRim[1] + 24).toFixed(1)} 58,${(lunchRim[1] + 24).toFixed(1)}`}
            fill="none"
            stroke="var(--iso-ink)"
            strokeOpacity="0.5"
            strokeWidth="0.9"
          />
          <circle cx={lunchRim[0]} cy={lunchRim[1]} r="2.4" fill="var(--iso-ink)" />
          <g transform={`translate(-62, ${(lunchRim[1] + 9).toFixed(1)})`}>
            <rect width="120" height="30" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-grid)" strokeWidth="1" />
            <text x="10" y="13" fill="var(--iso-badge-ink)" fontSize="7.6" fontWeight="700" letterSpacing="0.4">
              HC-3 · LUNCH SLOT
            </text>
            <text x="10" y="23" fill="var(--iso-muted)" fontSize="7.1" fontWeight="500">
              Excluded · 12:00 PM
            </text>
          </g>
        </g>

        {/* 4. Ghost room (sleek slant down-right -> short flat shelf) */}
        <motion.g
          initial={false}
          animate={{ opacity: isSolved ? 1 : 0.72 }}
          transition={{ duration: 0.35 }}
        >
          <polyline
            points={`${ghostCorner[0].toFixed(1)},${ghostCorner[1].toFixed(1)} ${(ghostCorner[0] + 34).toFixed(1)},392 598,392`}
            fill="none"
            stroke="var(--iso-ghost-stroke)"
            strokeOpacity="0.72"
            strokeWidth="0.9"
          />
          <circle cx={ghostCorner[0]} cy={ghostCorner[1]} r="2.6" fill="var(--iso-ghost-stroke)" />
          <g transform="translate(598, 375)">
            <rect width="142" height="34" rx="6" fill="var(--iso-badge-bg)" stroke="var(--iso-ghost-stroke)" strokeOpacity="0.55" strokeWidth="1" />
            <text x="10" y="14.5" fill="var(--iso-badge-ink)" fontSize="7.9" fontWeight="700" letterSpacing="0.4">
              GHOST ROOM · TBD
            </text>
            <text x="10" y="25.5" fill="var(--iso-muted)" fontSize="7.1" fontWeight="500">
              Flagged overflow · w=100
            </text>
          </g>
        </motion.g>
      </svg>
    </div>
  );
}
