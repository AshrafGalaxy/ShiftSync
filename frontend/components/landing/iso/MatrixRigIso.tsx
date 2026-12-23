"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import "./matrix-rig.css";
import {
  RIG_AFTER_GANTRY,
  RIG_BEFORE_NEEDLE,
  RIG_BETWEEN_GANTRY_BACK_AND_FRONT,
  RIG_BETWEEN_NEEDLE_AND_GANTRY_BACK,
  RIG_COL_CENTRES,
  RIG_COL_STATS,
  RIG_DIAL_R,
  RIG_DIAL_TOP,
  RIG_DIAL_XY,
  RIG_GANTRY_BACK_INNER,
  RIG_GANTRY_FRONT_INNER,
  RIG_PROJECTION,
  RIG_VIEWBOX,
} from "./matrix-rig-data";

const AZ = ((RIG_PROJECTION.azimuth ?? 45) * Math.PI) / 180;
const EL = ((RIG_PROJECTION.elevation ?? 30) * Math.PI) / 180;
const COS_A = Math.cos(AZ);
const SIN_A = Math.sin(AZ);
const SIN_E = Math.sin(EL);
const COS_E = Math.cos(EL);
// Must match anatomy iso-kit.mjs UNIT factor so gantry tracks weekday columns accurately.
const UNIT = Math.sqrt(1.6);
const K = RIG_PROJECTION.scale * UNIT;
const [OX, OY] = RIG_PROJECTION.origin;

function project(x: number, y: number, z: number): [number, number] {
  const rx = x * SIN_A - y * COS_A;
  const ry = x * COS_A + y * SIN_A;
  return [OX + rx * K, OY + (ry * SIN_E - z * COS_E) * K];
}

function translateAlongX(dx: number): string {
  const [x0, y0] = project(0, 0, 0);
  const [x1, y1] = project(dx, 0, 0);
  return `translate(${(x1 - x0).toFixed(2)} ${(y1 - y0).toFixed(2)})`;
}

function needlePath(load: number): string {
  const angle = -0.65 * Math.PI + load * 1.3 * Math.PI;
  const [cx, cy] = RIG_DIAL_XY;
  const tail = project(cx - Math.sin(angle) * 3.2, cy + Math.cos(angle) * 3.2, RIG_DIAL_TOP + 0.2);
  const tip = project(
    cx + Math.sin(angle) * (RIG_DIAL_R - 4.2),
    cy - Math.cos(angle) * (RIG_DIAL_R - 4.2),
    RIG_DIAL_TOP + 0.2
  );
  return `M${tail[0].toFixed(1)} ${tail[1].toFixed(1)}L${tip[0].toFixed(1)} ${tip[1].toFixed(1)}`;
}

const INITIAL_TRANSFORM = translateAlongX(RIG_COL_CENTRES[0]);
const INITIAL_NEEDLE = needlePath(RIG_COL_STATS[0].load);

export interface MatrixRigIsoProps {
  readonly className?: string;
}

