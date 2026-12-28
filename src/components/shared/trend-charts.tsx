"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * Chart tren & ringkasan operasional (token CSS dari globals.css, mendukung Light & Dark mode).
 * Sumber SIMULATOR selalu dijelaskan pada keterangan kartu (PRD).
 */

const dayFmt = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const weekdayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short" });

function dayTick(day: string, shortWeekday = false) {
  const d = new Date(day);
  if (Number.isNaN(d.getTime())) return day;
  return shortWeekday ? weekdayFmt.format(d) : dayFmt.format(d);
}

function fullDay(day: string) {
  const d = new Date(day);
  return Number.isNaN(d.getTime())
    ? day
    : new Intl.DateTimeFormat("id-ID", { dateStyle: "full" }).format(d);
}

const tooltipStyle = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  fontSize: 12,
  color: "var(--ink)",
  boxShadow: "var(--shadow-dialog)",
} as const;

export function ConditionBarChart({
  data,
  height = 220,
}: {
  data: Array<{ day: string; compliant: number; atRisk: number }>;
  height?: number;
}) {
  const useWeekday = data.length <= 7;
  const hasAny = data.some((d) => d.compliant > 0 || d.atRisk > 0);

  if (!hasAny) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center rounded-[12px] bg-surface-muted/60 px-4 text-center"
      >
        <p className="text-sm font-medium text-ink">Belum ada evaluasi kondisi pada periode ini</p>
        <p className="mt-1 text-xs text-ink-muted">
          Grafik akan terisi otomatis saat pembacaan data simulator diproses.
        </p>
      </div>
    );
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
        <BarChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: -20 }} barGap={6}>
          <CartesianGrid stroke="var(--surface-muted)" vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(v) => dayTick(String(v), useWeekday)}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-muted)", opacity: 0.45 }}
            formatter={(value, name) => {
              const v = typeof value === "number" ? value : Number(value ?? 0);
              const label = name === "compliant" ? "Sesuai Standar" : "Perlu Perhatian";
              return [v, label] as [number, string];
            }}
            labelFormatter={(label) => fullDay(String(label))}
            contentStyle={tooltipStyle}
          />
          <Bar
            dataKey="compliant"
            name="compliant"
            fill="var(--chart-1)"
            radius={[6, 6, 2, 2]}
            maxBarSize={20}
            isAnimationActive={false}
          />
          <Bar
            dataKey="atRisk"
            name="atRisk"
            fill="var(--chart-2)"
            radius={[6, 6, 2, 2]}
            maxBarSize={20}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AccessStatusDonutChart({
  sah,
  anomali,
  tidakSah,
}: {
  sah: number;
  anomali: number;
  tidakSah: number;
}) {
  const total = sah + anomali + tidakSah;
  const chartData =
    total > 0
      ? [
          { name: "Sah", value: sah, color: "var(--compliant)" },
          { name: "Anomali", value: anomali, color: "var(--warning)" },
          { name: "Tidak Sah", value: tidakSah, color: "var(--danger)" },
        ].filter((item) => item.value > 0)
      : [{ name: "Belum ada data", value: 1, color: "var(--border)" }];

  return (
    <div className="relative flex size-[168px] shrink-0 items-center justify-center">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={56}
            outerRadius={78}
            paddingAngle={total > 0 && chartData.length > 1 ? 3 : 0}
            stroke="none"
            isAnimationActive={false}
          >
            {chartData.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          {total > 0 && (
            <Tooltip
              formatter={(value, name) => [Number(value ?? 0), String(name)]}
              contentStyle={tooltipStyle}
            />
          )}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] text-ink-muted">Total verifikasi</span>
        <span className="mt-0.5 text-[28px] leading-none font-semibold tracking-tight text-ink tnum">
          {total}
        </span>
      </div>
    </div>
  );
}

export function ConditionTrendChart({
  data,
  height = 240,
}: {
  data: Array<{ day: string; compliant: number; atRisk: number }>;
  height?: number;
}) {
  const hasAny = data.some((d) => d.compliant > 0 || d.atRisk > 0);
  if (!hasAny) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center rounded-[12px] bg-surface-muted/60 px-4 text-center"
      >
        <p className="text-sm font-medium text-ink">Belum ada data evaluasi pada rentang ini</p>
        <p className="mt-1 text-xs text-ink-muted">
          Pilih periode lain atau tunggu pembacaan simulator masuk.
        </p>
      </div>
    );
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
        <BarChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: -20 }} barGap={4}>
          <CartesianGrid stroke="var(--surface-muted)" vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(v) => dayTick(String(v))}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-muted)", opacity: 0.45 }}
            formatter={(value, name) => {
              const v = typeof value === "number" ? value : Number(value ?? 0);
              const label = name === "compliant" ? "Sesuai Standar" : "Perlu Perhatian";
              return [v, label] as [number, string];
            }}
            labelFormatter={(label) => fullDay(String(label))}
            contentStyle={tooltipStyle}
          />
          <Bar
            dataKey="compliant"
            name="compliant"
            fill="var(--chart-1)"
            radius={[6, 6, 2, 2]}
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Bar
            dataKey="atRisk"
            name="atRisk"
            fill="var(--chart-2)"
            radius={[6, 6, 2, 2]}
            maxBarSize={24}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HandoffTrendChart({
  data,
  height = 240,
}: {
  data: Array<{ day: string; dicatat: number; dikonfirmasi: number }>;
  height?: number;
}) {
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
        <AreaChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: -18 }}>
          <defs>
            <linearGradient id="dicatatFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="dikonfirmasiFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--compliant)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--compliant)" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--surface-muted)" vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(v) => dayTick(String(v))}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            axisLine={{ stroke: "var(--border)" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value, name) => {
              const v = typeof value === "number" ? value : Number(value ?? 0);
              const label = name === "dicatat" ? "Diajukan (Menunggu)" : "Dikonfirmasi";
              return [v, label] as [number, string];
            }}
            labelFormatter={(label) => fullDay(String(label))}
            contentStyle={tooltipStyle}
          />
          <Area
            type="monotone"
            dataKey="dicatat"
            name="dicatat"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#dicatatFill)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="dikonfirmasi"
            name="dikonfirmasi"
            stroke="var(--compliant)"
            strokeWidth={2}
            fill="url(#dikonfirmasiFill)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
