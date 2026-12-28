"use client";

import { useState } from "react";
import { KeyRound, MapPin, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ManagePointDialog } from "./manage-point-dialog";
import type { DistributionPointItem } from "@/server/queries/internal";

const weekdayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function weekdayLabel(weekday: number): string {
  return weekdayNames[weekday] ?? String(weekday);
}

interface BatchOption {
  id: string;
  batchCode: string;
}

interface DistributionPointsTableProps {
  points: DistributionPointItem[];
  batches: BatchOption[];
}

export function DistributionPointsTable({ points, batches }: DistributionPointsTableProps) {
  const [selectedPoint, setSelectedPoint] = useState<DistributionPointItem | null>(null);

  if (points.length === 0) {
    return (
      <div className="rounded-[14px] border border-border bg-surface-muted px-4 py-12 text-center text-sm text-ink-muted">
        Belum ada titik distribusi terdaftar. Klik Tambah Titik untuk membuat lokasi baru.
      </div>
    );
  }

  return (
    <>
      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {points.map((p) => {
          const scheduleSummary =
            p.schedules.length > 0
              ? p.schedules.map((s) => `${weekdayLabel(s.weekday)} ${s.start}-${s.end}`).join(", ")
              : "Belum diatur";
          return (
            <article
              key={p.id}
              className="space-y-2.5 rounded-[16px] border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                    <MapPin aria-hidden className="size-3.5 shrink-0 text-brand" />
                    <span className="truncate">{p.publicName}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">{p.orgName}</p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${
                    p.isActive ? "text-compliant" : "text-danger"
                  }`}
                >
                  <span aria-hidden className="size-1.5 rounded-full bg-current" />
                  {p.isActive ? "Aktif" : "Non-aktif"}
                </span>
              </div>
              <p className="text-xs text-ink-muted">Jadwal: {scheduleSummary}</p>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                <span className="text-ink-muted">
                  {p.activeAccessCodesCount} kode aktif · {p.assignedUserNames.length} petugas
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedPoint(p)}
                  className="h-9 rounded-full px-3.5 text-xs"
                >
                  <Settings aria-hidden className="size-3.5" />
                  Kelola
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-surface-muted text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              <th className="rounded-l-[10px] py-2.5 pl-3 pr-2">Titik &amp; Jadwal</th>
              <th className="px-2 py-2.5">Petugas &amp; Kode</th>
              <th className="px-2 py-2.5">Status</th>
              <th className="rounded-r-[10px] py-2.5 pl-2 pr-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {points.map((p) => {
              const scheduleSummary =
                p.schedules.length > 0
                  ? p.schedules
                      .map((s) => `${weekdayLabel(s.weekday)} ${s.start}-${s.end}`)
                      .join(", ")
                  : "Jadwal belum diatur";

              return (
                <tr key={p.id} className="transition-colors hover:bg-row-highlight">
                  <td className="py-3.5 pl-3 pr-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                      <MapPin aria-hidden className="size-3.5 shrink-0 text-brand" />
                      <span className="max-w-[190px] truncate">{p.publicName}</span>
                    </div>
                    <p
                      className="mt-0.5 max-w-[210px] truncate pl-5 text-[11px] text-ink-muted"
                      title={`${p.orgName} · ${scheduleSummary}`}
                    >
                      {p.orgName} · {scheduleSummary}
                    </p>
                  </td>
                  <td className="px-2 py-3.5 text-xs">
                    <p className="max-w-[140px] truncate font-medium text-ink">
                      {p.assignedUserNames.length > 0
                        ? p.assignedUserNames.join(", ")
                        : "Belum ada petugas"}
                    </p>
                    <p
                      className={`mt-0.5 inline-flex items-center gap-1 text-[11px] ${
                        p.activeAccessCodesCount > 0
                          ? "font-medium text-compliant"
                          : "text-ink-muted"
                      }`}
                    >
                      <KeyRound aria-hidden className="size-3" />
                      {p.activeAccessCodesCount} kode aktif
                    </p>
                  </td>
                  <td className="px-2 py-3.5 text-xs whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        p.isActive ? "text-compliant" : "text-danger"
                      }`}
                    >
                      <span aria-hidden className="size-1.5 rounded-full bg-current" />
                      {p.isActive ? "Aktif" : "Non-aktif"}
                    </span>
                  </td>
                  <td className="py-3.5 pl-2 pr-3 text-right whitespace-nowrap">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedPoint(p)}
                      className="h-9 rounded-full px-3 text-xs"
                    >
                      <Settings aria-hidden className="size-3.5" />
                      Kelola
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selectedPoint ? (
        <ManagePointDialog
          point={selectedPoint}
          batches={batches}
          open={!!selectedPoint}
          onOpenChange={(isOpen) => {
            if (!isOpen) setSelectedPoint(null);
          }}
        />
      ) : null}
    </>
  );
}