export function MatrixRigIso({ className }: MatrixRigIsoProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const gantryBackRef = React.useRef<SVGGElement>(null);
  const gantryFrontRef = React.useRef<SVGGElement>(null);
  const needleRef = React.useRef<SVGPathElement>(null);
  const activeRef = React.useRef(0);
  const heldRef = React.useRef(false);
  const [activeIdx, setActiveIdx] = React.useState(0);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let curX = RIG_COL_CENTRES[activeRef.current];
    let curLoad = RIG_COL_STATS[activeRef.current].load;
    let inView = true;
    let tourTimer = 0;
    let last = performance.now();
    let rafId = 0;

    const apply = (x: number, load: number) => {
      const tx = translateAlongX(x);
      gantryBackRef.current?.setAttribute("transform", tx);
      gantryFrontRef.current?.setAttribute("transform", tx);
      needleRef.current?.setAttribute("d", needlePath(load));
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (inView) {
        const target = activeRef.current;
        if (reducedMotion) {
          curX = RIG_COL_CENTRES[target];
          curLoad = RIG_COL_STATS[target].load;
        } else {
          const ease = 1 - Math.exp(-dt * 9);
          curX += (RIG_COL_CENTRES[target] - curX) * ease;
          curLoad += (RIG_COL_STATS[target].load - curLoad) * ease;
        }
        apply(curX, curLoad);

        if (!heldRef.current && !reducedMotion) {
          tourTimer += dt;
          if (tourTimer > 2.4) {
            tourTimer = 0;
            const next = (target + 1) % RIG_COL_STATS.length;
            activeRef.current = next;
            setActiveIdx(next);
          }
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.08 }
    );
    io.observe(el);

    apply(curX, curLoad);
    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      io.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const selectCol = React.useCallback((idx: number) => {
    const wrapped = ((idx % RIG_COL_STATS.length) + RIG_COL_STATS.length) % RIG_COL_STATS.length;
    activeRef.current = wrapped;
    setActiveIdx(wrapped);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const tx = translateAlongX(RIG_COL_CENTRES[wrapped]);
      gantryBackRef.current?.setAttribute("transform", tx);
      gantryFrontRef.current?.setAttribute("transform", tx);
      needleRef.current?.setAttribute("d", needlePath(RIG_COL_STATS[wrapped].load));
    }
  }, []);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(0.999, (e.clientX - rect.left - rect.width * 0.28) / (rect.width * 0.56)));
    heldRef.current = true;
    selectCol(Math.floor(frac * RIG_COL_STATS.length));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      heldRef.current = true;
      selectCol(activeRef.current + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      heldRef.current = true;
      selectCol(activeRef.current - 1);
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerLeave={() => {
        heldRef.current = false;
      }}
      className={cn(
        "iso-rig relative rounded-2xl border border-border bg-card p-5 sm:p-7 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        className
      )}
    >
      {/* Technical plate top captions */}
      <div className="flex items-center justify-between gap-3 font-mono text-[11px] tracking-wider text-muted-foreground mb-2">
        <span className="text-foreground font-medium">Fig 1</span>
        <span className="uppercase">CP-SAT Scheduling Matrix Rig</span>
      </div>

      {/* Isometric instrument drawing */}
      <svg
        viewBox={RIG_VIEWBOX}
        role="img"
        aria-label="Interactive CP-SAT scheduling matrix rig showing five weekday columns of theory, two-hour lab blocks, tutorials, and one ghost-room overflow slot. Hover or press left and right arrow keys to scan columns."
        onPointerMove={handlePointerMove}
        className="w-full h-auto cursor-crosshair"
      >
        <g dangerouslySetInnerHTML={{ __html: RIG_BEFORE_NEEDLE }} />
        <path
          ref={needleRef}
          className="iso-line"
          data-tone="lit"
          data-free="start"
          d={INITIAL_NEEDLE}
          style={{ strokeWidth: 1.25 }}
        />
        <g dangerouslySetInnerHTML={{ __html: RIG_BETWEEN_NEEDLE_AND_GANTRY_BACK }} />
        <g
          ref={gantryBackRef}
          transform={INITIAL_TRANSFORM}
          dangerouslySetInnerHTML={{ __html: RIG_GANTRY_BACK_INNER }}
        />
        <g dangerouslySetInnerHTML={{ __html: RIG_BETWEEN_GANTRY_BACK_AND_FRONT }} />
        <g
          ref={gantryFrontRef}
          transform={INITIAL_TRANSFORM}
          dangerouslySetInnerHTML={{ __html: RIG_GANTRY_FRONT_INNER }}
        />
        <g dangerouslySetInnerHTML={{ __html: RIG_AFTER_GANTRY }} />
      </svg>

      {/* Technical plate bottom captions + live readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] mt-3 pt-3 border-t border-border">
        <div className="flex items-center gap-1.5">
          {RIG_COL_STATS.map((col, idx) => (
            <button
              key={col.day}
              type="button"
              onClick={() => {
                heldRef.current = true;
                selectCol(idx);
              }}
              className={cn(
                "px-2 py-0.5 rounded uppercase transition-colors",
                idx === activeIdx
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              )}
            >
              {col.day}
            </button>
          ))}
        </div>
        <span className="text-foreground tabular-nums">{RIG_COL_STATS[activeIdx].text}</span>
      </div>
    </div>
  );
}
