"use client";

import Link from "next/link";
import { Cpu } from "lucide-react";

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
        <div className="bg-primary text-primary-foreground flex w-full flex-col justify-between rounded-3xl p-10">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="bg-primary-foreground/15 flex size-9 items-center justify-center rounded-lg border border-current/15">
                <Cpu className="size-5" />
              </div>
              <span className="text-lg font-semibold tracking-tight">ShiftSync</span>
            </Link>
          </div>

          <div className="max-w-md space-y-6">
            <div className="space-y-3">
              <h2 className="text-3xl leading-tight font-semibold tracking-tight">{headline}</h2>
              <p className="text-primary-foreground/75 text-sm leading-relaxed">{description}</p>
            </div>

            <div className="space-y-4 border-t border-current/15 pt-6">
              {highlights.map((item) => (
                <div key={item.title} className="space-y-0.5">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="text-primary-foreground/70 text-xs leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="text-primary-foreground/60 flex items-center justify-between text-xs">
            <span>ShiftSync Scheduling Platform</span>
            <span className="font-mono">CP-SAT</span>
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
            <div className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
              <Cpu className="size-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">ShiftSync</span>
          </Link>

          {children}
        </div>
      </div>
    </div>
  );
}
