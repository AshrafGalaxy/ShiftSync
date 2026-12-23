"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { ShiftSyncIcon } from "@/components/brand/ShiftSyncIcon";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
      <div className="mx-auto flex max-w-md flex-col items-center">
        <ShiftSyncIcon size={44} variant="tile" className="mb-6 rounded-xl" />
        <div className="mb-3 inline-flex size-10 items-center justify-center rounded-full border border-destructive/25 bg-destructive/10 text-destructive">
          <AlertTriangle className="size-5" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          An unexpected error interrupted this page. Try reloading the view or return
          to the homepage.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button type="button" onClick={reset}>
            <RotateCcw className="mr-2 size-4" />
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Back to Home</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
