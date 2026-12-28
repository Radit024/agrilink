"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle } from "lucide-react";
import { SourceBadge } from "@/components/status/status-badges";
import { formatDateTime, formatPPMDisplay } from "@/components/shared/handoff-timeline";

/**
 * Grafik kondisi berbasis profil (REKOMENDASI-FITUR §4.1):
 * - satu grafik per parameter numerik aktif pada snapshot profil,
 *   satuan terpisah (suhu ≠ kelembapan pada satu skala),
 * - garis batas min/max dari snapshot profil (konsisten dengan
 *   mesin evaluasi condition-policy),
 * - penanda pembacaan di luar batas; BUKAN status AT_RISK/COMPLIANT
 *   (status memperhitungkan toleransi durasi),
 * - tanpa connectNulls: nilai kosong jeda, dan interval melewati
 *   batas stale profil ditandai abu-abu.
 */

const PARAM_COLORS: Record<string, string> = {
  TEMPERATURE: "var(--brand)",
  HUMIDITY: "var(--info)",
  SHOCK_LEVEL: "var(--warning)",
  DOOR_OPEN_DURATION: "var(--danger)",
};

const PARAM_LABELS: Record<string, string> = {
  TEMPERATURE: "Suhu",
  HUMIDITY: "Kelembapan",
  SHOCK_LEVEL: "Guncangan",
  DOOR_OPEN_DURATION: "Durasi pintu terbuka",
};

export interface ProfileConditionRule {
  code: string;
  unit: string;
  required: boolean;
  minPPM: number | null;
  maxPPM: number | null;
  toleranceSeconds: number | null;
  severity: string;
}

export interface ProfileConditionReading {
  readAt: string;
  deviceHealth: string;
  scenario: string | null;
  values: Array<{ code: string; unit: string; valuePPM: string | null }>;
}

export interface ProfileConditionChartsSeries {
  batchId: string;
  periodHours: number;
  staleAfterSeconds: number;
  rules: ProfileConditionRule[];
  readings: ProfileConditionReading[];
}

interface Point {
  label: string;
  full: string;
  value: number | null;
  inBounds: boolean | null;
  deviceHealth: string;
  scenario: string | null;
}

const timeFmt = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
});
const dayTimeFmt = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const valueFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

function toDisplayValue(ppm: string | number | null): number | null {
  if (ppm === null || ppm === undefined) return null;
  const n = typeof ppm === "string" ? Number(ppm) : ppm;
  return Number.isFinite(n) ? n / 1_000_000 : null;
}

function boundaryValue(ppm: number | null): number | null {
  return ppm === null ? null : ppm / 1_000_000;
}

