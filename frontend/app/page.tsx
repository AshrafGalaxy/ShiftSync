"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Menu,
  X,
  Play,
  Sparkles,
  XCircle,
  ShieldCheck,
  Layers,
  CalendarRange
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";

// New premium landing components

import { ShiftSyncIcon } from "@/components/brand/ShiftSyncIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { GrainOverlay }     from "@/components/landing/GrainOverlay";
import { PremiumButton }      from "@/components/landing/PremiumButton";
import { MorphingTimetable } from "@/components/landing/MorphingTimetable";
import { BentoFeatures }    from "@/components/landing/BentoFeatures";
import { StickyShowcase }   from "@/components/landing/StickyShowcase";
import { GrainFooter }      from "@/components/landing/GrainFooter";
import { PremiumLink }      from "@/components/landing/PremiumLink";
import { PremiumLiveStats } from "@/components/landing/PremiumLiveStats";
import { IntelligenceEngine } from "@/components/landing/IntelligenceEngine";

const NAV_LINKS = [
  { name: "Features",     href: "#features" },
  { name: "How It Works", href: "#how-it-works" },
  { name: "Highlights",   href: "#highlights" },
  { name: "FAQ",          href: "#faq" },
] as const;

// ─── Typewriter phrases ───────────────────────────────────────────────────────
const typewriterPhrases = [
  "Instantly.",
  "Conflict-Free.",
  "Intelligently.",
  "Automatically.",
];

