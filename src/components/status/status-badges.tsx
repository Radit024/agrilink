import type { ReactNode } from "react";
import { AlertTriangle, Check, Clock, ShieldAlert, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Status indicators (FigCraft Design System + Aturan Tanpa Pill Pastel):
 * - ZERO pastel pill backgrounds and ZERO outer borders for non-interactive status labels
 * - Uses a 6px geometric dot or 12-14px crisp vector icon + plain semantic text
 * - Zero endless ping/pulse animations (R-19)
 * - Always pairs icon/shape with human-readable Indonesian text (WCAG AA)
 */

type Tone = "neutral" | "brand" | "info" | "compliant" | "warning" | "danger";

const textToneClasses: Record<Tone, string> = {
  neutral: "text-ink-muted",
  brand: "text-brand",
  info: "text-info",
  compliant: "text-compliant",
  warning: "text-warning",
  danger: "text-danger",
};

export interface StatusBadgeProps {
  tone: Tone;
  children: ReactNode;
  className?: string;
}

export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium leading-4 whitespace-nowrap",
        textToneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ---------- Distribusi ---------- */

export type DistributionBadgeValue = "DIDAFTARKAN" | "DALAM_DISTRIBUSI" | "SELESAI";

const distributionMap: Record<DistributionBadgeValue, { tone: Tone; label: string }> = {
  DIDAFTARKAN: { tone: "neutral", label: "Didaftarkan" },
  DALAM_DISTRIBUSI: { tone: "neutral", label: "Dalam Distribusi" },
  SELESAI: { tone: "neutral", label: "Diterima Retailer" },
};

export function DistributionStatusBadge({ value }: { value: DistributionBadgeValue }) {
  const m = distributionMap[value];
  return (
    <StatusBadge tone={m.tone} className="font-normal text-ink-muted">
      {m.label}
    </StatusBadge>
  );
}

/* ---------- Kondisi ---------- */

export type ConditionBadgeValue = "NOT_EVALUATED" | "COMPLIANT" | "AT_RISK";

const conditionMap: Record<ConditionBadgeValue, { tone: Tone; label: string }> = {
  NOT_EVALUATED: { tone: "neutral", label: "Belum dievaluasi" },
  COMPLIANT: { tone: "compliant", label: "Sesuai Standar" },
  AT_RISK: { tone: "warning", label: "Perlu Perhatian" },
};

export function ConditionStatusBadge({ value }: { value: ConditionBadgeValue }) {
  const m = conditionMap[value];
  return (
    <StatusBadge tone={m.tone} className="font-medium">
      {value === "AT_RISK" ? (
        <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
      ) : value === "COMPLIANT" ? (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-compliant-dot" />
      ) : (
        <Clock aria-hidden="true" className="size-3.5 shrink-0" />
      )}
      {m.label}
    </StatusBadge>
  );
}

/* ---------- Kualitas data ---------- */

export type DataQualityBadgeValue = "AVAILABLE" | "DATA_UNAVAILABLE";

const dataQualityMap: Record<DataQualityBadgeValue, { tone: Tone; label: string }> = {
  AVAILABLE: { tone: "neutral", label: "Data tersedia" },
  DATA_UNAVAILABLE: { tone: "warning", label: "Data tidak tersedia" },
};

export function DataQualityStatusBadge({ value }: { value: DataQualityBadgeValue }) {
  const m = dataQualityMap[value];
  return (
    <StatusBadge tone={m.tone}>
      {value === "DATA_UNAVAILABLE" ? (
        <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
      ) : (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-ink-muted" />
      )}
      {m.label}
    </StatusBadge>
  );
}

/* ---------- Status Audit / Blockchain Sync ---------- */

export type ChainSyncBadgeValue = "CONFIRMED" | "PENDING" | "FAILED";

export function ChainSyncStatusBadge({
  value,
  status,
  className,
}: {
  value?: ChainSyncBadgeValue | string;
  status?: ChainSyncBadgeValue | string;
  className?: string;
}) {
  const v = value ?? status ?? "PENDING";
  if (v === "CONFIRMED") {
    return (
      <StatusBadge tone="brand" className={className}>
        <Check aria-hidden="true" className="size-3.5 shrink-0" />
        Tercatat
      </StatusBadge>
    );
  }
  if (v === "FAILED") {
    return (
      <StatusBadge tone="danger" className={className}>
        <XCircle aria-hidden="true" className="size-3.5 shrink-0" />
        Gagal
      </StatusBadge>
    );
  }
  return (
    <StatusBadge tone="neutral" className={className}>
      <Clock aria-hidden="true" className="size-3.5 shrink-0" />
      Menunggu
    </StatusBadge>
  );
}

/* ---------- Hasil akses (SAH / TIDAK SAH / ANOMALI) ---------- */

export type AccessBadgeValue = "SAH" | "TIDAK_SAH" | "ANOMALI";

const accessMap: Record<AccessBadgeValue, { tone: Tone; label: string; hint: string }> = {
  SAH: { tone: "compliant", label: "Sah", hint: "Kode, jadwal, dan lokasi titik sesuai." },
  TIDAK_SAH: {
    tone: "danger",
    label: "Tidak Sah",
    hint: "Periksa kembali jadwal, titik distribusi, atau hubungi admin.",
  },
  ANOMALI: {
    tone: "warning",
    label: "Anomali",
    hint: "Pemindaian di luar jadwal atau lokasi titik. Tercatat untuk peninjauan admin.",
  },
};

export function AccessResultBadge({ value }: { value: AccessBadgeValue }) {
  const m = accessMap[value];
  return (
    <StatusBadge tone={m.tone} className="font-medium">
      {value === "SAH" ? (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-compliant-dot" />
      ) : value === "ANOMALI" ? (
        <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
      ) : (
        <ShieldAlert aria-hidden="true" className="size-3.5 shrink-0" />
      )}
      {m.label}
    </StatusBadge>
  );
}

export function accessHint(value: AccessBadgeValue): string {
  return accessMap[value].hint;
}

/* ---------- Sumber (Plain muted text metadata, no pastel pill) ---------- */

export function SourceBadge({ source = "Data simulator" }: { source?: string }) {
  const normalized = source.toUpperCase() === "SIMULATOR" ? "Data simulator" : source;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-normal text-ink-muted">
      {normalized}
    </span>
  );
}

