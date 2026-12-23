"use client";

import Link from "next/link";
import { ShiftSyncIcon } from "@/components/brand/ShiftSyncIcon";

import { ThemeToggle } from "@/components/ThemeToggle";

interface AuthShellProps {
  readonly headline: string;
  readonly description: string;
  readonly highlights: readonly {
    readonly title: string;
    readonly description: string;
  }[];
  readonly children: React.ReactNode;
}

export function AuthShell({ headline, description, highlights, children }: AuthShellProps) {
  return (
    <div className="bg-background text-foreground grid h-dvh min-h-[640px] lg:grid-cols-2">
      {/* Left brand panel (Studio Admin auth/v2 style) */}
      <div className="hidden p-2 lg:flex">
        <div className="bg-primary text-primary-foreground dark:bg-card dark:text-foreground dark:border dark:border-border flex w-full flex-col justify-between rounded-3xl p-10">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <ShiftSyncIcon size={36} variant="tile" className="ring-1 ring-white/15 dark:ring-border rounded-lg" />
              <span className="text-lg font-semibold tracking-tight">ShiftSync</span>
            </Link>
          </div>

          <div className="max-w-md space-y-6">
            <div className="space-y-3">
              <h2 className="text-3xl leading-tight font-semibold tracking-tight">{headline}</h2>
              <p className="text-primary-foreground/75 dark:text-muted-foreground text-sm leading-relaxed">{description}</p>
            </div>

            <div className="space-y-4 border-t border-current/15 dark:border-border pt-6">
              {highlights.map((item) => (
                <div key={item.title} className="space-y-0.5">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="text-primary-foreground/70 dark:text-muted-foreground text-xs leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="text-primary-foreground/60 dark:text-muted-foreground flex items-center justify-between text-xs">
            <span>ShiftSync Scheduling Platform</span>
            <span className="font-mono dark:text-primary">CP-SAT</span>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="relative flex flex-col justify-center p-6 sm:p-10">
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-[380px] space-y-6">
          <Link href="/" className="inline-flex items-center gap-2 lg:hidden">
            <ShiftSyncIcon size={32} variant="tile" />
            <span className="text-base font-semibold tracking-tight">ShiftSync</span>
          </Link>

          {children}
        </div>
      </div>
    </div>
  );
}
