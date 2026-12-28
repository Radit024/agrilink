"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { DEFAULT_PERIOD_HOURS, PERIOD_OPTIONS } from "@/lib/period";

/**
 * Pemilih periode pembacaan (REKOMENDASI-FITUR §4.1): periode disimpan di
 * query URL sehingga server query memfilter periode yang sama dengan
 * yang ditampilkan. Pendekatan arsitektur yang berlaku: otoritatif data
 * tetap pada server, komponen ini hanya mengubah tampilan riwayat.
 */

export function ReadingPeriodSelector({ periodHours }: { periodHours: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function apply(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === String(DEFAULT_PERIOD_HOURS)) next.delete("periode");
    else next.set("periode", value);
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div
      role="group"
      aria-label="Periode pembacaan"
      className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5"
    >
      {PERIOD_OPTIONS.map((o) => {
        const active = Number(o.value) === periodHours;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => apply(o.value)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              active ? "bg-card text-ink shadow-2xs" : "text-ink-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
