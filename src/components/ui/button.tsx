"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-yellow-400 text-zinc-950 font-semibold hover:bg-yellow-300 active:bg-yellow-500 shadow-sm shadow-yellow-950/30 border border-yellow-300/60",
      secondary:
        "bg-zinc-800/90 text-zinc-100 hover:bg-zinc-700/90 border border-zinc-700/70",
      outline:
        "bg-transparent text-zinc-200 hover:bg-zinc-800/70 border border-zinc-700/80",
      ghost:
        "bg-transparent text-zinc-300 hover:bg-zinc-800/70 hover:text-zinc-100 border border-transparent",
      danger:
        "bg-rose-600/90 text-white hover:bg-rose-500 border border-rose-500/40",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "h-9 px-3 text-xs rounded-lg gap-1.5",
      md: "h-10 px-4 text-sm rounded-lg gap-2",
      lg: "h-11 px-5 text-sm rounded-xl gap-2",
      icon: "h-11 w-11 md:h-9 md:w-9 rounded-lg justify-center",
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/70 disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);

Button.displayName = "Button";
