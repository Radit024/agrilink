import type { ImgHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * Logo resmi Agrilink menggunakan file public/logo.svg.
 */
export function BrandLogo({
  size,
  className,
  alt = "Agrilink",
  width,
  height,
  style,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { size?: number }) {
  const dim = size ?? 36;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.svg"
      alt={alt}
      width={width ?? dim}
      height={height ?? dim}
      style={size ? { width: size, height: size, ...style } : style}
      className={cn("shrink-0 object-contain", !size && !className && "size-9", className)}
      {...props}
    />
  );
}

// Alias backward compatibility untuk komponen yang mengimpor HexagonBrandLogo
export const HexagonBrandLogo = BrandLogo;

export function BrandWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={cn("font-semibold tracking-tight text-lg text-ink", className)}>Agrilink</span>
  );
}
