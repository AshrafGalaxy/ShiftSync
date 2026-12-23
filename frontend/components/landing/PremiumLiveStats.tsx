"use client";

import React, { useEffect } from "react";
import { useMotionValue, useSpring, useInView } from "framer-motion";

function TickerNumber({ value }: { value: number }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-100px" });
  
  const motionValue = useMotionValue(0);
  const springValue = useSpring(motionValue, {
    damping: 60,
    stiffness: 100,
  });

  useEffect(() => {
    if (isInView) {
      motionValue.set(value);
    }
  }, [isInView, value, motionValue]);

  useEffect(() => {
    return springValue.on("change", (latest) => {
      if (ref.current) {
        ref.current.textContent = Intl.NumberFormat("en-US").format(Math.floor(latest));
      }
    });
  }, [springValue]);

  return <span ref={ref}>0</span>;
}

export function PremiumLiveStats() {
  const stats = [
    { label: "Hard Constraint Families",  value: 9,  suffix: ""  },
    { label: "Benchmarked Faculty Scale", value: 40, suffix: ""  },
    { label: "40-Faculty Solve Time",     value: 12, suffix: "s" },
    { label: "Measured Optimality Gap",   value: 0,  suffix: "%" },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-border rounded-xl overflow-hidden mt-20 border border-border">
      {stats.map((stat, idx) => (
        <div
          key={idx}
          className="relative bg-card p-7 flex flex-col justify-center transition-colors hover:bg-muted/40 group"
        >
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-1.5 h-1.5 rounded-full bg-foreground/40 group-hover:bg-foreground transition-colors" />
            <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">{stat.label}</p>
          </div>
          <div className="text-4xl font-semibold text-foreground font-sans tracking-tight tabular-nums flex items-baseline gap-1">
            <TickerNumber value={stat.value} />
            <span className="text-xl font-medium text-muted-foreground font-sans">{stat.suffix}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
