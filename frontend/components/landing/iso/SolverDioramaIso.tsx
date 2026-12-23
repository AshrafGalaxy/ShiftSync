"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * True-isometric CP-SAT Solver Diorama built from the illustration-isometric-mono
 * discipline: single beveled rounded slab, uniform 0.9px deep-navy linework,
 * fine repeated ribs/vents/keys, directional floor shadows, and a 5-tone
 * #1B458C academic navy-cobalt ramp that adapts to Light & Dark modes via CSS vars.
 */

type Pt2 = [number, number];
type Mapper = (u: number, w: number) => Pt2;
type Material = readonly [string, string, string]; // [top, +y left, +x right]

const K = 0.91;
const C = Math.cos(Math.PI / 6);

const OUT = "var(--iso-out)";
const OFFW = "var(--iso-offw)";
const PALE = "var(--iso-pale)";
const SOFT = "var(--iso-soft)";
const MID = "var(--iso-mid)";
const DEEP = "var(--iso-deep)";
const VD = "var(--iso-vd)";

const M: Record<"light" | "mid" | "brand" | "deep", Material> = {
  light: [OFFW, PALE, SOFT],
  mid: [OFFW, SOFT, MID],
  brand: [SOFT, MID, DEEP],
  deep: [VD, DEEP, "var(--iso-deep-side)"],
};

const iso = (x: number, y: number, z = 0): Pt2 => [
  240 + (x - y) * C * K,
  204 + ((x + y) * 0.5 - z) * K,
];

const fmt = (n: number) => n.toFixed(1);
const polyD = (pts: readonly Pt2[]) =>
  pts.map((p, i) => `${i ? "L" : "M"}${fmt(p[0])},${fmt(p[1])}`).join("") + "Z";
const lineD = (pts: readonly Pt2[]) =>
  pts.map((p, i) => `${i ? "L" : "M"}${fmt(p[0])},${fmt(p[1])}`).join("");

const onTop = (z: number): Mapper => (x, y) => iso(x, y, z);
const onLeft = (y: number): Mapper => (x, z) => iso(x, y, z);
const onRight = (x: number): Mapper => (y, z) => iso(x, y, z);
const quad = (mp: Mapper, u0: number, w0: number, u1: number, w1: number): Pt2[] => [
  mp(u0, w0),
  mp(u1, w0),
  mp(u1, w1),
  mp(u0, w1),
];

function roundedRing(cx: number, cy: number, hx: number, hy: number, r: number, n = 6): Pt2[] {
  const pts: Pt2[] = [];
  const corners: readonly [number, number, number][] = [
    [cx + hx - r, cy - hy + r, -90],
    [cx + hx - r, cy + hy - r, 0],
    [cx - hx + r, cy + hy - r, 90],
    [cx - hx + r, cy - hy + r, 180],
  ];
  for (const [ox, oy, a0] of corners) {
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + (90 * i) / n) * Math.PI) / 180;
      pts.push([ox + r * Math.cos(a), oy + r * Math.sin(a)]);
    }
  }
  return pts;
}

function hatchPath(
  mp: Mapper,
  u0: number,
  u1: number,
  w0: number,
  w1: number,
  step: number,
  dir: "u" | "w"
): string {
  let d = "";
  if (dir === "w") {
    for (let u = u0; u <= u1 + 0.001; u += step) {
      d += lineD([mp(u, w0), mp(u, w1)]);
    }
  } else {
    for (let w = w0; w <= w1 + 0.001; w += step) {
      d += lineD([mp(u0, w), mp(u1, w)]);
    }
  }
  return d;
}

function Face({
  pts,
  fill,
  strokeWidth = 0.9,
}: {
  pts: readonly Pt2[];
  fill: string;
  strokeWidth?: number;
}) {
  const d = polyD(pts);
  return (
    <>
      <path d={d} fill={fill} stroke={fill} strokeWidth={0.35} strokeLinejoin="round" />
      <path
        d={d}
        fill="none"
        stroke={OUT}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </>
  );
}

