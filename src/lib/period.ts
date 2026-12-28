/**
 * Periode pembacaan/kejadian (REKOMENDASI-FITUR §4.1/§4.2) — konstanta
 * murni yang dipakai bersama oleh Server Component (halaman) dan Client
 * Component (pemilih periode), supaya tampilan dan query memakai periode
 * yang sama.
 */

export const DEFAULT_PERIOD_HOURS = 24;

export const PERIOD_OPTIONS = [
  { value: "24", label: "24 jam" },
  { value: "168", label: "7 hari" },
  { value: "720", label: "30 hari" },
] as const;

export function normalizePeriodHours(raw: string | undefined): number {
  const found = PERIOD_OPTIONS.find((o) => o.value === raw);
  return found ? Number(found.value) : DEFAULT_PERIOD_HOURS;
}
