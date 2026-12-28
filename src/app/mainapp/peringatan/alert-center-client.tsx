"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatePanel } from "@/components/shared/state-panel";
import { formatDateTime } from "@/components/shared/handoff-timeline";
import { uiUpdateAlertFollowup } from "@/server/actions/ui-actions";
import type {
  AlertCenterItem,
  AlertCategory,
  AlertFollowupStatus,
  AlertUrgency,
} from "@/server/queries/alerts";
import { parameterLabel } from "@/components/shared/compliance-card";
import { logText } from "@/lib/log-text";

const CATEGORY_LABEL: Record<AlertCategory, string> = {
  AT_RISK: "Kondisi Perlu Perhatian",
  DATA_UNAVAILABLE: "Data Tertunda",
  OPERATIONAL: "Peringatan Operasional",
};

const URGENCY_META: Record<AlertUrgency, { label: string; tone: string; icon: typeof Info }> = {
  KRITIS: { label: "Kritis", tone: "text-danger", icon: ShieldAlert },
  SERIUS: { label: "Serius", tone: "text-warning", icon: AlertTriangle },
  INFO: { label: "Informasional", tone: "text-info", icon: Info },
};

const STATUS_META: Record<AlertFollowupStatus, { label: string; dot: string; tone: string }> = {
  BARU: { label: "Baru", dot: "bg-warning", tone: "text-warning" },
  DITINJAU: { label: "Ditinjau", dot: "bg-brand", tone: "text-brand" },
  SELESAI: { label: "Selesai", dot: "bg-compliant", tone: "text-compliant" },
};

function followupLabel(status: string): string {
  return STATUS_META[status as AlertFollowupStatus]?.label ?? status;
}

export function operationalAlertLabel(code: string): string {
  return logText(code);
}

export function alertTitle(item: AlertCenterItem): string {
  if (item.category === "OPERATIONAL") return operationalAlertLabel(item.alertKey);
  return logText(item.title);
}

