"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileClock,
  Layers,
  Link2,
  Package,
  Thermometer,
  TimerOff,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logTextList } from "@/lib/log-text";
import { TraceId } from "@/components/status/trace-id";
import { formatDateTime } from "@/components/shared/handoff-timeline";
import type { TimelineEvent, TimelineEventKind } from "@/server/queries/internal";
import { Button } from "@/components/ui/button";

/**
 * Timeline kejadian terpadu (REKOMENDASI-FITUR §4.2): mendaftar,
 * serah-terima diajukan/dikonfirmasi/dibatalkan/kedaluwarsa, perubahan
 * kondisi/kualitas data, dan konfirmasi catatan blockchain. Pengajuan
 * serah-terima tidak ditampilkan sebagai perpindahan selesai. Pembacaan
 * rutin tetap tersedia sebagai data terperinci di tab Kondisi.
 */

const PERIOD_OPTIONS = [
  { value: "24", label: "24 jam" },
  { value: "168", label: "7 hari" },
  { value: "720", label: "30 hari" },
  { value: "all", label: "Semua" },
] as const;

const KIND_META: Record<TimelineEventKind, { label: string; icon: typeof Package; tone: string }> =
  {
    BATCH_REGISTERED: { label: "Pendaftaran", icon: Package, tone: "text-brand" },
    HANDOFF_INITIATED: { label: "Pengajuan serah-terima", icon: Truck, tone: "text-warning" },
    HANDOFF_CONFIRMED: {
      label: "Serah-terima dikonfirmasi",
      icon: CheckCircle2,
      tone: "text-compliant",
    },
    HANDOFF_CANCELLED: { label: "Serah-terima dibatalkan", icon: Ban, tone: "text-ink-muted" },
    HANDOFF_EXPIRED: { label: "Pengajuan kedaluwarsa", icon: TimerOff, tone: "text-ink-muted" },
    CONDITION_CHANGED: { label: "Perubahan kondisi", icon: Thermometer, tone: "text-warning" },
    DATA_QUALITY_CHANGED: { label: "Kualitas data", icon: Layers, tone: "text-warning" },
    CHAIN_CONFIRMATION: { label: "Catatan blockchain", icon: Link2, tone: "text-info" },
  };

const SYNC_LABEL: Record<string, { tone: string; dot: string; label: string }> = {
  PENDING: { tone: "text-warning", dot: "bg-warning", label: "Menunggu konfirmasi" },
  CONFIRMED: { tone: "text-compliant", dot: "bg-compliant", label: "Tercatat" },
  FAILED: { tone: "text-danger", dot: "bg-danger", label: "Gagal sinkron" },
};

