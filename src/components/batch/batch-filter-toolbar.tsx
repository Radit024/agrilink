"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, Search, SlidersHorizontal, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BatchFilters } from "@/components/batch/batch-filters";
import { cn } from "@/lib/utils";

type QuickTabKey = "all" | "at_risk" | "in_dist" | "registered" | "done";

const QUICK_TABS: Array<{ key: QuickTabKey; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "at_risk", label: "Perlu Perhatian" },
  { key: "in_dist", label: "Distribusi" },
  { key: "registered", label: "Menunggu" },
  { key: "done", label: "Selesai" },
];

/**
 * Toolbar Daftar Batch sesuai kontrak desain FigCraft:
 * kotak pencarian 44px, segmented quick filter tabs, tombol filter lanjutan,
 * ekspor CSV, dan slot tombol utama Daftarkan Batch.
 */
export function BatchFilterToolbar({ registerSlot }: { registerSlot?: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [openAdvanced, setOpenAdvanced] = useState(false);

  const exportQuery = new URLSearchParams(params.toString());
  exportQuery.delete("page");

  const activeCondition = params.get("condition");
  const activeDistribution = params.get("distribution");
  const activeMode = params.get("mode");
  const activeDataQuality = params.get("dataQuality");
  const hasAdvanced = Boolean(activeMode || activeDataQuality);

  const activeQuickTab: QuickTabKey =
    activeCondition === "AT_RISK"
      ? "at_risk"
      : activeDistribution === "DALAM_DISTRIBUSI"
        ? "in_dist"
        : activeDistribution === "DIDAFTARKAN"
          ? "registered"
          : activeDistribution === "SELESAI"
            ? "done"
            : "all";

  function applyQuickTab(key: QuickTabKey) {
    const next = new URLSearchParams(params.toString());
    next.delete("condition");
    next.delete("distribution");
    if (key === "at_risk") next.set("condition", "AT_RISK");
    if (key === "in_dist") next.set("distribution", "DALAM_DISTRIBUSI");
    if (key === "registered") next.set("distribution", "DIDAFTARKAN");
    if (key === "done") next.set("distribution", "SELESAI");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function handleSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = (e.currentTarget.elements.namedItem("q") as HTMLInputElement).value.trim();
    const next = new URLSearchParams(params.toString());
    if (q) next.set("q", q);
    else next.delete("q");
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Kiri: Pencarian + Segmented Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            />
            <Input
              name="q"
              type="search"
              defaultValue={params.get("q") ?? ""}
              placeholder="Cari kode batch atau produk..."
              aria-label="Cari kode batch atau produk"
              className="h-11 rounded-[12px] bg-card pl-10 pr-3"
            />
          </form>

          <div
            role="tablist"
            aria-label="Filter cepat status batch"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[12px] bg-surface-muted p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {QUICK_TABS.map((tab) => {
              const active = activeQuickTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => applyQuickTab(tab.key)}
                  className={cn(
                    "min-h-9 shrink-0 rounded-[8px] px-3 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-card text-ink border border-border"
                      : "text-ink-muted hover:text-ink border border-transparent",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Kanan: Filter lanjutan + Unduh CSV + Primary CTA */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={openAdvanced}
            onClick={() => setOpenAdvanced((v) => !v)}
            className={cn(
              "h-10 rounded-full px-4 text-xs font-medium",
              (openAdvanced || hasAdvanced) && "border-brand text-brand",
            )}
          >
            <SlidersHorizontal aria-hidden className="size-3.5" />
            <span>Filter</span>
          </Button>

          <a
            href={`/api/laporan/export?tipe=batch&${exportQuery.toString()}`}
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "h-10 rounded-full px-4 text-xs font-medium",
            })}
          >
            <Download aria-hidden className="size-3.5" />
            <span>Unduh CSV</span>
          </a>

          {registerSlot}
        </div>
      </div>

      {openAdvanced ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-ink-muted">Filter lanjutan</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 text-xs text-ink-muted hover:text-ink"
              onClick={() => setOpenAdvanced(false)}
            >
              <X aria-hidden className="size-3.5" />
              Tutup
            </Button>
          </div>
          <BatchFilters />
        </div>
      ) : null}
    </div>
  );
}
