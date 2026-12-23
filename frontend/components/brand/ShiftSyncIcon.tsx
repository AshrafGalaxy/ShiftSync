"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface ShiftSyncIconProps {
  readonly size?: number;
  readonly variant?: "glass" | "minimal";
  readonly animated?: boolean;
  readonly className?: string;
}

interface MosaicBlock {
  readonly id: string;
  readonly front: string;
  readonly tops: readonly string[];
  readonly rights: readonly string[];
  readonly offset: readonly [number, number];
}

// 6 modular blocks arranged on a 30-degree isometric grid inside a 64x64 viewBox
// Uniform 2.5px visual clearance, depth d=2.6 (dx=2.25, dy=-1.3) => zero overlap
const MOSAIC_BLOCKS: readonly MosaicBlock[] = [
  {
    id: "top-l",
    front: "15.92,14.15 35.02,14.15 35.02,19.55 24.22,19.55 24.22,27.45 15.92,27.45",
    tops: ["15.92,14.15 18.18,12.85 37.28,12.85 35.02,14.15"],
    rights: [
      "35.02,14.15 37.28,12.85 37.28,18.25 35.02,19.55",
      "24.22,19.55 26.48,19.55 26.48,26.15 24.22,27.45",
    ],
    offset: [-2.6, -1.5],
  },
  {
    id: "top-r",
    front: "37.52,14.15 45.82,14.15 45.82,19.55 37.52,19.55",
    tops: ["37.52,14.15 39.78,12.85 48.08,12.85 45.82,14.15"],
    rights: ["45.82,14.15 48.08,12.85 48.08,18.25 45.82,19.55"],
    offset: [2.6, -1.5],
  },
  {
    id: "mid-l",
    front: "15.92,29.95 24.22,29.95 24.22,35.35 15.92,35.35",
    tops: ["15.92,29.95 18.18,28.65 26.48,28.65 24.22,29.95"],
    rights: ["24.22,29.95 26.48,28.65 26.48,34.05 24.22,35.35"],
    offset: [-3.0, 0],
  },
  {
    id: "mid-r",
    front: "26.72,29.95 45.82,29.95 45.82,35.35 26.72,35.35",
    tops: ["26.72,29.95 28.98,28.65 48.08,28.65 45.82,29.95"],
    rights: ["45.82,29.95 48.08,28.65 48.08,34.05 45.82,35.35"],
    offset: [3.0, 0],
  },
  {
    id: "bot-l",
    front: "15.92,45.75 24.22,45.75 24.22,51.15 15.92,51.15",
    tops: ["15.92,45.75 18.18,44.45 26.48,44.45 24.22,45.75"],
    rights: ["24.22,45.75 26.48,44.45 26.48,49.85 24.22,51.15"],
    offset: [-2.6, 1.5],
  },
  {
    id: "bot-r",
    front: "37.52,37.85 45.82,37.85 45.82,51.15 26.72,51.15 26.72,45.75 37.52,45.75",
    tops: [
      "37.52,37.85 39.78,36.55 48.08,36.55 45.82,37.85",
      "26.72,45.75 28.98,44.45 37.52,44.45 37.52,45.75",
    ],
    rights: ["45.82,37.85 48.08,36.55 48.08,49.85 45.82,51.15"],
    offset: [2.6, 1.5],
  },
];

export function ShiftSyncIcon({
  size = 32,
  variant = "minimal",
  animated = false,
  className,
}: ShiftSyncIconProps) {
  const uid = React.useId().replace(/:/g, "");
  const isGlass = variant === "glass";

  const bgId = `ss-bg-${uid}`;
  const topId = `ss-top-${uid}`;
  const leftId = `ss-left-${uid}`;
  const rightId = `ss-right-${uid}`;

  const renderBlockFaces = (block: MosaicBlock) => (
    <>
      {block.tops.map((points, i) => (
        <polygon
          key={`${block.id}-top-${i}`}
          points={points}
          fill={isGlass ? `url(#${topId})` : "currentColor"}
          fillOpacity={isGlass ? 1 : 1}
          stroke={isGlass ? "rgba(255,255,255,0.45)" : undefined}
          strokeWidth={isGlass ? 0.7 : undefined}
          strokeLinejoin={isGlass ? "round" : undefined}
        />
      ))}
      {block.rights.map((points, i) => (
        <polygon
          key={`${block.id}-right-${i}`}
          points={points}
          fill={isGlass ? `url(#${rightId})` : "currentColor"}
          fillOpacity={isGlass ? 1 : 0.4}
        />
      ))}
      <polygon
        points={block.front}
        fill={isGlass ? `url(#${leftId})` : "currentColor"}
        fillOpacity={isGlass ? 1 : 0.7}
        stroke={isGlass ? "rgba(255,255,255,0.28)" : undefined}
        strokeWidth={isGlass ? 0.55 : undefined}
        strokeLinejoin={isGlass ? "round" : undefined}
      />
    </>
  );

  const svgContent = (
    <>
      {isGlass && (
        <>
          <defs>
            <radialGradient id={bgId} cx="50%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#131B2E" />
              <stop offset="100%" stopColor="#0B0F19" />
            </radialGradient>
            <linearGradient id={topId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
            <linearGradient id={leftId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#312E81" />
            </linearGradient>
            <linearGradient id={rightId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2DD4BF" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
          </defs>
          <rect
            x="1"
            y="1"
            width="62"
            height="62"
            rx="14"
            fill={`url(#${bgId})`}
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />
        </>
      )}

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
              delay: index * 0.035,
            }}
          >
            {renderBlockFaces(block)}
          </motion.g>
        ) : (
          <g key={block.id}>{renderBlockFaces(block)}</g>
        )
      )}
    </>
  );

  if (animated) {
    return (
      <motion.svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        width={size}
        height={size}
        role="img"
        aria-label="ShiftSync"
        className={cn("shrink-0 overflow-visible", className)}
        initial="rest"
        whileHover="hover"
      >
        {svgContent}
      </motion.svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label="ShiftSync"
      className={cn("shrink-0", className)}
    >
      {svgContent}
    </svg>
  );
}
