"use client";

import React from "react";
import { motion, HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

interface PremiumButtonProps extends HTMLMotionProps<"button"> {
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
  variant?: "primary" | "secondary";
}

export function PremiumButton({
  children,
  icon,
  className,
  variant = "primary",
  ...props
}: PremiumButtonProps) {
  return (
    <motion.button
      whileHover="hover"
      whileTap={{ scale: 0.98 }}
      className={cn(
        "relative group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors",
        "h-10 px-5 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
        "disabled:pointer-events-none disabled:opacity-50",
        variant === "primary"
          ? "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90"
          : "border border-input bg-background text-foreground shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:hover:bg-input/50",
        className
      )}
      {...props}
    >
      <span>{children}</span>
      {icon && (
        <motion.span
          className="inline-flex shrink-0"
          variants={{
            hover: { x: 3, transition: { duration: 0.2, ease: "easeOut" } },
          }}
        >
          {icon}
        </motion.span>
      )}
    </motion.button>
  );
}
