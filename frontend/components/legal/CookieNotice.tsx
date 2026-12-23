"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "shiftsync_cookie_notice_ack";

export function CookieNotice() {
  const [dismissed, setDismissed] = useState(false);

  const shouldShow = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return localStorage.getItem(STORAGE_KEY) !== "1";
      } catch {
        return false;
      }
    },
    () => false
  );

  if (!shouldShow || dismissed) return null;

  const handleDismiss = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore storage quota / privacy-mode errors
    }
    setDismissed(true);
  };

  return (
    <aside
      aria-label="Essential storage notice"
      className="fixed bottom-4 left-4 right-4 z-40 max-w-sm rounded-xl border border-border bg-card/95 p-4 shadow-md backdrop-blur-md sm:right-auto"
    >
      <p className="text-xs leading-relaxed text-muted-foreground">
        ShiftSync uses essential cookies for sign-in and local storage for theme and
        layout preferences. No ads or third-party trackers. See our{" "}
        <Link
          href="/privacy"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Privacy Policy
        </Link>
        .
      </p>
      <div className="mt-3 flex justify-end">
        <Button type="button" size="sm" onClick={handleDismiss}>
          Got it
        </Button>
      </div>
    </aside>
  );
}