// ─── Capabilities Marquee ───────────────────────────────────────────────────
function Marquee() {
  const capabilities = [
    "Hard Conflict Prevention", "Room Capacity & Tag Routing", "Contiguous Lab Blocks",
    "Faculty Shift Boundaries", "Per-Day Lunch Isolation", "IIS Conflict Diagnostics",
    "Ghost-Room Overflow Fallback", "Row-Level Tenant Security", "Excel / PDF / iCal Export",
    "Google OAuth Calendar Sync",
  ];
  const doubled = [...capabilities, ...capabilities];

  return (
    <div className="mt-28 py-12 border-y border-border relative">
      <div className="text-center mb-8">
        <p className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">
          Built-In Scheduling Capabilities
        </p>
      </div>
      <div
        className="marquee-container overflow-hidden relative"
        style={{ maskImage: "linear-gradient(to right, transparent, black 15%, black 85%, transparent)" }}
      >
        <div className="animate-marquee gap-4">
          {doubled.map((item, idx) => (
            <div
              key={idx}
              className="mx-2 px-4 py-2 rounded-full bg-card border border-border text-sm text-muted-foreground flex-shrink-0 whitespace-nowrap hover:border-foreground/30 hover:text-foreground hover:bg-accent transition-colors cursor-default"
            >
              {item}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


// ─── Comparison Table ─────────────────────────────────────────────────────────
function ComparisonTable() {
  const rows = [
    {
      title: "Generation Engine",
      desc: "How the schedule is actually built.",
      shiftsync: { text: "CP-SAT AI Solver", icon: <Sparkles className="w-3.5 h-3.5 mr-1.5 shrink-0" /> },
      sheets: "Manual Formulas",
      manual: "Human Guesswork"
    },
    {
      title: "Conflict Detection",
      desc: "Flagging overlapping rooms and professors.",
      shiftsync: { text: "Real-time automated", icon: <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 shrink-0" /> },
      sheets: "Formula-based",
      manual: "Post-creation checks"
    },
    {
      title: "Smart Room Assignment",
      desc: "Routing based on capacity and lab equipment.",
      shiftsync: { text: "Auto-routing", icon: <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 shrink-0" /> },
      sheets: "Manual assignment",
      manual: "Manual assignment"
    },
    {
      title: "Continuous Lab Blocks",
      desc: "Ensuring practicals stay contiguous.",
      shiftsync: { text: "Guaranteed Blocks", icon: <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 shrink-0" /> },
      sheets: "Highly error-prone",
      manual: "Easily fragmented"
    },
    {
      title: "Distribution",
      desc: "Getting the schedule to faculty and students.",
      shiftsync: { text: "Calendar Auto-sync", icon: <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 shrink-0" /> },
      sheets: "Share PDF / Link",
      manual: "Print to Noticeboard"
    },
    {
      title: "Generation Time",
      desc: "Time taken from data import to final schedule.",
      shiftsync: { text: "Seconds (benchmarked)", icon: <Sparkles className="w-3.5 h-3.5 mr-1.5 shrink-0" /> },
      sheets: "Days of tweaking",
      manual: "Weeks of planning"
    },
  ];

  return (
    <div id="comparison" className="mt-28 scroll-mt-24 relative">
      <div className="text-center mb-14">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-3xl md:text-5xl font-bold mb-4 tracking-tight text-foreground"
        >
          Why not just use a spreadsheet?
        </motion.h2>
        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto"
        >
          Because manual grids break down as soon as faculty shifts, labs, and room limits interact.
        </motion.p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="max-w-5xl mx-auto rounded-2xl border border-border bg-card overflow-x-auto"
      >
        <div className="min-w-[640px]">
          <div className="grid grid-cols-5 items-center border-b border-border bg-muted/40 px-6 py-4 text-xs font-semibold uppercase tracking-wider">
            <div className="col-span-2 text-muted-foreground">Capabilities</div>
            <div className="text-center text-foreground">ShiftSync</div>
            <div className="text-center text-muted-foreground">Spreadsheets</div>
            <div className="text-center text-muted-foreground">Manual</div>
          </div>

          <div className="divide-y divide-border">
            {rows.map((row, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.04 }}
                className="grid grid-cols-5 items-center px-6 py-4 hover:bg-muted/30 transition-colors"
              >
                <div className="col-span-2 pr-4">
                  <p className="font-medium text-foreground text-sm">{row.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 hidden md:block">{row.desc}</p>
                </div>

                <div className="flex justify-center">
                  <span className="inline-flex items-center font-medium text-primary-foreground bg-primary px-3 py-1.5 rounded-md text-xs whitespace-nowrap">
                    {row.shiftsync.icon}
                    {row.shiftsync.text}
                  </span>
                </div>

                <div className="flex justify-center items-center text-muted-foreground text-xs md:text-sm">
                  <XCircle className="w-3.5 h-3.5 mr-1.5 opacity-60 hidden lg:block shrink-0" />
                  <span>{row.sheets}</span>
                </div>

                <div className="flex justify-center items-center text-muted-foreground text-xs md:text-sm">
                  <XCircle className="w-3.5 h-3.5 mr-1.5 opacity-40 hidden lg:block shrink-0" />
                  <span>{row.manual}</span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Product Highlights (Honest, Verified Architecture) ─────────────────────
function ProductHighlights() {
  const highlights = [
    {
      title: "Feasibility Diagnostics & IIS Cores",
      body: "When constraints collide, ShiftSync extracts the minimal unsatisfiable core (IIS) and surfaces exact faculty, room, or shift bottlenecks instead of returning a blank error.",
      tag: "Solver Engine",
      icon: ShieldCheck,
    },
    {
      title: "Ghost-Room Overflow Fallback",
      body: "If a class lacks a matching room tag or capacity slot, the solver flags it transparently as an overflow TBD slot so you can resolve the shortfall without discarding the rest of the schedule.",
      tag: "Resilience",
      icon: Layers,
    },
    {
      title: "Multi-Format Exports & OAuth Sync",
      body: "Download Excel (.xlsx), printable PDF, or timezone-aware iCal (.ics) files. Faculty and admins can link Google Calendar via OAuth for idempotent schedule syncing, and notifications remain strictly opt-in.",
      tag: "Distribution",
      icon: CalendarRange,
    },
  ];

  return (
    <div id="highlights" className="mt-28 scroll-mt-24">
      <div className="text-center mb-12">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-3xl md:text-4xl font-bold mb-3 tracking-tight text-foreground"
        >
          Engineered for real academic constraints
        </motion.h2>
        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1 }}
          className="text-muted-foreground"
        >
          Verified capabilities built directly into the ShiftSync stack.
        </motion.p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {highlights.map((h, idx) => (
          <motion.div
            key={h.title}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: idx * 0.08, duration: 0.45 }}
            className="bg-card border border-border rounded-xl p-6 hover:border-foreground/25 transition-colors flex flex-col"
          >
            <div className="w-10 h-10 rounded-lg bg-muted border border-border flex items-center justify-center mb-5">
              <h.icon className="w-5 h-5 text-foreground" />
            </div>
            <Badge variant="outline" className="w-fit text-[10px] uppercase tracking-widest mb-3">
              {h.tag}
            </Badge>
            <h3 className="text-base font-semibold text-foreground mb-2">{h.title}</h3>
            <p className="text-muted-foreground text-sm leading-relaxed">{h.body}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─── FAQ ──────────────────────────────────────────────────────────────────────
function FAQ() {
  const faqs = [
    {
      question: "How does the CP-SAT solver work?",
      answer:
        "ShiftSync models your faculty shifts, room capacities, room tags, lab blocks, and lunch windows as hard constraints in Google OR-Tools CP-SAT, returning a conflict-free assignment when feasible.",
    },
    {
      question: "What does a Ghost Room mean?",
      answer:
        "If no physical room matches a workload's required capacity or tag at an available slot, the solver assigns it to a ghost room (TBD overflow slot) highlighted in amber instead of failing the entire timetable.",
    },
    {
      question: "What happens when a schedule is infeasible?",
      answer:
        "ShiftSync runs conflict diagnostics to extract the minimal unsatisfiable core (IIS), pointing to the exact faculty, room, or shift rule causing the deadlock so you can adjust and re-run.",
    },
    {
      question: "Can I import existing institutional data?",
      answer:
        "Yes. Upload CSV files, paste structured tables, or edit directly in the web forms for faculty, rooms, and workloads. ShiftSync validates required fields and capacities before calling the solver.",
    },
    {
      question: "How is my institution's data isolated?",
      answer:
        "Row-level security policies isolate every institution's records at the database layer, while privileged mutations and solver calls are enforced server-side behind authenticated routes.",
    },
    {
      question: "Which export and calendar sync formats are supported?",
      answer:
        "You can export schedules as Excel (.xlsx), printable PDF, or timezone-aware iCal (.ics) files, and link Google Calendar via OAuth for idempotent sync. Email notifications stay strictly opt-in.",
    },
  ];

  return (
    <div id="faq" className="mt-28 pb-28 scroll-mt-24">
      <div className="text-center mb-12">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-3xl md:text-4xl font-bold tracking-tight text-foreground"
        >
          Frequently asked questions
        </motion.h2>
        <p className="text-muted-foreground mt-3 text-sm md:text-base">
          Key details on solving, data isolation, imports, and exports.
        </p>
      </div>
      <div className="max-w-2xl mx-auto px-4">
        <Accordion
          type="single"
          collapsible
          defaultValue="faq-0"
          className="rounded-xl border border-border bg-card px-6"
        >
          {faqs.map((faq, idx) => (
            <AccordionItem key={faq.question} value={`faq-${idx}`} className="border-border">
              <AccordionTrigger className="text-sm md:text-base font-medium text-foreground hover:no-underline py-5">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground leading-relaxed pb-5">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </div>
  );
}

// ─── Main Landing Page ────────────────────────────────────────────────────────
export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentPhrase, setCurrentPhrase]   = useState(0);

  // §7 — Blur-swap typewriter rotation
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentPhrase((prev) => (prev + 1) % typewriterPhrases.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // §5 — Subtle parallax grid background
  const { scrollY } = useScroll();
  const dotGridY = useTransform(scrollY, [0, 800], [0, -20]);

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">

      {/* §1 Grain Overlay */}
      <GrainOverlay />

      <Toaster position="top-right" richColors />

      {/* ── Navigation ── */}
      <nav className="fixed top-0 w-full border-b border-border bg-background/80 backdrop-blur-md z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
            <ShiftSyncIcon size={32} variant="tile" />
            <span className="font-semibold text-lg tracking-tight text-foreground">
              ShiftSync
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-6 lg:gap-8">
            {NAV_LINKS.map((link) => (
              <PremiumLink key={link.name} href={link.href} className="text-sm font-medium">
                {link.name}
              </PremiumLink>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              href="/login"
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              Sign In
            </Link>
            <Link href="/register">
              <PremiumButton icon={<ArrowRight className="w-3.5 h-3.5" />} className="h-9 px-4 text-sm">
                Get Started
              </PremiumButton>
            </Link>
          </div>

          <div className="flex items-center gap-1 md:hidden">
            <ThemeToggle />
            <Button
              aria-label="Toggle navigation menu"
              variant="ghost"
              size="icon"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden border-t border-border bg-background"
            >
              <div className="px-4 py-4 space-y-1">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.name}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {link.name}
                  </a>
                ))}
                <div className="pt-3 mt-2 space-y-2 border-t border-border">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Sign In
                  </Link>
                  <Link href="/register" onClick={() => setMobileMenuOpen(false)} className="block">
                    <Button className="w-full">
                      Get Started
                    </Button>
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* ── Hero ── */}
      <main className="pt-32 pb-16 sm:pt-40 sm:pb-24 lg:pb-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">

          {/* Subtle neutral dot grid */}
          <motion.div
            style={{ y: dotGridY }}
            aria-hidden
            className="absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] bg-[length:32px_32px] [mask-image:radial-gradient(ellipse_at_top,black_40%,transparent_75%)] -z-10 pointer-events-none"
          />

          {/* Hero content */}
          <div className="text-center max-w-4xl mx-auto mb-16">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="mb-8"
            >
              {/* §4 Scroll entrance + §7 Blur-swap typewriter */}
              <h1 className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-bold tracking-tight mb-6 leading-[1.05] text-foreground">
                Build Perfect Timetables.
                <br />
                <span className="inline-block min-h-[1.2em] relative">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={currentPhrase}
                      initial={{ opacity: 0, filter: "blur(12px)", y: 10 }}
                      animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
                      exit={{ opacity: 0, filter: "blur(12px)", y: -10 }}
                      transition={{ duration: 0.4, ease: "easeInOut" }}
                      className="text-muted-foreground inline-block"
                    >
                      {typewriterPhrases[currentPhrase]}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </h1>
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto mb-10"
            >
              ShiftSync uses Google OR-Tools CP-SAT to generate mathematically optimal,
              constraint-aware weekly timetables for your institution in under 60 seconds.
            </motion.p>

            {/* CTA buttons — §6 Magnetic */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="flex flex-col sm:flex-row gap-4 justify-center mb-16"
            >
              <Link href="/register">
                <PremiumButton icon={<ArrowRight className="w-4 h-4" />}>
                  Generate Your Timetable
                </PremiumButton>
              </Link>

              <a href="#how-it-works">
                <PremiumButton
                  variant="secondary"
                  icon={<Play className="w-4 h-4 fill-current" />}
                >
                  See How It Works
                </PremiumButton>
              </a>
            </motion.div>
          </div>

          {/* §10 Morphing Timetable Demo */}
          <MorphingTimetable />

          {/* Stats */}
          <PremiumLiveStats />

          {/* Marquee */}
          <Marquee />

          {/* §2 Sticky Scroll Showcase */}
          <StickyShowcase />

          {/* §9 Bento Features */}
          <BentoFeatures />

          {/* The Intelligence Engine */}
          <IntelligenceEngine />

          {/* Comparison */}
          <ComparisonTable />

          {/* Honest Product Highlights */}
          <ProductHighlights />

          {/* FAQ */}
          <FAQ />
        </div>
      </main>

      {/* §3 Grain Footer Brand */}
      <GrainFooter />
    </div>
  );
}
