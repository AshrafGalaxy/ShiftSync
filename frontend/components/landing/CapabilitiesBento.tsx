"use client";

import { motion } from "framer-motion";

function IsoMiniFrame({ children }: { readonly children: React.ReactNode }) {
  return (
    <div className="mb-4 flex h-24 w-full items-center justify-center rounded-lg border border-border/80 bg-muted/35 overflow-hidden">
      <svg
        viewBox="0 0 120 72"
        className="h-20 w-auto
          [--m-ink:#0D2144] [--m-top:#FFFFFF] [--m-left:#DCE7F6] [--m-right:#A9C0E2]
          [--m-pri:#1B458C] [--m-pri-l:#14356B] [--m-pri-r:#0D244C] [--m-grid:#C6D4EA]
          dark:[--m-ink:#7C9FD6] dark:[--m-top:#223352] dark:[--m-left:#192740] dark:[--m-right:#111C30]
          dark:[--m-pri:#5A8CE0] dark:[--m-pri-l:#3967B8] dark:[--m-pri-r:#224480] dark:[--m-grid:#2D3F5F]"
        fill="none"
        aria-hidden="true"
      >
        {children}
      </svg>
    </div>
  );
}

const CAPABILITIES = [
  {
    title: "Hard Conflict Prevention",
    description: "No double-booked rooms, faculty members, or student batches across active periods.",
    diagram: (
      <g stroke="var(--m-ink)" strokeWidth="0.9" strokeLinejoin="round">
        {/* Left block */}
        <polygon points="24,42 40,50 40,34 24,26" fill="var(--m-left)" />
        <polygon points="40,50 56,42 56,26 40,34" fill="var(--m-right)" />
        <polygon points="24,26 40,18 56,26 40,34" fill="var(--m-top)" />
        {/* Clean gutter gap -> right block */}
        <line x1="60" y1="16" x2="60" y2="56" stroke="var(--m-pri)" strokeWidth="1" strokeDasharray="2.5 2.5" />
        <polygon points="64,42 80,50 80,34 64,26" fill="var(--m-pri-l)" />
        <polygon points="80,50 96,42 96,26 80,34" fill="var(--m-pri-r)" />
        <polygon points="64,26 80,18 96,26 80,34" fill="var(--m-pri)" />
      </g>
    ),
  },
  {
    title: "Room Capacity & Tag Routing",
    description: "Workloads match physical capacities and tags automatically, flagging overflow to Ghost Rooms.",
    diagram: (
      <g strokeLinejoin="round">
        <polygon points="22,42 60,60 98,42 60,24" fill="var(--m-left)" stroke="var(--m-grid)" strokeWidth="0.9" />
        {/* Inner fitted room */}
        <polygon points="40,41 60,51 60,33 40,23" fill="var(--m-pri-l)" stroke="var(--m-ink)" strokeWidth="0.9" />
        <polygon points="60,51 80,41 80,23 60,33" fill="var(--m-pri-r)" stroke="var(--m-ink)" strokeWidth="0.9" />
        <polygon points="40,23 60,13 80,23 60,33" fill="var(--m-pri)" stroke="var(--m-ink)" strokeWidth="0.9" />
        {/* Capacity ticks */}
        <line x1="48" y1="22" x2="60" y2="28" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.65" />
        <line x1="56" y1="18" x2="68" y2="24" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.65" />
      </g>
    ),
  },
  {
    title: "Contiguous Lab Blocks",
    description: "Multi-hour lab sessions stay locked together across consecutive slots without splitting.",
    diagram: (
      <g stroke="var(--m-ink)" strokeWidth="0.9" strokeLinejoin="round">
        <polygon points="24,46 64,64 64,46 24,28" fill="var(--m-pri-l)" />
        <polygon points="64,64 96,48 96,30 64,46" fill="var(--m-pri-r)" />
        <polygon points="24,28 56,12 96,30 64,46" fill="var(--m-pri)" />
        {/* Subtle center seam indicating locked 2-hour span */}
        <line x1="44" y1="37" x2="76" y2="21" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
      </g>
    ),
  },
  {
    title: "Faculty Shift Boundaries",
    description: "Classes respect individual arrival windows, load caps, and blocked availability slots.",
    diagram: (
      <g strokeLinejoin="round">
        <polygon points="18,46 60,64 102,46 60,28" fill="var(--m-left)" stroke="var(--m-grid)" strokeWidth="0.9" />
        {/* Boundary rail */}
        <line x1="34" y1="36" x2="76" y2="18" stroke="var(--m-pri)" strokeWidth="1.8" />
        <circle cx="34" cy="36" r="2.8" fill="var(--m-pri)" />
        <circle cx="76" cy="18" r="2.8" fill="var(--m-pri)" />
        {/* Active shifted slot */}
        <polygon points="40,42 56,50 56,36 40,28" fill="var(--m-pri-l)" stroke="var(--m-ink)" strokeWidth="0.9" />
        <polygon points="56,50 72,42 72,28 56,36" fill="var(--m-pri-r)" stroke="var(--m-ink)" strokeWidth="0.9" />
        <polygon points="40,28 56,20 72,28 56,36" fill="var(--m-pri)" stroke="var(--m-ink)" strokeWidth="0.9" />
      </g>
    ),
  },
  {
    title: "Per-Day Lunch Isolation",
    description: "Dedicated midday lunch breaks stay excluded per day with zero accidental bookings.",
    diagram: (
      <g strokeLinejoin="round">
        <polygon points="18,40 60,58 102,40 60,22" fill="var(--m-top)" stroke="var(--m-grid)" strokeWidth="0.9" />
        {/* Hatched excluded band */}
        <polygon points="35,47 51,54 93,36 77,29" fill="var(--m-left)" stroke="var(--m-pri)" strokeWidth="0.9" strokeDasharray="3 2" />
        <line x1="44" y1="49" x2="76" y2="35" stroke="var(--m-pri)" strokeWidth="0.9" opacity="0.6" />
        <line x1="56" y1="52" x2="88" y2="38" stroke="var(--m-pri)" strokeWidth="0.9" opacity="0.6" />
      </g>
    ),
  },
  {
    title: "Row-Level Tenant Security",
    description: "Every institution runs inside strictly isolated workspace records and role-gated views.",
    diagram: (
      <g stroke="var(--m-ink)" strokeWidth="0.85" strokeLinejoin="round">
        {/* Stacked separated tenant layers */}
        <polygon points="28,50 60,64 92,50 60,36" fill="var(--m-right)" />
        <polygon points="28,39 60,53 92,39 60,25" fill="var(--m-left)" />
        <polygon points="28,28 60,42 92,28 60,14" fill="var(--m-pri)" />
      </g>
    ),
  },
] as const;

export function CapabilitiesBento() {
  return (
    <section className="mt-24 pt-12 border-t border-border">
      <div className="mb-10 text-center max-w-2xl mx-auto">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary mb-2">
          Built-In Capabilities
        </p>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Constraint rules built into every schedule
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CAPABILITIES.map((cap, idx) => (
          <motion.div
            key={cap.title}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ delay: idx * 0.05, duration: 0.4 }}
            className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/35"
          >
            <IsoMiniFrame>{cap.diagram}</IsoMiniFrame>
            <h3 className="text-sm font-semibold tracking-tight text-foreground">
              {cap.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {cap.description}
            </p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