export function BatchEventTimeline({
  batchId,
  events,
  period,
}: {
  batchId: string;
  events: TimelineEvent[];
  period: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [activeKinds, setActiveKinds] = useState<TimelineEventKind[]>([]);

  const availableKinds = useMemo(() => {
    const set = new Map<TimelineEventKind, number>();
    for (const e of events) set.set(e.kind, (set.get(e.kind) ?? 0) + 1);
    return Array.from(set.entries());
  }, [events]);

  const visible = useMemo(
    () => (activeKinds.length === 0 ? events : events.filter((e) => activeKinds.includes(e.kind))),
    [events, activeKinds],
  );

  function toggleKind(kind: TimelineEventKind) {
    setActiveKinds((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
  }

  function setPeriod(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === "24") next.delete("periode-kronologi");
    else next.set("periode-kronologi", value);
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Periode kejadian"
          className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5"
        >
          {PERIOD_OPTIONS.map((o) => {
            const active =
              o.value === period ||
              (o.value === "24" &&
                period === "24" &&
                !params.get("periode-kronologi") &&
                o.value === period);
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={active}
                onClick={() => setPeriod(o.value)}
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

        {availableKinds.length > 1 ? (
          <div
            role="group"
            aria-label="Filter jenis kejadian"
            className="flex flex-wrap items-center gap-1.5"
          >
            {availableKinds.map(([kind, count]) => {
              const active = activeKinds.includes(kind);
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleKind(kind)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-brand/30 bg-brand-soft text-brand"
                      : "border-border bg-card text-ink-muted hover:text-ink",
                  )}
                >
                  {KIND_META[kind].label}
                  <span className="tnum opacity-70">{count}</span>
                </button>
              );
            })}
            {activeKinds.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-[11px] text-ink-muted"
                onClick={() => setActiveKinds([])}
              >
                Reset filter
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-ink-muted">
          Tidak ada kejadian yang sesuai filter pada periode ini.
        </p>
      ) : (
        <ol className="relative space-y-0" aria-label="Timeline kejadian batch">
          {visible.map((e, i) => {
            const meta = KIND_META[e.kind];
            const Icon = meta.icon;
            const sync = e.chainEvidence
              ? (SYNC_LABEL[e.chainEvidence.syncStatus] ?? {
                  tone: "text-ink-muted",
                  dot: "bg-ink-muted",
                  label: e.chainEvidence.syncStatus,
                })
              : null;
            return (
              <li key={e.id} className="relative flex gap-3 pb-6 last:pb-0">
                {i < visible.length - 1 ? (
                  <span
                    aria-hidden
                    className="absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-px bg-border"
                  />
                ) : null}
                <span
                  aria-hidden
                  className={cn(
                    "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card",
                    meta.tone,
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="text-sm font-semibold text-ink">{e.title}</p>
                    <time className="shrink-0 text-xs text-ink-muted tnum">
                      {formatDateTime(e.occurredAt)}
                    </time>
                  </div>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                    {meta.label}
                    {e.actor ? ` · ${e.actor}` : ""}
                  </p>
                  {e.description ? (
                    <p className="mt-1 text-xs leading-4 text-ink-muted">{e.description}</p>
                  ) : null}
                  {e.alerts && e.alerts.length > 0 ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs leading-4 text-warning">
                      <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                      {logTextList(e.alerts)}
                    </p>
                  ) : null}
                  {e.chainEvidence ? (
                    <div className="mt-2 rounded-[12px] border border-border bg-surface-muted p-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 text-xs font-medium",
                            sync?.tone,
                          )}
                        >
                          <span aria-hidden className={cn("size-1.5 rounded-full", sync?.dot)} />
                          {sync?.label ?? e.chainEvidence.syncStatus}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                          <Clock aria-hidden className="size-3" />
                          Dicatat {formatDateTime(e.chainEvidence.recordedAt)}
                        </span>
                        {e.chainEvidence.receiptConfirmedAt ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                            <FileClock aria-hidden className="size-3" />
                            Dikonfirmasi {formatDateTime(e.chainEvidence.receiptConfirmedAt)}
                          </span>
                        ) : null}
                      </div>
                      {e.chainEvidence.txHash ? (
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <span className="text-[11px] text-ink-muted">Tx:</span>
                          <TraceId
                            value={e.chainEvidence.txHash}
                            isTx={true}
                            label="Hash transaksi"
                          />
                        </div>
                      ) : (
                        <p className="mt-1 text-[11px] text-ink-muted">
                          Belum ada hash transaksi, catatan belum dikonfirmasi on-chain.
                        </p>
                      )}
                    </div>
                  ) : null}
                  {e.kind === "BATCH_REGISTERED" ? null : e.kind.startsWith("HANDOFF") ? (
                    <Link
                      href="/mainapp/serah-terima"
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand underline-offset-2 hover:underline"
                    >
                      <ClipboardList aria-hidden className="size-3.5" />
                      Kelola di halaman Serah-terima
                    </Link>
                  ) : (
                    <Link
                      href={`/mainapp/batch/${batchId}?tab=kondisi`}
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand underline-offset-2 hover:underline"
                    >
                      <Thermometer aria-hidden className="size-3.5" />
                      Lihat data kondisi rinci
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
