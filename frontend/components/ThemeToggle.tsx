"use client";

import * as React from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const HOLD_DELAY_MS = 2000;

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [holding, setHolding] = React.useState(false);
  const holdTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = React.useRef(false);

  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const clearHoldTimer = React.useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHolding(false);
  }, []);

  React.useEffect(() => clearHoldTimer, [clearHoldTimer]);

  const toggleTheme = React.useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);

  if (!mounted) {
    return (
      <Button variant="ghost" size="icon" className="size-8" aria-label="Toggle theme">
        <span className="sr-only">Toggle theme</span>
      </Button>
    );
  }

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          title="Click to toggle theme · Hold 2s for Light / Dark / System"
          aria-label="Toggle theme (hold 2 seconds for theme menu)"
          className={cn(
            "relative size-8 transition-transform duration-150",
            holding && "scale-95 ring-2 ring-primary/40"
          )}
          onPointerDown={(e) => {
            // Prevent Radix trigger from opening immediately on click
            if (e.pointerType === "mouse" && e.button !== 0) return;
            e.preventDefault();
            longPressTriggeredRef.current = false;
            clearHoldTimer();
            setHolding(true);
            holdTimerRef.current = setTimeout(() => {
              holdTimerRef.current = null;
              longPressTriggeredRef.current = true;
              setHolding(false);
              setMenuOpen(true);
            }, HOLD_DELAY_MS);
          }}
          onPointerUp={clearHoldTimer}
          onPointerLeave={clearHoldTimer}
          onPointerCancel={clearHoldTimer}
          onClick={(e) => {
            e.preventDefault();
            if (longPressTriggeredRef.current) {
              longPressTriggeredRef.current = false;
              return;
            }
            toggleTheme();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleTheme();
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              setMenuOpen(true);
            }
          }}
        >
          <Sun className="size-4 scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
          <Moon className="absolute size-4 scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="min-w-36">
        <DropdownMenuItem onClick={() => setTheme("light")} className="justify-between">
          <span className="flex items-center gap-2">
            <Sun className="size-3.5" />
            Light
          </span>
          {theme === "light" && <Check className="size-3.5 text-primary" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("dark")} className="justify-between">
          <span className="flex items-center gap-2">
            <Moon className="size-3.5" />
            Dark
          </span>
          {theme === "dark" && <Check className="size-3.5 text-primary" />}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme("system")} className="justify-between">
          <span className="flex items-center gap-2">
            <Monitor className="size-3.5" />
            System
          </span>
          {theme === "system" && <Check className="size-3.5 text-primary" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
