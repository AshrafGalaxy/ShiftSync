"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface ShiftSyncIconProps {
  readonly size?: number;
  readonly variant?: "tile" | "light" | "minimal";
  readonly animated?: boolean;
  readonly className?: string;
}

interface MosaicFace {
  readonly points: string;
  readonly role: "top" | "left" | "right";
}

interface MosaicBlock {
  readonly id: string;
  readonly recessed?: boolean;
  readonly topFace: string;
  readonly faces: readonly MosaicFace[];
  readonly offset: readonly [number, number];
}

// Academic Navy-Cobalt (#1B458C) Soft-Step isometric mosaic — exact 180-degree
// symmetry around (50, 46.40) for top faces; extruded bbox centered at (50, 50).
const MOSAIC_BLOCKS: readonly MosaicBlock[] = [
  {
    id: "top-l",
    topFace: "50.00,10.03 73.44,23.56 63.10,29.52 50.00,21.96 41.94,26.61 31.60,20.65",
    faces: [
      { points: "31.60,20.65 41.94,26.61 41.94,33.81 31.60,27.85", role: "left" },
      { points: "50.00,21.96 41.94,26.61 41.94,33.81 50.00,29.16", role: "right" },
      { points: "50.00,21.96 63.10,29.52 63.10,36.72 50.00,29.16", role: "left" },
      { points: "73.44,23.56 63.10,29.52 63.10,36.72 73.44,30.76", role: "right" },
    ],
    offset: [0, -2.5],
  },
  {
    id: "tr-cube",
    topFace: "77.47,25.89 87.80,31.85 77.47,37.82 67.14,31.85",
    faces: [
      { points: "67.14,31.85 77.47,37.82 77.47,45.02 67.14,39.05", role: "left" },
      { points: "87.80,31.85 77.47,37.82 77.47,45.02 87.80,39.05", role: "right" },
    ],
    offset: [2.4, -1.4],
  },
  {
    id: "ul-l",
    topFace: "27.57,22.98 35.89,27.78 28.83,31.85 35.89,35.92 27.57,40.73 12.20,31.85",
    faces: [
      { points: "35.89,27.78 28.83,31.85 28.83,39.05 35.89,34.98", role: "right" },
      { points: "12.20,31.85 27.57,40.73 27.57,47.93 12.20,39.05", role: "left" },
      { points: "35.89,35.92 27.57,40.73 27.57,47.93 35.89,43.12", role: "right" },
    ],
    offset: [-2.4, -1.4],
  },
  {
    id: "center-back",
    recessed: true,
    topFace: "50.00,32.72 73.69,46.40 62.73,52.73 39.04,39.05",
    faces: [
      { points: "39.04,39.05 62.73,52.73 62.73,59.93 39.04,46.25", role: "left" },
      { points: "73.69,46.40 62.73,52.73 62.73,59.93 73.69,53.60", role: "right" },
    ],
    offset: [1.4, -0.8],
  },
  {
    id: "center-front",
    topFace: "37.27,40.07 60.96,53.75 50.00,60.08 26.31,46.40",
    faces: [
      { points: "26.31,46.40 50.00,60.08 50.00,67.28 26.31,53.60", role: "left" },
      { points: "60.96,53.75 50.00,60.08 50.00,67.28 60.96,60.95", role: "right" },
    ],
    offset: [-1.4, 0.8],
  },
  {
    id: "lr-l",
    topFace: "72.43,52.07 87.80,60.95 72.43,69.82 64.11,65.02 71.17,60.95 64.11,56.88",
    faces: [
      { points: "64.11,56.88 71.17,60.95 71.17,68.15 64.11,64.08", role: "left" },
      { points: "64.11,65.02 72.43,69.82 72.43,77.02 64.11,72.22", role: "left" },
      { points: "87.80,60.95 72.43,69.82 72.43,77.02 87.80,68.15", role: "right" },
    ],
    offset: [2.4, 1.4],
  },
  {
    id: "bl-cube",
    topFace: "22.53,54.98 32.86,60.95 22.53,66.91 12.20,60.95",
    faces: [
      { points: "12.20,60.95 22.53,66.91 22.53,74.11 12.20,68.15", role: "left" },
      { points: "32.86,60.95 22.53,66.91 22.53,74.11 32.86,68.15", role: "right" },
    ],
    offset: [-2.4, 1.4],
  },
  {
    id: "bottom-l",
    topFace: "58.06,66.19 68.40,72.15 50.00,82.77 26.56,69.24 36.90,63.28 50.00,70.84",
    faces: [
      { points: "26.56,69.24 50.00,82.77 50.00,89.97 26.56,76.44", role: "left" },
      { points: "68.40,72.15 50.00,82.77 50.00,89.97 68.40,79.35", role: "right" },
    ],
    offset: [0, 2.5],
  },
];