function IsoBox({
  x0,
  x1,
  y0,
  y1,
  z0,
  z1,
  mat,
  strokeWidth = 0.9,
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  mat: Material;
  strokeWidth?: number;
}) {
  const top: Pt2[] = [iso(x0, y0, z1), iso(x1, y0, z1), iso(x1, y1, z1), iso(x0, y1, z1)];
  const left: Pt2[] = [iso(x0, y1, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x0, y1, z1)];
  const right: Pt2[] = [iso(x1, y0, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x1, y0, z1)];
  return (
    <>
      <Face pts={left} fill={mat[1]} strokeWidth={strokeWidth} />
      <Face pts={right} fill={mat[2]} strokeWidth={strokeWidth} />
      <Face pts={top} fill={mat[0]} strokeWidth={strokeWidth} />
    </>
  );
}

function CastShadow({
  x0,
  x1,
  y0,
  y1,
  h,
  k = 0.44,
  opacity = 0.2,
}: {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  h: number;
  k?: number;
  opacity?: number;
}) {
  const dx = h * k;
  const dy = h * k * 0.16;
  const pts: Pt2[] = [
    iso(x0, y0, 0),
    iso(x1, y0, 0),
    iso(x1 + dx, y0 + dy, 0),
    iso(x1 + dx, y1 + dy, 0),
    iso(x0 + dx, y1 + dy, 0),
    iso(x0, y1, 0),
  ];
  return <path d={polyD(pts)} fill={DEEP} fillOpacity={opacity} />;
}

// Precomputed static slab geometry
const SLAB = roundedRing(0, 0, 122, 122, 26, 6);
const SLAB_TOP = SLAB.map((p) => iso(p[0], p[1], 0));
const SLAB_MID = SLAB.map((p) => iso(p[0], p[1], -5));
const SLAB_BOT = SLAB.map((p) => iso(p[0], p[1], -15));
const SLAB_GROOVE = polyD(roundedRing(0, 0, 114, 114, 22, 6).map((p) => iso(p[0], p[1], 0)));
const SLAB_CLIP = polyD(SLAB_TOP);

const SLAB_SIDE_SEGS: readonly { i: number; j: number; deep: boolean }[] = (() => {
  const segs: { i: number; j: number; deep: boolean }[] = [];
  for (let i = 0; i < SLAB.length; i++) {
    const j = (i + 1) % SLAB.length;
    const mx = (SLAB[i][0] + SLAB[j][0]) / 2;
    const my = (SLAB[i][1] + SLAB[j][1]) / 2;
    if (mx + my > -45) {
      segs.push({ i, j, deep: SLAB[j][0] - SLAB[i][0] < SLAB[j][1] - SLAB[i][1] });
    }
  }
  return segs;
})();

const CABLE_START = iso(-75, -52, 2);
const CABLE_CTRL = iso(-54, -4, 2);
const CABLE_END = iso(-34, -2, 2);
const CABLE_D = `M${fmt(CABLE_START[0])},${fmt(CABLE_START[1])} Q${fmt(CABLE_CTRL[0])},${fmt(CABLE_CTRL[1])} ${fmt(CABLE_END[0])},${fmt(CABLE_END[1])}`;

const HERO_GLOW = iso(0, 48, 0);
const GHOST_CENTER = iso(74, 48, 26);

const R1_FRONT = onLeft(-52);
const R2_FRONT = onLeft(-52);
const DB_FRONT = onLeft(-44);
const SCR_FRONT = onLeft(2);
const LAB_FRONT = onLeft(62);
const LAB_RIGHT = onRight(-54);
const GHOST_FRONT = onLeft(70);
const DECK_TOP = onTop(16);
const CARD_TOP = onTop(3.5);

const SCREEN_BLOCKS: readonly [number, number, number, number, string][] = [
  [-21, 44, -9, 50, PALE],
  [-6, 44, 9, 50, SOFT],
  [12, 44, 25, 50, MID],
  [-21, 35, -6, 41, MID],
  [-3, 35, 11, 41, PALE],
  [14, 35, 25, 41, SOFT],
  [-21, 26, 4, 32, SOFT],
  [7, 26, 25, 32, PALE],
];

export interface SolverDioramaIsoProps {
  readonly className?: string;
}