export function ProfileConditionCharts({ series }: { series: ProfileConditionChartsSeries }) {
  const activeRules = series.rules.filter((r) =>
    series.readings.some((rd) => rd.values.some((v) => v.code === r.code)),
  );

  if (series.readings.length === 0 || activeRules.length === 0) {
    return (
      <div className="rounded-lg bg-surface-muted px-3 py-6 text-center text-sm text-ink-muted">
        Belum ada pembacaan numerik dari SIMULATOR pada periode ini. Grafik muncul setelah simulator
        mengirim pembacaan parameter profil.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <SourceBadge source="SIMULATOR" />
        <span>
          {series.readings.length} pembacaan dalam {series.periodHours} jam terakhir · batas stale
          profil {Math.round(series.staleAfterSeconds / 60)} menit
        </span>
      </div>

      {activeRules.map((rule) => (
        <ParameterChart key={rule.code} rule={rule} series={series} />
      ))}
    </div>
  );
}

function ParameterChart({
  rule,
  series,
}: {
  rule: ProfileConditionRule;
  series: ProfileConditionChartsSeries;
}) {
  const color = PARAM_COLORS[rule.code] ?? "var(--brand)";
  const useDay = series.periodHours > 48;
  const seenLabels = new Map<string, number>();

  const points: Point[] = series.readings.map((r) => {
    const m = r.values.find((v) => v.code === rule.code) ?? null;
    const value = toDisplayValue(m?.valuePPM ?? null);
    const raw = typeof r.readAt === "string" ? new Date(r.readAt) : r.readAt;
    let label = Number.isNaN(raw.getTime())
      ? String(r.readAt)
      : (useDay ? dayTimeFmt : timeFmt).format(raw);
    const dup = seenLabels.get(label);
    if (dup !== undefined) {
      seenLabels.set(label, dup + 1);
      label = `${label}·${dup + 1}`;
    } else {
      seenLabels.set(label, 0);
    }
    const min = boundaryValue(rule.minPPM);
    const max = boundaryValue(rule.maxPPM);
    const inBounds =
      value === null || (min === null && max === null)
        ? null
        : (min === null || value >= min) && (max === null || value <= max);
    return {
      label,
      full: typeof r.readAt === "string" ? r.readAt : raw.toISOString(),
      value,
      inBounds,
      deviceHealth: r.deviceHealth,
      scenario: r.scenario,
    };
  });

  const min = boundaryValue(rule.minPPM);
  const max = boundaryValue(rule.maxPPM);
  const outOfBoundsCount = points.filter((p) => p.inBounds === false).length;
  const lastPoint = points[points.length - 1];

  // interval melewati batas stale profil → area abu-abu penanda jeda data
  const staleGapBands: Array<{ from: string; to: string; hours: number }> = [];
  for (let i = 1; i < series.readings.length; i++) {
    const prev = new Date(series.readings[i - 1].readAt).getTime();
    const cur = new Date(series.readings[i].readAt).getTime();
    const gapSec = (cur - prev) / 1000;
    if (series.staleAfterSeconds > 0 && gapSec > series.staleAfterSeconds) {
      staleGapBands.push({
        from: points[i - 1].label,
        to: points[i].label,
        hours: gapSec / 3600,
      });
    }
  }

  return (
    <div className="rounded-[16px] border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          {PARAM_LABELS[rule.code] ?? rule.code}
          <span className="ml-1.5 text-xs font-normal text-ink-muted">({rule.unit})</span>
          {rule.required ? (
            <span className="ml-1.5 text-xs font-normal text-ink-muted">Wajib</span>
          ) : null}
        </h3>
        <p className="text-xs text-ink-muted">
          {min !== null && max !== null
            ? `Batas ${valueFmt.format(min)}–${valueFmt.format(max)} ${rule.unit}`
            : max !== null
              ? `Maksimum ${valueFmt.format(max)} ${rule.unit}`
              : min !== null
                ? `Minimum ${valueFmt.format(min)} ${rule.unit}`
                : "Konteks (tanpa batas)"}
          {rule.toleranceSeconds
            ? ` · toleransi ${Math.round(rule.toleranceSeconds / 60)} menit`
            : ""}
        </p>
      </div>

      <div className="mt-2 h-[220px]" aria-label={`Grafik ${PARAM_LABELS[rule.code] ?? rule.code}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
          <AreaChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: -14 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              interval="preserveStartEnd"
              minTickGap={56}
              tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
              axisLine={{ stroke: "var(--border)" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={64}
              tickFormatter={(v: number) => valueFmt.format(v)}
            />
            {min !== null && max !== null ? (
              <ReferenceArea
                y1={min}
                y2={max}
                fill="var(--compliant)"
                fillOpacity={0.07}
                stroke="none"
              />
            ) : null}
            {min !== null ? (
              <ReferenceLine
                y={min}
                stroke="var(--warning)"
                strokeDasharray="4 4"
                label={{
                  value: `Min ${valueFmt.format(min)}`,
                  position: "insideBottomLeft",
                  fill: "var(--warning)",
                  fontSize: 10,
                }}
              />
            ) : null}
            {max !== null ? (
              <ReferenceLine
                y={max}
                stroke="var(--warning)"
                strokeDasharray="4 4"
                label={{
                  value: `Maks ${valueFmt.format(max)}`,
                  position: "insideTopLeft",
                  fill: "var(--warning)",
                  fontSize: 10,
                }}
              />
            ) : null}
            {staleGapBands.map((b, i) => (
              <ReferenceArea
                key={`gap-${i}`}
                x1={b.from}
                x2={b.to}
                fill="var(--ink-muted)"
                fillOpacity={0.14}
                stroke="var(--ink-muted)"
                strokeDasharray="2 2"
              />
            ))}
            <Tooltip content={<ParameterTooltip unit={rule.unit} />} />
            <Area
              type="monotone"
              dataKey="value"
              name={PARAM_LABELS[rule.code] ?? rule.code}
              stroke={color}
              strokeWidth={2}
              fill={color}
              fillOpacity={0.12}
              connectNulls={false}
              dot={false}
              activeDot={{ r: 3 }}
              isAnimationActive={false}
            />
            {points.map((p, i) =>
              p.inBounds === false && p.value !== null ? (
                <ReferenceDot
                  key={`oob-${i}`}
                  x={p.label}
                  y={p.value}
                  r={4}
                  fill="var(--danger)"
                  stroke="var(--card)"
                  strokeWidth={1}
                />
              ) : null,
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: color }} />
          {PARAM_LABELS[rule.code] ?? rule.code}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-danger" />
          Di luar batas ({outOfBoundsCount})
        </span>
        {staleGapBands.length > 0 ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block h-2.5 w-5 rounded-sm bg-ink-muted/20 border border-dashed border-ink-muted"
            />
            Jeda melewati batas stale ({staleGapBands.length})
          </span>
        ) : null}
      </div>

      <p className="mt-2 text-[11px] leading-4 text-ink-muted">
        Pembacaan terakhir {lastPoint ? formatDateTime(lastPoint.full) : "–"}
        {lastPoint && lastPoint.value !== null
          ? ` · nilai ${valueFmt.format(lastPoint.value)} ${rule.unit}`
          : " · nilai belum tercatat"}
        {outOfBoundsCount > 0 ? (
          <span className="ml-1 inline-flex items-center gap-1 text-warning">
            <AlertTriangle aria-hidden className="size-3" />
            {outOfBoundsCount} pembacaan di luar batas pada periode ini (status evaluasi
            memperhitungkan toleransi durasi profil).
          </span>
        ) : null}
      </p>
    </div>
  );
}

function ParameterTooltip({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: Array<{ payload: Point }>;
  unit: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0].payload;
  return (
    <div
      className="rounded-lg border border-border px-3 py-2 text-xs shadow-sm"
      style={{ background: "var(--card)", color: "var(--ink)" }}
    >
      <p className="font-medium">{formatDateTime(p.full)}</p>
      <p className="mt-0.5">
        {p.value === null
          ? "Tidak ada nilai"
          : `${valueFmt.format(p.value)} ${unit} · ${
              p.inBounds === false
                ? "di luar batas"
                : p.inBounds === true
                  ? "dalam batas"
                  : "tanpa batas"
            }`}
      </p>
      <p className="mt-0.5 text-ink-muted">
        Perangkat: {p.deviceHealth} · skenario {p.scenario || "NORMAL"}
      </p>
    </div>
  );
}

/** Ringkasan tekstual tabel — pendamping grafik untuk pembacaan teks/audit. */
export function ProfileConditionSummary({ series }: { series: ProfileConditionChartsSeries }) {
  const rows = series.rules
    .filter((r) => series.readings.some((rd) => rd.values.some((v) => v.code === r.code)))
    .map((rule) => {
      const min = boundaryValue(rule.minPPM);
      const max = boundaryValue(rule.maxPPM);
      let lastValue: number | null = null;
      let lastAt: string | null = null;
      let outCount = 0;
      for (const r of series.readings) {
        const m = r.values.find((v) => v.code === rule.code);
        const v = toDisplayValue(m?.valuePPM ?? null);
        if (v !== null) {
          lastValue = v;
          lastAt = r.readAt;
          if ((min !== null && v < min) || (max !== null && v > max)) outCount += 1;
        }
      }
      return { rule, lastValue, lastAt, outCount };
    });

  if (rows.length === 0) return null;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs text-ink">
        <thead className="border-b border-border text-ink-muted">
          <tr>
            <th className="py-2 pr-4 font-normal">Parameter</th>
            <th className="py-2 px-4 font-normal">Batas profil</th>
            <th className="py-2 px-4 font-normal">Nilai terakhir</th>
            <th className="py-2 px-4 font-normal">Waktu pembacaan</th>
            <th className="py-2 pl-4 font-normal">Di luar batas</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.rule.code}>
              <td className="py-2 pr-4 font-medium">
                {PARAM_LABELS[row.rule.code] ?? row.rule.code}{" "}
                <span className="font-normal text-ink-muted">({row.rule.unit})</span>
              </td>
              <td className="py-2 px-4 text-ink-muted">
                {row.rule.minPPM !== null && row.rule.maxPPM !== null
                  ? `${formatPPMDisplay(row.rule.minPPM)}–${formatPPMDisplay(row.rule.maxPPM)}`
                  : "–"}
              </td>
              <td className="py-2 px-4 tnum">
                {row.lastValue !== null
                  ? `${valueFmt.format(row.lastValue)} ${row.rule.unit}`
                  : "Belum tercatat"}
              </td>
              <td className="py-2 px-4 text-ink-muted">
                {row.lastAt ? formatDateTime(row.lastAt) : "–"}
              </td>
              <td className="py-2 pl-4">{row.outCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