/* ---------- Handoff intent status ---------- */

export type HandoffIntentBadgeValue = "PENDING" | "CONFIRMED" | "CANCELLED" | "EXPIRED" | "FAILED";

const handoffMap: Record<HandoffIntentBadgeValue, { tone: Tone; label: string }> = {
  PENDING: { tone: "warning", label: "Menunggu konfirmasi" },
  CONFIRMED: { tone: "compliant", label: "Dikonfirmasi" },
  CANCELLED: { tone: "neutral", label: "Dibatalkan" },
  EXPIRED: { tone: "neutral", label: "Kedaluwarsa" },
  FAILED: { tone: "danger", label: "Gagal sinkronisasi" },
};

export function HandoffIntentBadge({ value }: { value: HandoffIntentBadgeValue }) {
  const m = handoffMap[value];
  return (
    <StatusBadge tone={m.tone}>
      {value === "CONFIRMED" ? (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-compliant-dot" />
      ) : value === "PENDING" ? (
        <Clock aria-hidden="true" className="size-3.5 shrink-0" />
      ) : value === "FAILED" ? (
        <XCircle aria-hidden="true" className="size-3.5 shrink-0" />
      ) : (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-ink-tertiary" />
      )}
      {m.label}
    </StatusBadge>
  );
}

/* ---------- Mode penanganan ---------- */

export function HandlingModeBadge({ mode }: { mode: "COLD_CHAIN" | "NON_COLD_CHAIN" }) {
  return (
    <span className="inline-flex items-center text-xs font-medium text-ink-muted">
      {mode === "COLD_CHAIN" ? "Rantai dingin" : "Non-rantai dingin"}
    </span>
  );
}
