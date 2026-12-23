import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";

import { ShiftSyncIcon } from "@/components/brand/ShiftSyncIcon";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
      <div className="mx-auto flex max-w-md flex-col items-center">
        <ShiftSyncIcon size={44} variant="tile" className="mb-6 rounded-xl" />
        <p className="text-xs font-semibold uppercase tracking-widest text-primary tabular-nums">
          Error 404
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Page not found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button asChild>
            <Link href="/">
              <ArrowLeft className="mr-2 size-4" />
              Back to Home
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/docs">
              <BookOpen className="mr-2 size-4" />
              Documentation
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
