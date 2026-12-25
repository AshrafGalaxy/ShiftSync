"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "@/hooks/use-reduced-motion";

const STEP_X = 21;
const STEP_Y = 12.12; // 21 * tan(30°) for exact 30° isometric projection

function iso(
  u: number,
  v: number,
  z = 0,
  ox = 130,
  oy = 36
): [number, number] {
  return [ox + (u - v) * STEP_X, oy + (u + v) * STEP_Y - z];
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
  zBase = 0,
  ox = 130,
  oy = 36
) {
  const b10 = iso(u + du, v, zBase, ox, oy);
  const b11 = iso(u + du, v + dv, zBase, ox, oy);
  const b01 = iso(u, v + dv, zBase, ox, oy);

  const t00 = iso(u, v, zBase + h, ox, oy);
  const t10 = iso(u + du, v, zBase + h, ox, oy);
  const t11 = iso(u + du, v + dv, zBase + h, ox, oy);
  const t01 = iso(u, v + dv, zBase + h, ox, oy);

  return {
    top: pts([t00, t10, t11, t01]),
    left: pts([b01, b11, t11, t01]),
    right: pts([b10, b11, t11, t10]),
    ridge: pts([t01, t00, t10]),
    centerTop: iso(u + du / 2, v + dv / 2, zBase + h, ox, oy),
    b00: iso(u, v, zBase, ox, oy),
    b10,
    b11,
    b01,
    t00,
    t10,
    t11,
    t01,
  };
}

function isoTopText(cx: number, cy: number, rotate = 0): string {
  const base = `matrix(0.866 0.5 -0.866 0.5 ${cx.toFixed(1)} ${cy.toFixed(1)})`;
  return rotate ? `${base} rotate(${rotate})` : base;
}

interface IsoSceneProps {
  readonly hovered: boolean;
  readonly reduceMotion: boolean;
}

function IsoBlock({
  faces,
  variant = "neutral",
  label,
  labelSize = 6.2,
  labelRotate = 0,
  sub,
  dashed = false,
}: {
  readonly faces: ReturnType<typeof prismFaces>;
  readonly variant?: "primary" | "neutral" | "subtle" | "ghost";
  readonly label?: string;
  readonly labelSize?: number;
  readonly labelRotate?: number;
  readonly sub?: string;
  readonly dashed?: boolean;
}) {
  const fill =
    variant === "primary"
      ? {
          top: "var(--cap-pri)",
          left: "var(--cap-pri-l)",
          right: "var(--cap-pri-r)",
          ink: "var(--cap-pri-ink)",
          stroke: "var(--cap-ink)",
        }
      : variant === "subtle"
        ? {
            top: "var(--cap-sub)",
            left: "var(--cap-sub-l)",
            right: "var(--cap-sub-r)",
            ink: "var(--cap-sub-ink)",
            stroke: "var(--cap-ink)",
          }
        : variant === "ghost"
          ? {
              top: "var(--cap-ghost)",
              left: "var(--cap-ghost-l)",
              right: "var(--cap-ghost-r)",
              ink: "var(--cap-ghost-ink)",
              stroke: "var(--cap-ghost-stroke)",
            }
          : {
              top: "var(--cap-top)",
              left: "var(--cap-left)",
              right: "var(--cap-right)",
              ink: "var(--cap-ink)",
              stroke: "var(--cap-ink)",
            };

  return (
    <g>
      <g
        stroke={fill.stroke}
        strokeWidth="0.8"
        strokeLinejoin="round"
        strokeDasharray={dashed ? "2.5 2" : undefined}
      >
        <polygon points={faces.left} fill={fill.left} />
        <polygon points={faces.right} fill={fill.right} />
        <polygon points={faces.top} fill={fill.top} />
      </g>
      {!dashed && (
        <polyline
          points={faces.ridge}
          fill="none"
          stroke="var(--cap-ridge)"
          strokeWidth="0.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {label && (
        <text
          transform={isoTopText(
            faces.centerTop[0],
            faces.centerTop[1] - (sub ? 2.1 : 0),
            labelRotate
          )}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={fill.ink}
          fontSize={labelSize}
          fontWeight="700"
          letterSpacing="0.45"
        >
          {label}
        </text>
      )}
      {sub && (
        <text
          transform={isoTopText(faces.centerTop[0], faces.centerTop[1] + 4.1, labelRotate)}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={fill.ink}
          fillOpacity="0.82"
          fontSize="4.6"
          fontWeight="600"
          letterSpacing="0.4"
        >
          {sub}
        </text>
      )}
    </g>
  );
}