const PALETTE = {
  tile: {
    bg: "#1B458C",
    fg: { top: "#F6F9FC", left: "#C5D7EE", right: "#5680BF" },
    rec: { top: "#8AAAD6", left: "#4169A6", right: "#16366E" },
  },
  light: {
    fg: { top: "#1B458C", left: "#133266", right: "#0C2145" },
    rec: { top: "#6C90C4", left: "#4268A3", right: "#28477A" },
  },
} as const;

export function ShiftSyncIcon({
  size = 32,
  variant = "tile",
  animated = false,
  className,
}: ShiftSyncIconProps) {
  const isTile = variant === "tile";
  const isMinimal = variant === "minimal";
  const viewBox = isTile ? "0 0 100 100" : isMinimal ? "8 6 84 82" : "8 6 84 88";

  const renderBlock = (block: MosaicBlock) => {
    if (isMinimal) {
      return (
        <polygon
          points={block.topFace}
          fill="currentColor"
          fillOpacity={block.recessed ? 0.42 : 1}
        />
      );
    }

    const ramp = isTile
      ? block.recessed
        ? PALETTE.tile.rec
        : PALETTE.tile.fg
      : block.recessed
        ? PALETTE.light.rec
        : PALETTE.light.fg;

    return (
      <>
        {block.faces.map((face, i) => (
          <polygon
            key={`${block.id}-f-${i}`}
            points={face.points}
            fill={ramp[face.role]}
          />
        ))}
        <polygon points={block.topFace} fill={ramp.top} />
      </>
    );
  };

  const inner = (
    <>
      {isTile && (
        <rect width="100" height="100" rx="22" fill={PALETTE.tile.bg} />
      )}
      <g transform={isTile ? "translate(50 50) scale(0.88) translate(-50 -50)" : undefined}>
        {MOSAIC_BLOCKS.map((block, index) =>
          animated ? (
            <motion.g
              key={block.id}
              initial={{ x: block.offset[0], y: block.offset[1] }}
              animate={{ x: 0, y: 0 }}
              whileHover={{
                x: block.offset[0],
                y: block.offset[1],
                transition: { type: "spring", stiffness: 260, damping: 20 },
              }}
              transition={{
                type: "spring",
                stiffness: 260,
                damping: 20,
                delay: index * 0.03,
              }}
            >
              {renderBlock(block)}
            </motion.g>
          ) : (
            <g key={block.id}>{renderBlock(block)}</g>
          )
        )}
      </g>
    </>
  );

  if (animated) {
    return (
      <motion.svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox={viewBox}
        width={size}
        height={size}
        role="img"
        aria-label="ShiftSync"
        className={cn("shrink-0 overflow-visible", className)}
        initial="rest"
        whileHover="hover"
      >
        {inner}
      </motion.svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      width={size}
      height={size}
      role="img"
      aria-label="ShiftSync"
      className={cn("shrink-0", className)}
    >
      {inner}
    </svg>
  );
}

export interface ShiftSyncWordmarkProps {
  readonly iconSize?: number;
  readonly variant?: "tile" | "light" | "minimal";
  readonly className?: string;
  readonly labelClassName?: string;
}

export function ShiftSyncWordmark({
  iconSize = 28,
  variant = "tile",
  className,
  labelClassName,
}: ShiftSyncWordmarkProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <ShiftSyncIcon size={iconSize} variant={variant} />
      <span className={cn("font-semibold tracking-tight", labelClassName)}>
        ShiftSync
      </span>
    </span>
  );
}