export function SolverDioramaIso({ className }: SolverDioramaIsoProps) {
  const blurId = React.useId().replace(/:/g, "");
  const clipId = React.useId().replace(/:/g, "");

  return (
    <div
      className={cn(
        "relative w-full select-none",
        // Light mode #1B458C academic navy-cobalt ramp
        "[--iso-out:#0D2144] [--iso-offw:#F8FAFD] [--iso-pale:#DCE7F6] [--iso-soft:#9FBBE3] [--iso-mid:#5680BF] [--iso-deep:#1B458C] [--iso-deep-side:#123063] [--iso-vd:#0E244B] [--iso-shadow:0.22]",
        // Dark mode calibrated #1B458C ramp
        "dark:[--iso-out:#070E1A] dark:[--iso-offw:#E5EDF8] dark:[--iso-pale:#A9C4E8] dark:[--iso-soft:#5A8CE0] dark:[--iso-mid:#325B9D] dark:[--iso-deep:#1B458C] dark:[--iso-deep-side:#132E5C] dark:[--iso-vd:#0A1426] dark:[--iso-shadow:0.34]",
        className
      )}
    >
      <svg
        viewBox="0 0 480 350"
        className="w-full h-auto block"
        role="img"
        aria-label="Isometric ShiftSync CP-SAT scheduling diorama showing solver racks, constraint database stack, timetable terminal matrix, contiguous lab block, cable connection, and ghost overflow bay"
      >
        <defs>
          <filter id={blurId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
          <clipPath id={clipId}>
            <path d={SLAB_CLIP} />
          </clipPath>
        </defs>

        {/* Soft slab under-shadow */}
        <ellipse
          cx="244"
          cy="242"
          rx="184"
          ry="94"
          fill={MID}
          style={{ fillOpacity: "var(--iso-shadow)" }}
          filter={`url(#${blurId})`}
        />

        {/* Beveled platform edges */}
        {SLAB_SIDE_SEGS.map(({ i, j, deep }) => {
          const lower = polyD([SLAB_MID[i], SLAB_MID[j], SLAB_BOT[j], SLAB_BOT[i]]);
          const upper = polyD([SLAB_TOP[i], SLAB_TOP[j], SLAB_MID[j], SLAB_MID[i]]);
          const lowFill = deep ? DEEP : MID;
          return (
            <g key={`seg-${i}`}>
              <path d={lower} fill={lowFill} stroke={lowFill} strokeWidth={0.4} />
              <path d={upper} fill={SOFT} stroke={SOFT} strokeWidth={0.4} />
            </g>
          );
        })}

        {/* Slab top & inner rim groove */}
        <Face pts={SLAB_TOP} fill={OFFW} strokeWidth={0.95} />
        <path
          d={SLAB_GROOVE}
          fill="none"
          stroke={MID}
          strokeWidth={0.6}
          strokeOpacity={0.68}
        />

        {/* Clipped floor shadows, glow pool, and cable shadow */}
        <g clipPath={`url(#${clipId})`}>
          <CastShadow x0={-98} x1={-52} y0={-96} y1={-52} h={86} k={0.4} opacity={0.18} />
          <CastShadow x0={-36} x1={10} y0={-96} y1={-52} h={78} k={0.4} opacity={0.18} />
          <CastShadow x0={34} x1={96} y0={-88} y1={-44} h={58} k={0.42} opacity={0.2} />
          <CastShadow x0={-38} x1={38} y0={-14} y1={42} h={46} k={0.45} opacity={0.19} />
          <CastShadow x0={-98} x1={-54} y0={18} y1={62} h={22} k={0.44} opacity={0.2} />
          <CastShadow x0={52} x1={96} y0={26} y1={70} h={26} k={0.44} opacity={0.2} />
          <CastShadow x0={62} x1={76} y0={-24} y1={-10} h={38} k={0.38} opacity={0.22} />

          {/* Soft screen spill in front of hero terminal */}
          <ellipse
            cx={HERO_GLOW[0]}
            cy={HERO_GLOW[1]}
            rx="44"
            ry="20"
            fill={MID}
            fillOpacity={0.28}
            filter={`url(#${blurId})`}
          />

          {/* Cable floor shadow */}
          <path
            d={CABLE_D}
            fill="none"
            stroke={DEEP}
            strokeOpacity={0.22}
            strokeWidth={4}
            strokeLinecap="round"
          />
        </g>

        {/* Slab cable linking Solver Rack 1 -> Hero Terminal */}
        <path d={CABLE_D} fill="none" stroke={OUT} strokeWidth={3.2} strokeLinecap="round" />
        <path d={CABLE_D} fill="none" stroke={MID} strokeWidth={1.6} strokeLinecap="round" />
        <path
          d={CABLE_D}
          fill="none"
          stroke={PALE}
          strokeWidth={0.55}
          strokeLinecap="round"
          transform="translate(-0.35 -0.45)"
        />

        {/* 1. Twin Solver Rack #1 (back-left) */}
        <IsoBox x0={-98} x1={-52} y0={-96} y1={-52} z0={0} z1={86} mat={M.mid} />
        <path d={polyD(quad(R1_FRONT, -94, 6, -56, 80))} fill={VD} stroke={OUT} strokeWidth={0.55} />
        {[12, 20, 28, 36, 44, 52, 60, 68, 76].map((z, idx) => (
          <g key={`r1-${z}`}>
            <path
              d={hatchPath(R1_FRONT, -90, -68, z, z + 3.5, 3.5, "u")}
              fill="none"
              stroke={SOFT}
              strokeWidth={0.55}
              strokeOpacity={0.85}
              strokeLinecap="round"
            />
            <circle
              cx={R1_FRONT(-61, z + 1.8)[0]}
              cy={R1_FRONT(-61, z + 1.8)[1]}
              r={1.15}
              fill={idx % 2 === 0 ? PALE : MID}
            />
          </g>
        ))}
        <path
          d={hatchPath(onRight(-52), -92, -56, 12, 76, 3.2, "w")}
          fill="none"
          stroke={VD}
          strokeWidth={0.5}
          strokeOpacity={0.55}
        />

        {/* 2. Twin Solver Rack #2 (back-center) */}
        <IsoBox x0={-36} x1={10} y0={-96} y1={-52} z0={0} z1={78} mat={M.mid} />
        <path d={polyD(quad(R2_FRONT, -32, 6, 6, 72))} fill={VD} stroke={OUT} strokeWidth={0.55} />
        {[12, 20.5, 29, 37.5, 46, 54.5, 63].map((z) => (
          <g key={`r2-${z}`}>
            <line
              x1={R2_FRONT(-28, z + 2)[0]}
              y1={R2_FRONT(-28, z + 2)[1]}
              x2={R2_FRONT(-6, z + 2)[0]}
              y2={R2_FRONT(-6, z + 2)[1]}
              stroke={SOFT}
              strokeWidth={1.1}
              strokeLinecap="round"
            />
            <circle cx={R2_FRONT(0, z + 2)[0]} cy={R2_FRONT(0, z + 2)[1]} r={1.1} fill={PALE} />
          </g>
        ))}
        <path
          d={hatchPath(onRight(10), -92, -56, 12, 68, 3.2, "w")}
          fill="none"
          stroke={VD}
          strokeWidth={0.5}
          strokeOpacity={0.55}
        />

        {/* 3. Constraint Database Stack (back-right) */}
        <IsoBox x0={34} x1={96} y0={-88} y1={-44} z0={0} z1={20} mat={M.brand} />
        <IsoBox x0={34} x1={96} y0={-88} y1={-44} z0={23} z1={41} mat={M.mid} />
        <IsoBox x0={34} x1={96} y0={-88} y1={-44} z0={44} z1={58} mat={M.light} />
        <path d={hatchPath(DB_FRONT, 40, 90, 6, 15, 4, "w")} fill="none" stroke={PALE} strokeWidth={0.5} strokeOpacity={0.75} />
        <path d={hatchPath(DB_FRONT, 40, 90, 28, 36, 4, "w")} fill="none" stroke={VD} strokeWidth={0.5} strokeOpacity={0.65} />

        {/* 4. HERO: Center Timetable Terminal Matrix */}
        <IsoBox x0={-38} x1={38} y0={-14} y1={42} z0={0} z1={10} mat={M.mid} />
        <IsoBox x0={-34} x1={34} y0={-12} y1={38} z0={10} z1={16} mat={M.light} />

        {/* Tactile 5x3 slot matrix deck */}
        {[0, 1, 2, 3, 4].map((ix) =>
          [0, 1, 2].map((iy) => {
            const x0 = -26 + ix * 11;
            const y0 = 8 + iy * 8.8;
            return (
              <path
                key={`k-${ix}-${iy}`}
                d={polyD(quad(DECK_TOP, x0, y0, x0 + 8.5, y0 + 6.6))}
                fill={(ix + iy) % 3 === 0 ? DEEP : PALE}
                stroke={OUT}
                strokeWidth={0.45}
              />
            );
          })
        )}

        {/* Upright screen displaying solved schedule grid */}
        <IsoBox x0={-30} x1={34} y0={-10} y1={2} z0={16} z1={58} mat={M.brand} />
        <path d={polyD(quad(SCR_FRONT, -25, 22, 29, 54))} fill={VD} stroke={OUT} strokeWidth={0.55} />
        {SCREEN_BLOCKS.map(([u0, w0, u1, w1, fill], idx) => (
          <path key={`sb-${idx}`} d={polyD(quad(SCR_FRONT, u0, w0, u1, w1))} fill={fill} />
        ))}

        {/* 5. Mini Status Beacon Tower (clean clearance on right flank) */}
        <IsoBox x0={62} x1={76} y0={-24} y1={-10} z0={0} z1={38} mat={M.brand} />
        {[
          [28, PALE],
          [20, SOFT],
          [12, MID],
        ].map(([tz, fill]) => {
          const pt = iso(76, -17, tz as number);
          return (
            <circle
              key={`bt-${tz}`}
              cx={pt[0]}
              cy={pt[1]}
              r={2.1}
              fill={fill as string}
              stroke={OUT}
              strokeWidth={0.45}
            />
          );
        })}

        {/* 6. Left: 2-Hour Contiguous Lab Container */}
        <IsoBox x0={-98} x1={-54} y0={18} y1={62} z0={0} z1={22} mat={M.light} />
        <path d={hatchPath(LAB_FRONT, -94, -58, 4, 18, 3.2, "w")} fill="none" stroke={DEEP} strokeWidth={0.55} strokeOpacity={0.65} />
        <path d={hatchPath(LAB_RIGHT, 22, 58, 4, 18, 3.2, "w")} fill="none" stroke={DEEP} strokeWidth={0.55} strokeOpacity={0.65} />
        <path d={polyD(quad(onTop(22), -88, 28, -64, 52))} fill={DEEP} stroke={OUT} strokeWidth={0.5} />

        {/* 7. Right: Ghost-Room Overflow Crate (amber exception ring only) */}
        <IsoBox x0={52} x1={96} y0={26} y1={70} z0={0} z1={26} mat={M.mid} />
        <path
          d={polyD(quad(onTop(26), 58, 32, 90, 64))}
          fill={OFFW}
          stroke={OUT}
          strokeWidth={0.65}
          strokeDasharray="2.5 2"
        />
        <circle
          cx={GHOST_CENTER[0]}
          cy={GHOST_CENTER[1]}
          r={3.5}
          fill="none"
          stroke="#D97706"
          strokeWidth={1.3}
        />
        <path d={hatchPath(GHOST_FRONT, 56, 92, 5, 21, 3.2, "w")} fill="none" stroke={VD} strokeWidth={0.5} strokeOpacity={0.6} />

        {/* 8. Front summary plate */}
        <IsoBox x0={-34} x1={34} y0={66} y1={98} z0={0} z1={3.5} mat={M.deep} />
        {[0, 1, 2].map((i) => {
          const p0 = CARD_TOP(-25, 74 + i * 8);
          const p1 = CARD_TOP(i === 1 ? 22 : 10, 74 + i * 8);
          return (
            <line
              key={`fc-${i}`}
              x1={p0[0]}
              y1={p0[1]}
              x2={p1[0]}
              y2={p1[1]}
              stroke={i === 0 ? PALE : SOFT}
              strokeWidth={1.35}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    </div>
  );
}
