import { cookies } from "next/headers";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import { getReportExportDataset, type ReportExportType } from "@/server/queries/internal";
import { buildCsv } from "@/lib/csv";

/**
 * Ekspor CSV laporan (REKOMENDASI-FITUR §4.4). Otorisasi & filter
 * diverifikasi ulang di server: permintaan langsung tanpa sesi ditolak,
 * dan filter hanya berlaku dalam cakupan organisasi pengguna.
 */

export const runtime = "nodejs";

const EXPORT_TYPES: ReportExportType[] = ["batch", "evaluasi", "audit"];

export async function GET(request: Request) {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) {
    return new Response("Sesi tidak valid", { status: 401 });
  }

  const url = new URL(request.url);
  const tipe = url.searchParams.get("tipe");
  if (!tipe || !EXPORT_TYPES.includes(tipe as ReportExportType)) {
    return new Response("Tipe ekspor tidak valid", { status: 400 });
  }
  const daysParam = Number(url.searchParams.get("periode") ?? "14");
  const days = Number.isFinite(daysParam) ? Math.min(Math.max(daysParam, 1), 90) : 14;
  const batchId = url.searchParams.get("batch") || null;

  const db = await getDbAdapter();
  const dataset = await getReportExportDataset(db, session, {
    type: tipe as ReportExportType,
    days,
    batchId,
    mode: url.searchParams.get("mode"),
    distribution: url.searchParams.get("distribution"),
    condition: url.searchParams.get("condition"),
    dataQuality: url.searchParams.get("dataQuality"),
    q: url.searchParams.get("q"),
  });
  if (!dataset) {
    return new Response("Data tidak ditemukan dalam cakupan organisasi Anda", { status: 404 });
  }

  const now = new Date();
  const exportedAt = now.toISOString();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const filterSummary = [
    `periode=${dataset.appliedFilters.periodDays} hari`,
    batchId ? `batch=${batchId}` : "batch=semua dalam cakupan",
    tipe === "batch" && url.searchParams.get("mode")
      ? `mode=${url.searchParams.get("mode")}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");

  const csv = buildCsv(
    [
      "Agrichain — ekspor laporan ketertelusuran (data dari simulator)",
      `Tipe ekspor: ${tipe}`,
      `Waktu ekspor: ${exportedAt} (zona waktu server: ${timezone})`,
      `Filter aktif: ${filterSummary}`,
      "Status pencatatan blockchain: Menunggu konfirmasi, Tercatat, atau Gagal",
      "Catatan: status kondisi adalah evaluasi atas data tercatat — bukan bukti kondisi fisik produk atau sertifikasi halal.",
    ],
    dataset.columns,
    dataset.rows,
  );

  const stamp = now.toISOString().slice(0, 10);
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="agrichain-${tipe}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
