"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ShiftSyncWordmark } from "@/components/brand/ShiftSyncIcon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ParticleText } from "./ParticleText";
import { PremiumButton } from "./PremiumButton";
import { PremiumLink } from "./PremiumLink";

/**
 * Clean footer featuring particle-only cursor interaction over a neutral
 * theme background and a full sitemap covering verified live routes.
 */
export function GrainFooter() {
  return (
    <footer className="mt-0 border-t border-border bg-background overflow-hidden relative">
      {/* ── Clean particle brand stage (cursor effect on particles only) ── */}
      <div className="relative py-20 px-4 sm:px-6 lg:px-8 flex flex-col items-center justify-center text-center overflow-hidden bg-background">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="relative w-full flex flex-col items-center"
        >
          <div className="w-full mb-4">
            <ParticleText text="ShiftSync" />
          </div>

          <p className="text-muted-foreground text-base md:text-lg font-medium tracking-tight max-w-xl mx-auto mb-8">
            Deterministic scheduling infrastructure for modern educational institutions.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.15 }}
          className="flex flex-col sm:flex-row items-center gap-3 relative z-20"
        >
          <Link href="/register">
            <PremiumButton icon={<ArrowRight className="w-4 h-4" />}>
              Start Building Now
            </PremiumButton>
          </Link>
          <Link href="/login">
            <PremiumButton variant="secondary">
              Sign in to Dashboard
            </PremiumButton>
          </Link>
        </motion.div>
      </div>

      {/* ── Full sitemap grid (verified live routes only) ── */}
      <div className="relative z-20 px-4 sm:px-6 lg:px-8 pb-12">
        <div className="max-w-7xl mx-auto rounded-2xl bg-card border border-border p-8 sm:p-10 lg:p-12 relative overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-8 lg:gap-10">
            <div className="col-span-2">
              <div className="mb-5">
                <ShiftSyncWordmark
                  iconSize={36}
                  variant="tile"
                  labelClassName="text-xl text-foreground"
                />
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
                Constraint-aware academic timetable generation powered by mathematical optimization instead of manual spreadsheets.
              </p>
            </div>

            <div>
              <p className="font-semibold mb-4 text-xs text-muted-foreground uppercase tracking-wider">
                Product
              </p>
              <ul className="space-y-2.5 text-sm">
                <li><PremiumLink href="#capabilities">Built-In Rules</PremiumLink></li>
                <li><PremiumLink href="#how-it-works">How It Works</PremiumLink></li>
                <li><PremiumLink href="#features">Features</PremiumLink></li>
                <li><PremiumLink href="#intelligence-engine">Solver Engine</PremiumLink></li>
                <li><PremiumLink href="#highlights">Highlights</PremiumLink></li>
              </ul>
            </div>

            <div>
              <p className="font-semibold mb-4 text-xs text-muted-foreground uppercase tracking-wider">
                Explore
              </p>
              <ul className="space-y-2.5 text-sm">
                <li><PremiumLink href="#comparison">Comparison</PremiumLink></li>
                <li><PremiumLink href="#faq">FAQ</PremiumLink></li>
                <li><PremiumLink href="/docs">Documentation</PremiumLink></li>
              </ul>
            </div>

            <div>
              <p className="font-semibold mb-4 text-xs text-muted-foreground uppercase tracking-wider">
                Account
              </p>
              <ul className="space-y-2.5 text-sm">
                <li><PremiumLink href="/login">Sign In</PremiumLink></li>
                <li><PremiumLink href="/register">Create Account</PremiumLink></li>
                <li><PremiumLink href="/dashboard">Dashboard</PremiumLink></li>
              </ul>
            </div>

            <div>
              <p className="font-semibold mb-4 text-xs text-muted-foreground uppercase tracking-wider">
                Legal &amp; Trust
              </p>
              <ul className="space-y-2.5 text-sm">
                <li><PremiumLink href="/terms">Terms of Service</PremiumLink></li>
                <li><PremiumLink href="/privacy">Privacy Policy</PremiumLink></li>
                <li><PremiumLink href="/sitemap.xml">XML Sitemap</PremiumLink></li>
                <li><PremiumLink href="/.well-known/security.txt">Security Policy</PremiumLink></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-muted-foreground text-xs">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <p>© 2026 ShiftSync. All rights reserved.</p>
              <Link href="/terms" className="transition-colors hover:text-foreground">
                Terms
              </Link>
              <Link href="/privacy" className="transition-colors hover:text-foreground">
                Privacy
              </Link>
              <Link href="/sitemap.xml" className="transition-colors hover:text-foreground">
                Sitemap
              </Link>
            </div>
            <p>
              Powered by{" "}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="font-medium text-foreground/85 underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-primary/60 cursor-help rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    Google OR-Tools CP-SAT
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="top"
                  sideOffset={8}
                  className="max-w-xs flex-col items-start gap-1 px-3 py-2 text-left leading-relaxed text-wrap"
                >
                  <span className="font-semibold">Google OR-Tools</span>
                  <span className="opacity-85">
                    An open-source optimization suite by Google. ShiftSync uses its
                    CP-SAT solver to compute conflict-free timetables.
                  </span>
                </TooltipContent>
              </Tooltip>
              .
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
