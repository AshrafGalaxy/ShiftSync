"use client";

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { MasterTimetableView } from "@/components/MasterTimetableView";

export default function MasterTimetablePage() {
    return (
        <Suspense
            fallback={
                <div className="h-[60vh] flex flex-col items-center justify-center text-slate-500">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 opacity-50 text-blue-600" />
                    Initializing Matrix Renderer...
                </div>
            }
        >
            <MasterTimetableView />
        </Suspense>
    );
}