export function AlertCenterClient({
  items,
  counts,
  batchOptions,
  periodDays,
  filters,
}: {
  items: AlertCenterItem[];
  counts: { total: number; baru: number; ditinjau: number; selesai: number; open: number };
  batchOptions: Array<{ id: string; batchCode: string }>;
  periodDays: number;
  filters: {
    batchId: string | null;
    category: AlertCategory | null;
    urgency: AlertUrgency | null;
    status: AlertFollowupStatus | null;
  };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [detail, setDetail] = useState<AlertCenterItem | null>(null);
  const [note, setNote] = useState("");
  const [actionBusy, setActionBusy] = useState<AlertFollowupStatus | null>(null);

  function setParam(key: string, value: string | null) {
    const params = new URLSearchParams(window.location.search);
    if (value && value !== "ALL") params.set(key, value);
    else params.delete(key);
    const qs = params.toString();
    router.push(qs ? `/mainapp/peringatan?${qs}` : "/mainapp/peringatan", { scroll: false });
  }

  function applyStatus(item: AlertCenterItem, status: AlertFollowupStatus) {
    setActionBusy(status);
    startTransition(async () => {
      try {
        const res = await uiUpdateAlertFollowup(
          {
            batchId: item.batchId,
            category: item.category,
            alertKey: item.alertKey,
            parameterCode: item.parameterCode || undefined,
            note: note.trim() || undefined,
          },
          status,
        );
        if (res.ok) {
          toast.success(
            status === "SELESAI"
              ? "Peringatan ditandai selesai. Evaluasi kondisi batch tidak berubah."
              : status === "DITINJAU"
                ? "Peringatan ditandai sedang ditinjau."
                : "Peringatan dibuka kembali.",
          );
          setDetail(null);
          setNote("");
          router.refresh();
        } else {
          toast.error(res.error);
        }
      } catch {
        toast.error("Perubahan status belum dapat disimpan. Periksa koneksi lalu coba lagi.");
      } finally {
        setActionBusy(null);
      }
    });
  }

  const detailStatus = detail ? (detail.status ?? "BARU") : "BARU";

  const statusTabs: Array<{ value: string; label: string; count: number }> = [
    { value: "ALL", label: "Semua", count: counts.total },
    { value: "BARU", label: "Baru", count: counts.baru },
    { value: "DITINJAU", label: "Ditinjau", count: counts.ditinjau },
    { value: "SELESAI", label: "Selesai", count: counts.selesai },
  ];

  return (
    <div className="space-y-6">
      {/* Segmented Status Tabs + Secondary Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter status penanganan peringatan"
          className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[12px] bg-surface-muted p-1"
        >
          {statusTabs.map((tab) => {
            const active = (filters.status ?? "ALL") === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setParam("status", tab.value)}
                className={cn(
                  "min-h-9 shrink-0 rounded-[8px] px-3 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-card text-ink border border-border"
                    : "text-ink-muted hover:text-ink border border-transparent",
                )}
              >
                {tab.label}
                <span className="ml-1.5 text-[11px] opacity-70 tnum">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            id="filter-alert-batch"
            label="Batch"
            value={filters.batchId ?? "ALL"}
            onChange={(v) => setParam("batch", v)}
            options={batchOptions.map((b) => ({ value: b.id, label: b.batchCode }))}
            allLabel="Semua batch"
          />
          <FilterSelect
            id="filter-alert-category"
            label="Kategori"
            value={filters.category ?? "ALL"}
            onChange={(v) => setParam("kategori", v)}
            options={[
              { value: "AT_RISK", label: "Kondisi Perlu Perhatian" },
              { value: "DATA_UNAVAILABLE", label: "Data Tertunda" },
              { value: "OPERATIONAL", label: "Operasional" },
            ]}
            allLabel="Semua kategori"
          />
          <FilterSelect
            id="filter-alert-urgency"
            label="Urgensi"
            value={filters.urgency ?? "ALL"}
            onChange={(v) => setParam("urgensi", v)}
            options={[
              { value: "KRITIS", label: "Kritis" },
              { value: "SERIUS", label: "Serius" },
              { value: "INFO", label: "Informasional" },
            ]}
            allLabel="Semua urgensi"
          />
          <FilterSelect
            id="filter-alert-period"
            label="Periode"
            value={String(periodDays)}
            onChange={(v) => setParam("periode", v)}
            options={[
              { value: "0", label: "Semua riwayat" },
              { value: "7", label: "7 hari" },
              { value: "14", label: "14 hari" },
              { value: "30", label: "30 hari" },
            ]}
            allLabel="14 hari"
          />
        </div>
      </div>

      {/* Summary Strip */}
      <section className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <CountCell
          label="Baru"
          value={counts.baru}
          tone={counts.baru > 0 ? "text-warning" : "text-ink"}
        />
        <CountCell label="Ditinjau" value={counts.ditinjau} tone="text-brand" />
        <CountCell label="Selesai" value={counts.selesai} tone="text-compliant" />
        <CountCell
          label="Berlanjut di Data"
          value={counts.open}
          tone={counts.open > 0 ? "text-danger" : "text-ink"}
        />
      </section>

      {/* Alert List */}
      {items.length === 0 ? (
        <StatePanel
          state="empty"
          title="Tidak ada peringatan pada filter ini"
          description="Peringatan muncul dari evaluasi kondisi yang memerlukan perhatian, data tertunda, atau peringatan operasional pada periode terpilih."
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {items.map((item) => {
              const urgency = URGENCY_META[item.urgency];
              const UrgencyIcon = urgency.icon;
              const status = item.status ?? "BARU";
              const st = STATUS_META[status];
              return (
                <article
                  key={item.id}
                  className="space-y-3 rounded-[16px] border border-border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/mainapp/batch/${item.batchId}?tab=kondisi`}
                      className="font-mono text-sm font-semibold text-brand hover:underline"
                    >
                      {item.batchCode}
                    </Link>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 text-xs font-medium",
                        st.tone,
                      )}
                    >
                      <span aria-hidden className={cn("size-1.5 rounded-full", st.dot)} />
                      {st.label}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-ink">{alertTitle(item)}</p>
                    <p className="flex items-center gap-2 text-xs text-ink-muted">
                      <span>{CATEGORY_LABEL[item.category]}</span>
                      <span
                        className={cn("inline-flex items-center gap-1 font-medium", urgency.tone)}
                      >
                        <UrgencyIcon aria-hidden className="size-3" />
                        {urgency.label}
                      </span>
                    </p>
                    <p className="text-xs text-ink-muted tnum">
                      Terakhir: {formatDateTime(item.lastAt)}
                    </p>
                  </div>
                  <div className="flex justify-end border-t border-border pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 rounded-full px-3.5 text-xs"
                      onClick={() => {
                        setDetail(item);
                        setNote(item.latestNote ?? "");
                      }}
                    >
                      Tindak Lanjut
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Table Card */}
          <section className="hidden rounded-[20px] border border-border bg-card p-5 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-surface-muted text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    <th className="rounded-l-[10px] py-2.5 pl-4 pr-3">Batch</th>
                    <th className="px-3 py-2.5">Kategori &amp; Urgensi</th>
                    <th className="px-3 py-2.5">Ringkasan</th>
                    <th className="px-3 py-2.5">Kejadian</th>
                    <th className="px-3 py-2.5">Penanganan</th>
                    <th className="rounded-r-[10px] py-2.5 pl-3 pr-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => {
                    const urgency = URGENCY_META[item.urgency];
                    const UrgencyIcon = urgency.icon;
                    const status = item.status ?? "BARU";
                    const st = STATUS_META[status];
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-row-highlight">
                        <td className="py-3.5 pl-4 pr-3">
                          <Link
                            href={`/mainapp/batch/${item.batchId}?tab=kondisi`}
                            className="font-mono text-xs font-semibold text-ink hover:text-brand"
                          >
                            {item.batchCode}
                          </Link>
                        </td>
                        <td className="px-3 py-3.5">
                          <p className="text-xs font-medium text-ink">
                            {CATEGORY_LABEL[item.category]}
                          </p>
                          <p
                            className={cn(
                              "mt-0.5 inline-flex items-center gap-1 text-xs font-medium",
                              urgency.tone,
                            )}
                          >
                            <UrgencyIcon aria-hidden className="size-3" />
                            {urgency.label}
                          </p>
                        </td>
                        <td className="max-w-[300px] px-3 py-3.5 text-xs">
                          <p className="truncate font-medium text-ink" title={alertTitle(item)}>
                            {alertTitle(item)}
                          </p>
                          {item.isOpen ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-danger">
                              <Activity aria-hidden className="size-3" />
                              Masih berlanjut di data terbaru
                            </span>
                          ) : (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ink-muted">
                              <CheckCircle2 aria-hidden className="size-3" />
                              Tidak berlanjut di pembacaan terbaru
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-xs text-ink-muted tnum">
                          <p>Mulai {formatDateTime(item.firstAt)}</p>
                          <p className="mt-0.5 text-[11px]">
                            Terakhir {formatDateTime(item.lastAt)}
                          </p>
                        </td>
                        <td className="px-3 py-3.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 text-xs font-medium",
                              st.tone,
                            )}
                          >
                            <span aria-hidden className={cn("size-1.5 rounded-full", st.dot)} />
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 pr-4 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 rounded-full px-3.5 text-xs"
                            onClick={() => {
                              setDetail(item);
                              setNote(item.latestNote ?? "");
                            }}
                          >
                            Tindak Lanjut
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="mt-4 border-t border-border pt-3 text-xs text-ink-muted">
              Menandai selesai mencatat penanganan petugas dan tidak mengubah hasil evaluasi kondisi
              batch di server. Data kondisi bersumber dari simulator internal.
            </p>
          </section>
        </>
      )}

      {/* Dialog Tindak Lanjut */}
      <Dialog
        open={detail !== null}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[540px]">
          {detail ? (
            <>
              <DialogHeader>
                <DialogTitle>Tindak Lanjut Peringatan</DialogTitle>
                <DialogDescription>
                  {CATEGORY_LABEL[detail.category]} · Batch{" "}
                  <Link
                    href={`/mainapp/batch/${detail.batchId}?tab=kondisi`}
                    className="font-mono font-medium text-brand hover:underline"
                  >
                    {detail.batchCode}
                  </Link>
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <p className="text-sm font-medium text-ink">{alertTitle(detail)}</p>

                <dl className="grid grid-cols-2 gap-3 rounded-[14px] border border-border bg-surface-muted p-3.5 text-xs">
                  <div>
                    <dt className="text-ink-muted">Kejadian Pertama</dt>
                    <dd className="mt-0.5 font-medium text-ink tnum">
                      {formatDateTime(detail.firstAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Kejadian Terakhir</dt>
                    <dd className="mt-0.5 font-medium text-ink tnum">
                      {formatDateTime(detail.lastAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Kondisi Terkini</dt>
                    <dd className="mt-0.5 font-medium text-ink">
                      {detail.latestConditionStatus === "AT_RISK"
                        ? "Perlu Perhatian"
                        : detail.latestConditionStatus === "COMPLIANT"
                          ? "Sesuai Standar"
                          : "Belum Dievaluasi"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Kualitas Data</dt>
                    <dd className="mt-0.5 font-medium text-ink">
                      {detail.latestDataQualityStatus === "DATA_UNAVAILABLE"
                        ? "Data Tertunda"
                        : detail.latestDataQualityStatus === "AVAILABLE"
                          ? "Data Tersedia"
                          : "-"}
                    </dd>
                  </div>
                </dl>

                {detail.reasons.length > 0 ? (
                  <div>
                    <p className="text-xs font-medium text-ink-muted">Alasan Evaluasi</p>
                    <ul className="mt-1 list-inside list-disc text-xs leading-5 text-ink">
                      {detail.reasons.map((r, i) => (
                        <li key={i}>{logText(r)}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="alert-note" className="text-xs font-medium text-ink">
                    Catatan Tindak Lanjut (opsional)
                  </Label>
                  <Textarea
                    id="alert-note"
                    value={note}
                    maxLength={500}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: Petugas distributor menghubungi penyedia unit pendingin pengganti."
                    className="rounded-[12px] border-[1.5px] border-input bg-card"
                  />
                  <p className="text-[11px] text-ink-muted">
                    Menandai selesai hanya mencatat penanganan petugas. Hasil evaluasi kondisi batch
                    tetap ditentukan server dari data tercatat.
                  </p>
                </div>

                {detail.history.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-ink-muted">Riwayat Perubahan Status</p>
                    <ol className="space-y-1.5">
                      {detail.history.map((h) => (
                        <li
                          key={h.id}
                          className="flex items-start gap-2 rounded-[12px] border border-border p-2.5 text-xs"
                        >
                          <Clock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-ink-muted" />
                          <div>
                            <p className="font-medium text-ink">
                              {h.fromStatus ? `${followupLabel(h.fromStatus)} → ` : ""}
                              {followupLabel(h.toStatus)}
                              {h.actorName ? ` · ${h.actorName}` : ""} ·{" "}
                              <span className="font-normal text-ink-muted tnum">
                                {formatDateTime(h.createdAt)}
                              </span>
                            </p>
                            {h.note ? <p className="mt-0.5 text-ink-muted">{h.note}</p> : null}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {detailStatus !== "DITINJAU" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => applyStatus(detail, "DITINJAU")}
                      className="h-10 text-xs"
                    >
                      {actionBusy === "DITINJAU" ? "Menyimpan..." : "Tandai Ditinjau"}
                    </Button>
                  ) : null}
                  {detailStatus !== "SELESAI" ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={pending}
                      onClick={() => applyStatus(detail, "SELESAI")}
                      className="h-10 text-xs"
                    >
                      <CheckCircle2 aria-hidden className="size-3.5" />
                      {actionBusy === "SELESAI" ? "Menyimpan..." : "Tandai Selesai"}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => applyStatus(detail, "BARU")}
                      className="h-10 text-xs"
                    >
                      <RotateCcw aria-hidden className="size-3.5" />
                      Buka Kembali
                    </Button>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setDetail(null)}
                  className="h-10 text-xs"
                >
                  Batal
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CountCell({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="px-5 py-4">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className={cn("mt-1.5 text-2xl font-semibold tracking-tight tnum", tone)}>{value}</p>
    </div>
  );
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  allLabel: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v ?? "ALL")}>
      <SelectTrigger
        id={id}
        aria-label={label}
        className="h-10 w-auto min-w-[132px] rounded-full border-border bg-card px-3.5 text-xs"
        size="sm"
      >
        <SelectValue>{options.find((o) => o.value === value)?.label ?? allLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="ALL">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