/** 01 · Hard Conflict Prevention — competing blocks separated by rising clearance plane */
function ConflictPreventionScene({ hovered, reduceMotion }: IsoSceneProps) {
  const ox = 113;
  const oy = 56;
  const slab = prismFaces(0, 0, 3.8, 2.2, 7, -7, ox, oy);
  const leftBlock = prismFaces(0.28, 0.35, 1.18, 1.5, 17, 0, ox, oy);
  const rightBlock = prismFaces(2.34, 0.35, 1.18, 1.5, 17, 0, ox, oy);
  const shield = pts([
    iso(1.9, 0.14, 0, ox, oy),
    iso(1.9, 2.06, 0, ox, oy),
    iso(1.9, 2.06, 30, ox, oy),
    iso(1.9, 0.14, 30, ox, oy),
  ]);
  const gapA = iso(1.48, 2.02, 2, ox, oy);
  const gapB = iso(2.32, 2.02, 2, ox, oy);
  const slide = hovered && !reduceMotion;

  return (
    <g>
      {/* Ground shadow */}
      <polygon
        points={prismFaces(0.1, 0.1, 3.8, 2.2, 0, -13, ox, oy).top}
        fill="var(--cap-shadow)"
      />
      {/* Base slab */}
      <g stroke="var(--cap-ink)" strokeWidth="0.75" strokeLinejoin="round">
        <polygon points={slab.left} fill="var(--cap-slab-l)" />
        <polygon points={slab.right} fill="var(--cap-slab-r)" />
        <polygon points={slab.top} fill="var(--cap-slab-t)" />
      </g>
      {/* Grid slots on slab */}
      {[1, 2, 3].map((u) => {
        const a = iso(u, 0, 0, ox, oy);
        const b = iso(u, 2.2, 0, ox, oy);
        return <line key={u} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--cap-grid)" strokeWidth="0.65" />;
      })}
      {/* Corner rivets */}
      {[
        [0.14, 0.14],
        [3.66, 0.14],
        [0.14, 2.06],
        [3.66, 2.06],
      ].map(([u, v]) => {
        const [x, y] = iso(u, v, 0, ox, oy);
        return <circle key={`${u}-${v}`} cx={x} cy={y} r="1.2" fill="var(--cap-grid)" />;
      })}

      {/* Left slot block (CS301) */}
      <motion.g
        initial={false}
        animate={slide ? { x: -7, y: -4 } : { x: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      >
        <IsoBlock faces={leftBlock} variant="neutral" label="CS301" sub="RM 102" />
      </motion.g>

      {/* Center dashed exclusion shield plane */}
      <motion.g
        initial={false}
        animate={slide ? { opacity: 1, y: -4 } : { opacity: 0.62, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      >
        <polygon
          points={shield}
          fill="var(--cap-pri)"
          fillOpacity={slide ? 0.16 : 0.08}
          stroke="var(--cap-pri)"
          strokeWidth="1"
          strokeDasharray="3 2"
        />
        <circle
          cx={iso(1.9, 1.1, 30, ox, oy)[0]}
          cy={iso(1.9, 1.1, 30, ox, oy)[1]}
          r={slide ? 4.2 : 3.2}
          fill="var(--cap-badge-bg)"
          stroke="var(--cap-pri)"
          strokeWidth="0.9"
        />
        <path
          d={`M ${(iso(1.9, 1.1, 30, ox, oy)[0] - 1.6).toFixed(1)} ${(iso(1.9, 1.1, 30, ox, oy)[1] + 0.1).toFixed(1)} l 1.2 1.2 l 2.2 -2.4`}
          stroke="var(--cap-ok)"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </motion.g>

      {/* Right slot block (MATH) */}
      <motion.g
        initial={false}
        animate={slide ? { x: 7, y: 4 } : { x: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      >
        <IsoBlock faces={rightBlock} variant="primary" label="MATH" sub="RM 104" />
      </motion.g>

      {/* Clearance gap bracket on front rim */}
      <motion.g
        initial={false}
        animate={{ opacity: slide ? 1 : 0.55 }}
        transition={{ duration: 0.2 }}
      >
        <line
          x1={gapA[0]}
          y1={gapA[1] + 3}
          x2={gapB[0]}
          y2={gapB[1] + 3}
          stroke="var(--cap-pri)"
          strokeWidth="0.9"
        />
        <circle cx={gapA[0]} cy={gapA[1] + 3} r="1.3" fill="var(--cap-pri)" />
        <circle cx={gapB[0]} cy={gapB[1] + 3} r="1.3" fill="var(--cap-pri)" />
      </motion.g>
    </g>
  );
}

/** 02 · Room Capacity & Tag Routing — fitted hall + capacity bars + Ghost-Room overflow arc */
function CapacityRoutingScene({ hovered, reduceMotion }: IsoSceneProps) {
  const ox = 112;
  const oy = 54;
  const mainPad = prismFaces(0, 0, 2.5, 2.2, 6, -6, ox, oy);
  const hall = prismFaces(0.32, 0.28, 1.86, 1.62, 16, 0, ox, oy);
  const ghostPad = prismFaces(3.08, 0.42, 1.24, 1.36, 5, -5, ox, oy);
  const ghostCube = prismFaces(3.26, 0.6, 0.88, 1, 10, 0, ox, oy);
  const arcSrc = iso(2.18, 1.1, 14, ox, oy);
  const arcDst = iso(3.26, 1.1, 10, ox, oy);
  const arcMid = [(arcSrc[0] + arcDst[0]) / 2, Math.min(arcSrc[1], arcDst[1]) - 18];
  const arcPath = `M ${arcSrc[0].toFixed(1)} ${arcSrc[1].toFixed(1)} Q ${arcMid[0].toFixed(1)} ${arcMid[1].toFixed(1)} ${arcDst[0].toFixed(1)} ${arcDst[1].toFixed(1)}`;
  const active = hovered && !reduceMotion;

  return (
    <g>
      <polygon points={prismFaces(0.1, 0.1, 2.5, 2.2, 0, -12, ox, oy).top} fill="var(--cap-shadow)" />
      <polygon points={prismFaces(3.16, 0.5, 1.24, 1.36, 0, -11, ox, oy).top} fill="var(--cap-shadow)" />

      {/* Main room tray */}
      <g stroke="var(--cap-ink)" strokeWidth="0.75" strokeLinejoin="round">
        <polygon points={mainPad.left} fill="var(--cap-slab-l)" />
        <polygon points={mainPad.right} fill="var(--cap-slab-r)" />
        <polygon points={mainPad.top} fill="var(--cap-slab-t)" />
      </g>
      {/* Front capacity tick bars */}
      {[0.4, 0.8, 1.2, 1.6, 2.0].map((u, idx) => {
        const p = iso(u, 2.2, -1.5, ox, oy);
        const lit = idx < 4 || active;
        return (
          <line
            key={u}
            x1={p[0]}
            y1={p[1]}
            x2={p[0]}
            y2={p[1] - 3}
            stroke={lit ? "var(--cap-pri)" : "var(--cap-grid)"}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        );
      })}

      {/* Recessed seating dot matrix revealed under lifted cube */}
      <motion.g
        initial={false}
        animate={{ opacity: active ? 0.95 : 0.35 }}
        transition={{ duration: 0.25 }}
      >
        {[0.58, 0.98, 1.38, 1.78].map((u) =>
          [0.58, 1.08, 1.58].map((v) => {
            const [sx, sy] = iso(u, v, 0.2, ox, oy);
            return <circle key={`${u}-${v}`} cx={sx} cy={sy} r="1.1" fill="var(--cap-pri)" />;
          })
        )}
      </motion.g>

      {/* Main fitted workload prism */}
      <motion.g
        initial={false}
        animate={active ? { y: -7 } : { y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 20 }}
      >
        <IsoBlock faces={hall} variant="primary" label="CAP 60" sub="TAG: HALL" labelSize={6} />
      </motion.g>

      {/* Detached Ghost-Room pad */}
      <g stroke="var(--cap-ghost-stroke)" strokeWidth="0.8" strokeLinejoin="round">
        <polygon points={ghostPad.left} fill="var(--cap-slab-l)" />
        <polygon points={ghostPad.right} fill="var(--cap-slab-r)" />
        <polygon points={ghostPad.top} fill="var(--cap-ghost)" strokeDasharray="3 2" />
      </g>
      <motion.g
        initial={false}
        animate={active ? { y: -4 } : { y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 20, delay: 0.05 }}
      >
        <IsoBlock faces={ghostCube} variant="ghost" label="TBD" sub="GHOST" labelSize={5.4} dashed />
      </motion.g>

      {/* Overflow routing arc */}
      <motion.path
        d={arcPath}
        fill="none"
        stroke="var(--cap-ghost-stroke)"
        strokeWidth={active ? 1.35 : 0.95}
        strokeDasharray="3 2.5"
        initial={false}
        animate={{ opacity: active ? 1 : 0.6 }}
      />
      {!reduceMotion && active && (
        <circle r="2.7" fill="var(--cap-ghost-stroke)">
          <animateMotion dur="1.15s" repeatCount="indefinite" path={arcPath} />
        </circle>
      )}
    </g>
  );
}

/** 03 · Contiguous Lab Blocks — locked 2h twin prism + overhead clamp bridge */
function ContiguousLabScene({ hovered, reduceMotion }: IsoSceneProps) {
  const ox = 106;
  const oy = 60;
  const slab = prismFaces(0, 0, 4.1, 1.8, 7, -7, ox, oy);
  const preBlock = prismFaces(0.18, 0.36, 0.72, 1.08, 10, 0, ox, oy);
  const labA = prismFaces(1.1, 0.36, 0.9, 1.08, 20, 0, ox, oy);
  const labB = prismFaces(2.04, 0.36, 0.9, 1.08, 20, 0, ox, oy);
  const postBlock = prismFaces(3.14, 0.36, 0.78, 1.08, 10, 0, ox, oy);
  const clamp = prismFaces(1.56, 0.24, 0.94, 1.32, 3.6, 20.6, ox, oy);
  const active = hovered && !reduceMotion;

  return (
    <g>
      <polygon points={prismFaces(0.08, 0.08, 4.1, 1.8, 0, -13, ox, oy).top} fill="var(--cap-shadow)" />

      {/* Base timeline rail */}
      <g stroke="var(--cap-ink)" strokeWidth="0.75" strokeLinejoin="round">
        <polygon points={slab.left} fill="var(--cap-slab-l)" />
        <polygon points={slab.right} fill="var(--cap-slab-r)" />
        <polygon points={slab.top} fill="var(--cap-slab-t)" />
      </g>
      {[1, 2, 3].map((u) => {
        const a = iso(u, 0, 0, ox, oy);
        const b = iso(u, 1.8, 0, ox, oy);
        return <line key={u} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--cap-grid)" strokeWidth="0.65" />;
      })}
      {/* Recessed side tick strip */}
      {[0.5, 1.5, 2.5, 3.5].map((u) => {
        const p = iso(u, 1.8, -2, ox, oy);
        return (
          <line
            key={u}
            x1={p[0]}
            y1={p[1]}
            x2={p[0]}
            y2={p[1] - 3}
            stroke={u === 1.5 || u === 2.5 ? "var(--cap-pri)" : "var(--cap-grid)"}
            strokeWidth="1.2"
          />
        );
      })}

      {/* 1h Theory flanking block (left) */}
      <IsoBlock faces={preBlock} variant="subtle" label="1H" labelSize={5.4} />

      {/* Twin contiguous 2h lab unit moving together as ONE indivisible block */}
      <motion.g
        initial={false}
        animate={active ? { y: -5 } : { y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 20 }}
      >
        <IsoBlock faces={labA} variant="primary" label="LAB" sub="HR 1" labelSize={5.6} />
        <IsoBlock faces={labB} variant="primary" label="LAB" sub="HR 2" labelSize={5.6} />
        {/* Center seam indicator */}
        <line
          x1={iso(2.02, 0.36, 20.2, ox, oy)[0]}
          y1={iso(2.02, 0.36, 20.2, ox, oy)[1]}
          x2={iso(2.02, 1.44, 20.2, ox, oy)[0]}
          y2={iso(2.02, 1.44, 20.2, ox, oy)[1]}
          stroke="var(--cap-ridge)"
          strokeWidth="1.1"
          strokeDasharray="2 1.5"
        />
      </motion.g>

      {/* 1h Theory flanking block (right) */}
      <IsoBlock faces={postBlock} variant="subtle" label="1H" labelSize={5.4} />

      {/* Overhead machined lock clamp bridging both hours */}
      <motion.g
        initial={false}
        animate={active ? { y: -11 } : { y: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 18, delay: 0.04 }}
      >
        <g stroke="var(--cap-ink)" strokeWidth="0.7" strokeLinejoin="round">
          <polygon points={clamp.left} fill="var(--cap-left)" />
          <polygon points={clamp.right} fill="var(--cap-right)" />
          <polygon points={clamp.top} fill="var(--cap-top)" />
        </g>
        <circle
          cx={iso(1.82, 0.9, 24.4, ox, oy)[0]}
          cy={iso(1.82, 0.9, 24.4, ox, oy)[1]}
          r="1.4"
          fill="var(--cap-pri)"
        />
        <circle
          cx={iso(2.24, 0.9, 24.4, ox, oy)[0]}
          cy={iso(2.24, 0.9, 24.4, ox, oy)[1]}
          r="1.4"
          fill="var(--cap-pri)"
        />
      </motion.g>
    </g>
  );
}

/** 04 · Faculty Shift Boundaries — caliper gates sliding along rail around active slots */
function ShiftBoundariesScene({ hovered, reduceMotion }: IsoSceneProps) {
  const ox = 102;
  const oy = 54;
  const slab = prismFaces(0, 0, 4.4, 1.7, 7, -7, ox, oy);
  const offLeft = prismFaces(0.1, 0.14, 0.95, 1.42, 0.8, 0, ox, oy);
  const offRight = prismFaces(3.35, 0.14, 0.95, 1.42, 0.8, 0, ox, oy);
  const gateL = prismFaces(1.06, 0.08, 0.18, 1.54, 24, 0, ox, oy);
  const gateR = prismFaces(3.16, 0.08, 0.18, 1.54, 24, 0, ox, oy);
  const slotA = prismFaces(1.38, 0.34, 0.78, 1.02, 13, 0, ox, oy);
  const slotB = prismFaces(2.28, 0.34, 0.74, 1.02, 17, 0, ox, oy);
  const railL = iso(0.18, 0.22, 23, ox, oy);
  const railR = iso(4.22, 0.22, 23, ox, oy);
  const active = hovered && !reduceMotion;

  return (
    <g>
      <polygon points={prismFaces(0.08, 0.08, 4.4, 1.7, 0, -13, ox, oy).top} fill="var(--cap-shadow)" />

      {/* Base slab */}
      <g stroke="var(--cap-ink)" strokeWidth="0.75" strokeLinejoin="round">
        <polygon points={slab.left} fill="var(--cap-slab-l)" />
        <polygon points={slab.right} fill="var(--cap-slab-r)" />
        <polygon points={slab.top} fill="var(--cap-slab-t)" />
      </g>

      {/* Blocked / off-shift hatched zones outside gates */}
      {[offLeft, offRight].map((pad, idx) => (
        <g key={idx}>
          <polygon
            points={pad.top}
            fill="var(--cap-muted-band)"
            stroke="var(--cap-grid)"
            strokeWidth="0.7"
            strokeDasharray="2.5 2"
          />
          <text
            transform={isoTopText(pad.centerTop[0], pad.centerTop[1])}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--cap-muted-ink)"
            fontSize="4.9"
            fontWeight="700"
            letterSpacing="0.7"
          >
            OFF
          </text>
        </g>
      ))}

      {/* Upper guide rail linking both boundary gates */}
      <line
        x1={railL[0]}
        y1={railL[1]}
        x2={railR[0]}
        y2={railR[1]}
        stroke={active ? "var(--cap-pri)" : "var(--cap-grid)"}
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Left caliper gate */}
      <motion.g
        initial={false}
        animate={active ? { x: 4, y: 2.3 } : { x: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}
      >
        <g stroke="var(--cap-ink)" strokeWidth="0.75" strokeLinejoin="round">
          <polygon points={gateL.left} fill="var(--cap-pri-l)" />
          <polygon points={gateL.right} fill="var(--cap-pri-r)" />
          <polygon points={gateL.top} fill="var(--cap-pri)" />
        </g>
        <circle cx={iso(1.15, 0.22, 24, ox, oy)[0]} cy={iso(1.15, 0.22, 24, ox, oy)[1]} r="2" fill="var(--cap-badge-bg)" stroke="var(--cap-pri)" strokeWidth="1" />
      </motion.g>

      {/* Active classes tucked safely inside shift bounds */}
      <motion.g
        initial={false}
        animate={active ? { y: -3 } : { y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 20 }}
      >
        <IsoBlock faces={slotA} variant="neutral" label="09:00" labelSize={5} />
      </motion.g>
      <motion.g
        initial={false}
        animate={active ? { y: -5 } : { y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 20, delay: 0.06 }}
      >
        <IsoBlock faces={slotB} variant="primary" label="11:00" labelSize={5} />
      </motion.g>

      {/* Right caliper gate */}
      <motion.g
        initial={false}
        animate={active ? { x: -4, y: -2.3 } : { x: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}
      >
        <g stroke="var(--cap-ink)" strokeWidth="0.75" strokeLinejoin="round">
          <polygon points={gateR.left} fill="var(--cap-pri-l)" />
          <polygon points={gateR.right} fill="var(--cap-pri-r)" />
          <polygon points={gateR.top} fill="var(--cap-pri)" />
        </g>
        <circle cx={iso(3.25, 0.22, 24, ox, oy)[0]} cy={iso(3.25, 0.22, 24, ox, oy)[1]} r="2" fill="var(--cap-badge-bg)" stroke="var(--cap-pri)" strokeWidth="1" />
      </motion.g>
    </g>
  );
}

/** 05 · Per-Day Lunch Isolation — 3x3 slab with sweeping excluded midday band */
function LunchIsolationScene({ hovered, reduceMotion }: IsoSceneProps) {
  const ox = 130;
  const oy = 46;
  const slab = prismFaces(0, 0, 3.3, 3.3, 7, -7, ox, oy);
  const lunchBand = prismFaces(0.06, 1.12, 3.18, 1.06, 1.4, -0.4, ox, oy);
  const amBlocks = [
    { u: 0.18, h: 12, label: "AM", v: "neutral" as const },
    { u: 1.24, h: 15, label: "AM", v: "primary" as const },
    { u: 2.3, h: 10, label: "AM", v: "subtle" as const },
  ];
  const pmBlocks = [
    { u: 0.18, h: 14, label: "PM", v: "primary" as const },
    { u: 1.24, h: 11, label: "PM", v: "subtle" as const },
    { u: 2.3, h: 13, label: "PM", v: "neutral" as const },
  ];
  const active = hovered && !reduceMotion;

  return (
    <g>
      <defs>
        <pattern
          id="cap-lunch-hatch"
          width="6"
          height="6"
          patternTransform="rotate(30)"
          patternUnits="userSpaceOnUse"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--cap-pri)" strokeOpacity="0.45" strokeWidth="1.2" />
        </pattern>
      </defs>

      <polygon points={prismFaces(0.08, 0.08, 3.3, 3.3, 0, -13, ox, oy).top} fill="var(--cap-shadow)" />

      {/* Base 3x3 slab */}
      <g stroke="var(--cap-ink)" strokeWidth="0.75" strokeLinejoin="round">
        <polygon points={slab.left} fill="var(--cap-slab-l)" />
        <polygon points={slab.right} fill="var(--cap-slab-r)" />
        <polygon points={slab.top} fill="var(--cap-slab-t)" />
      </g>

      {/* AM row blocks (pull gently up-right on hover) */}
      <motion.g
        initial={false}
        animate={active ? { x: 2.8, y: -1.6 } : { x: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 20 }}
      >
        {amBlocks.map((b) => (
          <IsoBlock
            key={`am-${b.u}`}
            faces={prismFaces(b.u, 0.18, 0.82, 0.82, b.h, 0, ox, oy)}
            variant={b.v}
            label={b.label}
            labelSize={4.8}
          />
        ))}
      </motion.g>

      {/* Recessed excluded Lunch channel */}
      <g>
        <polygon points={lunchBand.top} fill="var(--cap-muted-band)" />
        <polygon points={lunchBand.top} fill="url(#cap-lunch-hatch)" opacity={active ? 0.9 : 0.6} />
        <motion.polygon
          points={lunchBand.top}
          fill="var(--cap-pri)"
          initial={false}
          animate={{ fillOpacity: active ? 0.14 : 0.04 }}
          stroke="var(--cap-pri)"
          strokeWidth={active ? 1.15 : 0.85}
          strokeDasharray="3 2"
        />
        <text
          transform={isoTopText(lunchBand.centerTop[0], lunchBand.centerTop[1])}
          textAnchor="middle"
          dominantBaseline="middle"
          fill="var(--cap-pri)"
          fontSize="5.4"
          fontWeight="700"
          letterSpacing="1.3"
        >
          LUNCH · OFF
        </text>
      </g>

      {/* PM row blocks (pull gently down-left on hover) */}
      <motion.g
        initial={false}
        animate={active ? { x: -2.8, y: 1.6 } : { x: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 20 }}
      >
        {pmBlocks.map((b) => (
          <IsoBlock
            key={`pm-${b.u}`}
            faces={prismFaces(b.u, 2.3, 0.82, 0.82, b.h, 0, ox, oy)}
            variant={b.v}
            label={b.label}
            labelSize={4.8}
          />
        ))}
      </motion.g>
    </g>
  );
}

/** 06 · Row-Level Tenant Security — exploding vertical stack of isolated tenant plates */
function TenantSecurityScene({ hovered, reduceMotion }: IsoSceneProps) {
  const ox = 126;
  const oy = 70;
  const active = hovered && !reduceMotion;

  const layers = [
    { id: "c", z: 0, shift: 11, label: "TENANT C", fill: "var(--cap-slab-r)", top: "var(--cap-slab-l)", stroke: "var(--cap-ink)" },
    { id: "b", z: 14, shift: 0, label: "TENANT B", fill: "var(--cap-left)", top: "var(--cap-top)", stroke: "var(--cap-ink)" },
    { id: "a", z: 28, shift: -12, label: "TENANT A", fill: "var(--cap-pri-l)", top: "var(--cap-pri)", stroke: "var(--cap-ink)" },
  ] as const;

  const cornerPosts = [
    [0.12, 0.12],
    [2.68, 0.12],
    [0.12, 2.28],
    [2.68, 2.28],
  ];

  return (
    <g>
      <polygon points={prismFaces(0.08, 0.08, 2.8, 2.4, 0, -9, ox, oy).top} fill="var(--cap-shadow)" />

      {/* Vertical isolation guide posts */}
      {cornerPosts.map(([u, v], idx) => {
        const bot = iso(u, v, active ? -11 : 0, ox, oy);
        const top = iso(u, v, active ? 44 : 32, ox, oy);
        return (
          <line
            key={idx}
            x1={bot[0]}
            y1={bot[1]}
            x2={top[0]}
            y2={top[1]}
            stroke="var(--cap-pri)"
            strokeOpacity={active ? 0.55 : 0.25}
            strokeWidth="0.8"
            strokeDasharray="2 2"
          />
        );
      })}

      {/* Stacked tenant workspace slabs that explode cleanly on hover */}
      {layers.map((layer, idx) => {
        const slab = prismFaces(0, 0, 2.8, 2.4, 4.5, layer.z, ox, oy);
        return (
          <motion.g
            key={layer.id}
            initial={false}
            animate={active ? { y: layer.shift } : { y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 20, delay: idx * 0.025 }}
          >
            <g stroke={layer.stroke} strokeWidth="0.8" strokeLinejoin="round">
              <polygon points={slab.left} fill={layer.fill} />
              <polygon points={slab.right} fill={idx === 2 ? "var(--cap-pri-r)" : "var(--cap-right)"} />
              <polygon points={slab.top} fill={layer.top} />
            </g>
            {/* Row-level record bars inside each isolated workspace */}
            {[0.58, 1.05, 1.52].map((rv) => {
              const a = iso(0.32, rv, layer.z + 4.6, ox, oy);
              const b = iso(2.1, rv, layer.z + 4.6, ox, oy);
              return (
                <line
                  key={rv}
                  x1={a[0]}
                  y1={a[1]}
                  x2={b[0]}
                  y2={b[1]}
                  stroke={idx === 2 ? "rgba(255,255,255,0.45)" : "var(--cap-grid)"}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              );
            })}
            {/* Highlighted RLS ring on middle/top */}
            {idx === 2 && (
              <g>
                <circle
                  cx={iso(2.28, 1.9, layer.z + 4.6, ox, oy)[0]}
                  cy={iso(2.28, 1.9, layer.z + 4.6, ox, oy)[1]}
                  r="4.2"
                  fill="var(--cap-badge-bg)"
                  stroke="var(--cap-pri)"
                  strokeWidth="0.85"
                />
                <circle
                  cx={iso(2.28, 1.9, layer.z + 4.6, ox, oy)[0]}
                  cy={iso(2.28, 1.9, layer.z + 4.6, ox, oy)[1]}
                  r="1.6"
                  fill="var(--cap-ok)"
                />
              </g>
            )}
            <text
              transform={isoTopText(iso(1.36, 1.95, layer.z + 4.6, ox, oy)[0], iso(1.36, 1.95, layer.z + 4.6, ox, oy)[1])}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={idx === 2 ? "var(--cap-pri-ink)" : "var(--cap-ink)"}
              fontSize="4.8"
              fontWeight="700"
              letterSpacing="0.8"
            >
              {layer.label}
            </text>
          </motion.g>
        );
      })}
    </g>
  );
}

interface CapabilityCardDef {
  readonly code: string;
  readonly rule: string;
  readonly hoverBadge: string;
  readonly title: string;
  readonly description: string;
  readonly Scene: React.ComponentType<IsoSceneProps>;
}

const CAPABILITIES: readonly CapabilityCardDef[] = [
  {
    code: "01",
    rule: "HC-1",
    hoverBadge: "0 clashes",
    title: "Hard Conflict Prevention",
    description:
      "No double-booked rooms, faculty members, or student batches across active periods.",
    Scene: ConflictPreventionScene,
  },
  {
    code: "02",
    rule: "HC-4",
    hoverBadge: "Auto overflow",
    title: "Room Capacity & Tag Routing",
    description:
      "Workloads match physical capacities and tags automatically, flagging overflow to Ghost Rooms.",
    Scene: CapacityRoutingScene,
  },
  {
    code: "03",
    rule: "HC-2",
    hoverBadge: "Locked span",
    title: "Contiguous Lab Blocks",
    description:
      "Multi-hour lab sessions stay locked together across consecutive slots without splitting.",
    Scene: ContiguousLabScene,
  },
  {
    code: "04",
    rule: "HC-5",
    hoverBadge: "Window enforced",
    title: "Faculty Shift Boundaries",
    description:
      "Classes respect individual arrival windows, load caps, and blocked availability slots.",
    Scene: ShiftBoundariesScene,
  },
  {
    code: "05",
    rule: "HC-3",
    hoverBadge: "Band protected",
    title: "Per-Day Lunch Isolation",
    description:
      "Dedicated midday lunch breaks stay excluded per day with zero accidental bookings.",
    Scene: LunchIsolationScene,
  },
  {
    code: "06",
    rule: "RLS",
    hoverBadge: "Zero bleed",
    title: "Row-Level Tenant Security",
    description:
      "Every institution runs inside strictly isolated workspace records and role-gated views.",
    Scene: TenantSecurityScene,
  },
];

function CapabilityCard({
  cap,
  idx,
  reduceMotion,
}: {
  readonly cap: CapabilityCardDef;
  readonly idx: number;
  readonly reduceMotion: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const { Scene } = cap;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ delay: idx * 0.05, duration: 0.4 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      tabIndex={0}
      className="group relative flex flex-col rounded-xl border border-border bg-card p-4 sm:p-5 outline-none transition-all duration-300 hover:border-primary/45 hover:shadow-md hover:shadow-primary/[0.06] focus-visible:border-primary/55 focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      {/* Interactive isometric viewport */}
      <div
        className="relative mb-4 flex h-44 w-full items-center justify-center overflow-hidden rounded-lg border border-border/80 bg-muted/30 transition-colors duration-300 group-hover:bg-accent/30
          [--cap-ink:#0D2144] [--cap-slab-t:#F4F7FC] [--cap-slab-l:#DCE6F5] [--cap-slab-r:#BDD0EB]
          [--cap-top:#FFFFFF] [--cap-left:#DCE7F6] [--cap-right:#A9C0E2]
          [--cap-sub:#E9F0FA] [--cap-sub-l:#C9D9EF] [--cap-sub-r:#9CB6DB] [--cap-sub-ink:#14356B]
          [--cap-pri:#1B458C] [--cap-pri-l:#14356B] [--cap-pri-r:#0D244C] [--cap-pri-ink:#F8FAFC]
          [--cap-ghost:#FEF3C7] [--cap-ghost-l:#FCD34D] [--cap-ghost-r:#D97706] [--cap-ghost-ink:#92400E] [--cap-ghost-stroke:#B45309]
          [--cap-grid:#B8C9E3] [--cap-muted-band:#E6EEF8] [--cap-muted-ink:#52647F]
          [--cap-ridge:rgba(255,255,255,0.68)] [--cap-shadow:rgba(15,30,54,0.1)] [--cap-badge-bg:#FFFFFF] [--cap-ok:#10B981]
          dark:[--cap-ink:#7C9FD6] dark:[--cap-slab-t:#162238] dark:[--cap-slab-l:#10192B] dark:[--cap-slab-r:#0A111F]
          dark:[--cap-top:#223352] dark:[--cap-left:#192740] dark:[--cap-right:#111C30]
          dark:[--cap-sub:#1E2E4A] dark:[--cap-sub-l:#16233A] dark:[--cap-sub-r:#0F1829] dark:[--cap-sub-ink:#C7DAFA]
          dark:[--cap-pri:#5A8CE0] dark:[--cap-pri-l:#3967B8] dark:[--cap-pri-r:#224480] dark:[--cap-pri-ink:#081226]
          dark:[--cap-ghost:#451A03] dark:[--cap-ghost-l:#78350F] dark:[--cap-ghost-r:#B45309] dark:[--cap-ghost-ink:#FCD34D] dark:[--cap-ghost-stroke:#F59E0B]
          dark:[--cap-grid:#2B3E5E] dark:[--cap-muted-band:#111A2C] dark:[--cap-muted-ink:#8EA3C1]
          dark:[--cap-ridge:rgba(255,255,255,0.24)] dark:[--cap-shadow:rgba(0,0,0,0.42)] dark:[--cap-badge-bg:#121A2A] dark:[--cap-ok:#34D399]"
      >
        {/* Subtle technical dot grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45 [background-image:radial-gradient(var(--cap-grid)_0.75px,transparent_0.75px)] [background-size:14px_14px]"
        />

        {/* Plate index & rule header */}
        <div className="pointer-events-none absolute top-2.5 left-3 right-3 z-10 flex items-center justify-between text-[10px] font-semibold tracking-wider text-muted-foreground tabular-nums">
          <span>{cap.code} · {cap.rule}</span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold transition-all duration-200 ${
              hovered
                ? "border-primary/40 bg-background text-primary opacity-100 translate-y-0"
                : "border-transparent bg-transparent text-muted-foreground/75 opacity-0 -translate-y-0.5"
            }`}
          >
            <span className="size-1.5 rounded-full bg-emerald-500" />
            {cap.hoverBadge}
          </span>
        </div>

        <svg
          viewBox="0 0 260 156"
          className="relative h-full w-full max-w-[290px] overflow-visible"
          fill="none"
          aria-hidden="true"
        >
          <Scene hovered={hovered} reduceMotion={reduceMotion} />
        </svg>
      </div>

      <h3 className="text-sm font-semibold tracking-tight text-foreground">
        {cap.title}
      </h3>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        {cap.description}
      </p>
    </motion.div>
  );
}

export function CapabilitiesBento() {
  const reduceMotion = usePrefersReducedMotion();

  return (
    <section className="mt-24 pt-12 border-t border-border">
      <div className="mb-10 text-center max-w-2xl mx-auto">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary mb-2">
          Built-In Capabilities
        </p>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Constraint rules built into every schedule
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Hover any card to inspect the rule mechanism in motion.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CAPABILITIES.map((cap, idx) => (
          <CapabilityCard
            key={cap.title}
            cap={cap}
            idx={idx}
            reduceMotion={reduceMotion}
          />
        ))}
      </div>
    </section>
  );
}
