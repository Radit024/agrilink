"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Search, Truck } from "lucide-react";
import type { HandoffListItem } from "@/server/queries/internal";
import { ConfirmHandoffButton, CancelHandoffButton } from "./handoff-dialogs";
import {
  HandoffIntentBadge,
  type HandoffIntentBadgeValue,
} from "@/components/status/status-badges";
import { formatDateTime } from "@/components/shared/handoff-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type View = "incoming" | "pending" | "history" | "all";

export function HandoffList({
  intents,
  actionSlot,
}: {
  intents: HandoffListItem[];
  actionSlot?: ReactNode;
}) {
  const [view, setView] = useState<View>(
    intents.some((item) => item.canConfirm) ? "incoming" : "all",
  );
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const matchesView = (item: HandoffListItem, target: View) =>
    target === "all" ||
    (target === "incoming"
      ? item.canConfirm
      : target === "pending"
        ? item.status === "PENDING"
        : item.status !== "PENDING");

  const views: { value: View; label: string }[] = [
    { value: "incoming", label: "Perlu Diterima" },
    { value: "pending", label: "Menunggu" },
    { value: "history", label: "Selesai" },
    { value: "all", label: "Semua" },
  ];

  const term = query.trim().toLocaleLowerCase("id");
  const rows = intents.filter(
    (item) =>
      matchesView(item, view) &&
      `${item.batchCode} ${item.senderOrgName} ${item.recipientOrgName}`
        .toLocaleLowerCase("id")
        .includes(term),
  );

  return (
    <div className="space-y-6">
      {/* Toolbar: Segmented Tabs + Search + Primary CTA */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div
            role="tablist"
            aria-label="Filter status serah terima"
            className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[12px] bg-surface-muted p-1"
          >
            {views.map((option) => {
              const count = intents.filter((item) => matchesView(item, option.value)).length;
              const active = view === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setView(option.value)}
                  className={cn(
                    "min-h-9 shrink-0 rounded-[8px] px-3 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-card text-ink border border-border"
                      : "text-ink-muted hover:text-ink border border-transparent",
                  )}
                >
                  {option.label}
                  <span className="ml-1.5 text-[11px] opacity-70 tnum">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari batch atau mitra..."
              aria-label="Cari batch atau mitra"
              className="h-11 rounded-[12px] bg-card pl-10"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">{actionSlot}</div>
      </div>

      {/* Empty State */}
      {rows.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-[20px] border border-border bg-card px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface-muted text-ink-muted">
            <Truck aria-hidden className="size-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">
            {query
              ? "Tidak ada kiriman yang cocok"
              : view === "incoming"
                ? "Tidak ada kiriman yang perlu Anda terima"
                : "Belum ada catatan serah terima"}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-ink-muted">
            Pengajuan serah terima antara pabrik, distributor, dan retailer akan muncul di sini
            untuk dikonfirmasi.
          </p>
          <div className="mt-5">
            <Button
              variant="outline"
              size="sm"
              className="h-10 px-4"
              onClick={() => {
                setQuery("");
                setView("all");
              }}
            >
              Lihat Semua Kiriman
            </Button>
          </div>
        </section>
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((item) => (
              <article
                key={item.intentId}
                className="space-y-3 rounded-[16px] border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/mainapp/batch/${item.batchId}`}
                    className="font-mono text-sm font-semibold text-brand hover:underline"
                  >
                    {item.batchCode}
                  </Link>
                  <HandoffIntentBadge value={item.status as HandoffIntentBadgeValue} />
                </div>

                <div className="space-y-1 text-xs">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                    <span>{item.senderOrgName}</span>
                    <ArrowRight aria-hidden className="size-3 text-ink-muted" />
                    <span>{item.recipientOrgName}</span>
                  </p>
                  <p className="text-ink-muted">
                    {item.fromStage === 0 ? "Pabrik" : "Distributor"} ke{" "}
                    {item.toStage === 1 ? "Distributor" : "Retailer"}
                  </p>
                  <p className="text-ink-muted tnum">
                    {item.status === "PENDING"
                      ? `Batas: ${formatDateTime(item.expiresAt)}`
                      : item.confirmedAt
                        ? `Dikonfirmasi: ${formatDateTime(item.confirmedAt)}`
                        : `Diajukan: ${formatDateTime(item.initiatedAt)}`}
                  </p>
                </div>

                {item.canConfirm || item.canCancel ? (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                    {item.canConfirm ? (
                      <ConfirmHandoffButton batchId={item.batchId} batchCode={item.batchCode} />
                    ) : null}
                    {item.canCancel ? <CancelHandoffButton batchId={item.batchId} /> : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>

          {/* Desktop Table Card (FigCraft Serah Terima) */}
          <section className="hidden rounded-[20px] border border-border bg-card p-5 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-surface-muted text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    <th className="rounded-l-[10px] py-2.5 pl-4 pr-3">Batch</th>
                    <th className="px-3 py-2.5">Urutan Serah Terima</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Batas Waktu</th>
                    <th className="rounded-r-[10px] py-2.5 pl-3 pr-4 text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((item) => {
                    const isExpanded = expandedId === item.intentId;
                    return (
                      <tr
                        key={item.intentId}
                        className="align-top transition-colors hover:bg-row-highlight"
                      >
                        <td className="py-3.5 pl-4 pr-3">
                          <Link
                            href={`/mainapp/batch/${item.batchId}`}
                            className="font-mono text-sm font-medium text-ink hover:text-brand"
                          >
                            {item.batchCode}
                          </Link>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : item.intentId)}
                            className="mt-0.5 block text-[11px] font-medium text-brand hover:underline cursor-pointer"
                          >
                            {isExpanded ? "Sembunyikan rincian" : "Rincian petugas & audit"}
                          </button>
                          {isExpanded ? (
                            <dl className="mt-2 space-y-1 text-xs text-ink-muted">
                              <div>
                                <dt className="inline font-medium text-ink">Pengirim: </dt>
                                <dd className="inline">
                                  {item.senderUserName || "Belum tercatat"}
                                </dd>
                              </div>
                              <div>
                                <dt className="inline font-medium text-ink">Penerima: </dt>
                                <dd className="inline">
                                  {item.recipientUserName || "Belum tercatat"}
                                </dd>
                              </div>
                              <div>
                                <dt className="inline font-medium text-ink">Diajukan: </dt>
                                <dd className="inline tnum">{formatDateTime(item.initiatedAt)}</dd>
                              </div>
                              {item.chainTxHash ? (
                                <div>
                                  <a
                                    href={`https://amoy.polygonscan.com/tx/${item.chainTxHash}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-brand hover:underline"
                                  >
                                    Buka di Polygonscan
                                    <ExternalLink aria-hidden className="size-3" />
                                  </a>
                                </div>
                              ) : null}
                            </dl>
                          ) : null}
                        </td>

                        <td className="px-3 py-3.5">
                          <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                            <span>{item.senderOrgName}</span>
                            <ArrowRight aria-hidden className="size-3.5 text-ink-muted" />
                            <span>{item.recipientOrgName}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {item.fromStage === 0 ? "Pabrik" : "Distributor"} ke{" "}
                            {item.toStage === 1 ? "Distributor" : "Retailer"}
                          </p>
                        </td>

                        <td className="px-3 py-3.5">
                          <HandoffIntentBadge value={item.status as HandoffIntentBadgeValue} />
                        </td>

                        <td className="px-3 py-3.5 text-xs text-ink-muted tnum">
                          {item.status === "PENDING"
                            ? formatDateTime(item.expiresAt)
                            : item.confirmedAt
                              ? formatDateTime(item.confirmedAt)
                              : formatDateTime(item.initiatedAt)}
                        </td>

                        <td className="py-3.5 pl-3 pr-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {item.canConfirm ? (
                              <ConfirmHandoffButton
                                batchId={item.batchId}
                                batchCode={item.batchCode}
                              />
                            ) : item.canCancel ? (
                              <CancelHandoffButton batchId={item.batchId} />
                            ) : (
                              <Link
                                href={`/mainapp/batch/${item.batchId}`}
                                className="text-xs font-medium text-brand hover:underline"
                              >
                                Detail Batch ›
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-ink-muted">
              <p role="status" className="tnum">
                Menampilkan {rows.length} dari {intents.length} catatan serah terima
              </p>
              <p>Kustodi baru berpindah setelah penerima melakukan konfirmasi</p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
