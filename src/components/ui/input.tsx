import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

/**
 * Core Input primitive (FigCraft Spec):
 * - Boxed input, 44-48px height, 12px radius
 * - 1.5px border (#79747E light / #A0A0A0 dark) meeting >= 3:1 WCAG non-text contrast
 * - >= 16px on mobile to prevent iOS auto-zoom
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-[12px] border-[1.5px] border-input bg-card px-3.5 py-2 text-base text-ink transition-colors duration-150 ease-out outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink placeholder:text-ink-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-tertiary aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 md:text-sm",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
