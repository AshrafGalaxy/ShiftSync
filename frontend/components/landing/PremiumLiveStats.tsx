"use client";

import { ShieldCheck, Layers, Cpu, CalendarRange } from "lucide-react";

const PILLARS = [
  {
    icon: ShieldCheck,
    title: "Hard Constraints",
    detail: "Shifts, rooms, lab continuity, fatigue caps & lunch rules",
  },
  {
    icon: Cpu,
    title: "Conflict Diagnostics",
    detail: "Pinpoints the exact rule blocking infeasible timetables",
  },
  {
    icon: Layers,
    title: "Canonical Types",
    detail: "Theory lectures, contiguous Lab blocks & Tutorials",
  },
  {
    icon: CalendarRange,
    title: "Export & Sync",
    detail: "Excel (.xlsx), printable PDF, iCal & Calendar OAuth",
  },
] as const;

export function PremiumLiveStats() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-border rounded-xl overflow-hidden mt-20 border border-border">
      {PILLARS.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.title}
            className="bg-card p-6 flex flex-col justify-start transition-colors hover:bg-muted/40"
          >
            <div className="mb-4 inline-flex size-8 items-center justify-center rounded-lg border border-border bg-accent/60 text-primary">
              <Icon className="size-4" />
            </div>
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              {item.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {item.detail}
            </p>
          </div>
        );
      })}
    </div>
  );
}
