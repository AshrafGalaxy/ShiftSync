"use client";

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { MasterTimetableView } from "@/components/MasterTimetableView";

export default function MasterTimetablePage() {
  return (
    <Suspense
      fallback={
        <div className="text-muted-foreground flex h-[60vh] flex-col items-center justify-center gap-3 text-sm">
          <Loader2 className="size-6 animate-spin opacity-60" />
          <span>Loading timetable renderer...</span>
        </div>
      }
    >
      <MasterTimetableView />
    </Suspense>
  );
}
