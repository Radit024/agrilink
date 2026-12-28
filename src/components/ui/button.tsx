import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/**
 * Core Button primitive (FigCraft 5 Core Components Spec):
 * - Pill shape (rounded-full) reserved for interactive clickable controls
 * - 6 required states: Default, Hover, Active (scale 0.97), Focus (2px ring + offset), Loading, Disabled
 * - Optical padding when icons are present; >= 40px desktop / >= 44px touch targets
 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 ease-out outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.97] disabled:pointer-events-none disabled:bg-muted disabled:text-ink-tertiary disabled:border-transparent aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-brand-hover active:bg-brand-active",
        outline:
          "border-border bg-card text-ink hover:bg-surface-muted aria-expanded:bg-surface-muted",
        secondary:
          "border-border bg-card text-ink hover:bg-surface-muted aria-expanded:bg-surface-muted",
        ghost: "bg-transparent text-ink hover:bg-surface-muted aria-expanded:bg-surface-muted",
        destructive:
          "bg-destructive text-white hover:opacity-90 dark:text-[#121212] focus-visible:ring-destructive/40",
        "destructive-outline":
          "border-destructive/40 bg-card text-destructive hover:bg-danger-soft",
        link: "rounded-md text-brand underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 gap-2 px-5 has-[>svg:first-child]:pl-3.5 has-[>svg:last-child]:pr-3.5",
        xs: "h-8 gap-1 px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-9 gap-1.5 px-4 text-xs has-[>svg:first-child]:pl-3 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-6 text-sm has-[>svg:first-child]:pl-4",
        xl: "h-12 gap-2 px-6 text-[15px] font-semibold",
        icon: "size-11",
        "icon-xs": "size-8 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-9",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
