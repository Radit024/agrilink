"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PrintReportButton } from "@/components/shared/print-report-button";
import { cn } from "@/lib/utils";

const PERIOD_OPTIONS = [
  { value: "7", label: "7 Hari" },
  { value: "14", label: "14 Hari" },
  { value: "30", label: "30 Hari" },
] as const;

const EXPORT_TYPES = [
  { tipe: "batch", label: "CSV Batch" },
  { tipe: "evaluasi", label: "CSV Evaluasi" },
  { tipe: "audit", label: "Unduh CSV Audit", primary: true },
] as const;

export function ReportFilters({
  periodDays,
  batchId,
  batches,
}: {
  periodDays: number;
  batchId: string | null;
  batches: Array<{ id: string; batchCode: string }>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value && value !== "ALL") next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const exportQuery = new URLSearchParams();
  exportQuery.set("periode", String(periodDays));
  if (batchId) exportQuery.set("batch", batchId);

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Periode laporan"
          className="inline-flex items-center gap-1 rounded-[12px] bg-surface-muted p-1"
        >
          {PERIOD_OPTIONS.map((o) => {
            const active = Number(o.value) === periodDays;
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={active}
                onClick={() => setParam("periode", o.value)}
                className={cn(
                  "min-h-9 rounded-[8px] px-3 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-card text-ink border border-border"
                    : "text-ink-muted hover:text-ink border border-transparent",
                )}
              >
                {o.label}
              </button>
            );
          })}
        </div>

        <Select value={batchId ?? "ALL"} onValueChange={(v) => setParam("batch", v ?? "ALL")}>
          <SelectTrigger
            id="filter-batch"
            aria-label="Filter batch laporan"
            className="h-10 w-56 rounded-full border-border bg-card px-3.5 text-xs"
            size="sm"
          >
            <SelectValue>
              {batches.find((b) => b.id === batchId)?.batchCode ?? "Semua batch"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua batch</SelectItem>
            {batches.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.batchCode}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <PrintReportButton />
        {EXPORT_TYPES.map((e) => (
          <a
            key={e.tipe}
            href={`/api/laporan/export?tipe=${e.tipe}&${exportQuery.toString()}`}
            className={buttonVariants({
              variant: "primary" in e && e.primary ? "default" : "outline",
              size: "sm",
              className: "h-10 gap-1.5 rounded-full px-4 text-xs font-medium",
            })}
          >
            <Download aria-hidden className="size-3.5" />
            {e.label}
          </a>
        ))}
      </div>
    </div>
  );
}
