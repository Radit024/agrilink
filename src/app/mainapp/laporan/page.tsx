import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Layers, Link2, Lock } from "lucide-react";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import { getReportMetrics, listBatchOptions } from "@/server/queries/internal";
import { formatDateTime } from "@/components/shared/handoff-timeline";
import { ConditionTrendChart } from "@/components/shared/trend-charts";
import { ReportFilters } from "./report-filters";
import { ChainSyncStatusBadge } from "@/components/status/status-badges";
import { TraceId } from "@/components/status/trace-id";
import { eventText } from "@/lib/log-text";

export const metadata: Metadata = { title: "Laporan Audit" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PERIOD_VALUES = [7, 14, 30] as const;

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const params = await searchParams;
  const periodParam = Number(params.periode);
  const periodDays = PERIOD_VALUES.includes(periodParam as 7 | 14 | 30)
    ? (periodParam as 7 | 14 | 30)
    : 14;
  const batchParam = params.batch;
  const batchId = typeof batchParam === "string" && batchParam ? batchParam : null;

  const db = await getDbAdapter();
  const [m, batchOptions] = await Promise.all([
    getReportMetrics(db, session, periodDays, batchId),
    listBatchOptions(db, session),
  ]);

  const totalVerifications = m.verificationOutcomes.reduce((acc, curr) => acc + curr.count, 0);
  const sahCount = m.verificationOutcomes.find((o) => o.outcome === "SAH")?.count ?? 0;
  const tidakSahCount = m.verificationOutcomes.find((o) => o.outcome === "TIDAK_SAH")?.count ?? 0;
  const anomaliCount = m.verificationOutcomes.find((o) => o.outcome === "ANOMALI")?.count ?? 0;

  const sahPct = totalVerifications > 0 ? Math.round((sahCount / totalVerifications) * 100) : 0;
  const anomaliPct =
    totalVerifications > 0 ? Math.round((anomaliCount / totalVerifications) * 100) : 0;
  const tidakSahPct = totalVerifications > 0 ? Math.max(0, 100 - sahPct - anomaliPct) : 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Toolbar: Period Segmented Control + Batch Filter + Print & CSV */}
      <ReportFilters periodDays={periodDays} batchId={batchId} batches={batchOptions} />

      {/* 4-Cell KPI Strip (FigCraft Laporan Audit) */}
      <section className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Batch Terpantau</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink tnum">
            {m.monitoredBatches}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Dalam cakupan filter aktif</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Tingkat Kepatuhan</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-compliant tnum">
            {m.complianceRate}%
          </p>
          <p className="mt-1 text-xs text-ink-muted">Evaluasi terakhir tersimpan</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Total Verifikasi</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink tnum">
            {totalVerifications}
          </p>
          <p className="mt-1 text-xs text-ink-muted">{periodDays} hari terakhir</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Bukti Audit Digital</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink tnum">
            {m.evidence.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Maksimal 50 referensi terbaru</p>
        </div>
      </section>

      {/* Row 2: Hasil Verifikasi Akses + Jaminan Integritas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="flex flex-col justify-between rounded-[20px] border border-border bg-card p-5 lg:col-span-6">
          <div>
            <h2 className="text-base font-semibold text-ink">Hasil Verifikasi Akses</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Evaluasi kode otorisasi, jadwal operasional titik, dan status batch.
            </p>

            {/* Horizontal Segmented Bar */}
            <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              {totalVerifications > 0 ? (
                <>
                  {sahPct > 0 ? (
                    <div
                      className="h-full bg-compliant transition-all"
                      style={{ width: `${sahPct}%` }}
                    />
                  ) : null}
                  {anomaliPct > 0 ? (
                    <div
                      className="h-full bg-warning transition-all"
                      style={{ width: `${anomaliPct}%` }}
                    />
                  ) : null}
                  {tidakSahPct > 0 ? (
                    <div
                      className="h-full bg-danger transition-all"
                      style={{ width: `${tidakSahPct}%` }}
                    />
                  ) : null}
                </>
              ) : null}
            </div>

            {/* Plain Semantic Breakdown Rows */}
            <dl className="mt-5 divide-y divide-border text-sm">
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-start gap-2.5">
                  <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-compliant" />
                  <div>
                    <dt className="font-medium text-ink">Sah</dt>
                    <dd className="text-xs text-ink-muted">
                      Kode cocok, dalam jadwal, lokasi sesuai
                    </dd>
                  </div>
                </div>
                <span className="font-semibold text-compliant tnum">{sahCount}</span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-start gap-2.5">
                  <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-warning" />
                  <div>
                    <dt className="font-medium text-ink">Anomali</dt>
                    <dd className="text-xs text-ink-muted">
                      Di luar jadwal operasional atau lokasi tidak cocok
                    </dd>
                  </div>
                </div>
                <span className="font-semibold text-warning tnum">{anomaliCount}</span>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-start gap-2.5">
                  <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-danger" />
                  <div>
                    <dt className="font-medium text-ink">Tidak Sah</dt>
                    <dd className="text-xs text-ink-muted">
                      Kode salah atau masa berlaku otorisasi berakhir
                    </dd>
                  </div>
                </div>
                <span className="font-semibold text-danger tnum">{tidakSahCount}</span>
              </div>
            </dl>
          </div>
        </section>

        <section className="rounded-[20px] border border-border bg-card p-5 lg:col-span-6">
          <h2 className="text-base font-semibold text-ink">Prinsip Integritas Sistem</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Batasan dan standar audit yang berlaku pada laporan ini.
          </p>

          <ul className="mt-4 divide-y divide-border text-xs">
            <li className="flex items-start gap-3 py-3.5 first:pt-1">
              <Layers aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
              <div>
                <p className="text-sm font-medium text-ink">Pemisahan Status Kondisi &amp; Data</p>
                <p className="mt-0.5 leading-5 text-ink-muted">
                  Status kondisi (Sesuai Standar / Perlu Perhatian) dipisahkan tegas dari
                  ketersediaan data telemetri agar data tertunda tidak dianggap sesuai standar.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3 py-3.5">
              <Link2 aria-hidden className="mt-0.5 size-4 shrink-0 text-compliant" />
              <div>
                <p className="text-sm font-medium text-ink">Rekonsiliasi Buku Besar Audit</p>
                <p className="mt-0.5 leading-5 text-ink-muted">
                  Pendaftaran batch, serah terima terkonfirmasi, dan akses sah direkonsiliasi
                  terhadap bukti transaksi di jaringan Polygon Amoy.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3 py-3.5 last:pb-0">
              <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
              <div>
                <p className="text-sm font-medium text-ink">Perlindungan Kode Otorisasi</p>
                <p className="mt-0.5 leading-5 text-ink-muted">
                  Kode akses disimpan dengan hashing Argon2id di server dan tidak pernah ditulis ke
                  blockchain maupun halaman QR publik.
                </p>
              </div>
            </li>
          </ul>
        </section>
      </div>

      {/* Row 3: Tren Kepatuhan Kondisi */}
      <section className="rounded-[20px] border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Tren Kepatuhan Kondisi ({periodDays} Hari)
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Evaluasi harian dari sumber data simulator internal
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-compliant" />
              Sesuai Standar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-warning" />
              Perlu Perhatian
            </span>
          </div>
        </div>
        <ConditionTrendChart data={m.trend} height={260} />
      </section>

      {/* Row 4: Referensi Bukti Audit */}
      <section className="rounded-[20px] border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Referensi Bukti Audit</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Catatan transaksi yang merekam integritas perjalanan batch di Polygon Amoy
            </p>
          </div>
          <span className="text-xs text-ink-muted tnum">{m.evidence.length} catatan</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-surface-muted text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <th className="rounded-l-[10px] py-2.5 pl-4 pr-3">Batch</th>
                <th className="px-3 py-2.5">Peristiwa</th>
                <th className="px-3 py-2.5">Waktu</th>
                <th className="px-3 py-2.5">Status Audit</th>
                <th className="rounded-r-[10px] py-2.5 pl-3 pr-4 text-right">Hash Transaksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {m.evidence.length > 0 ? (
                m.evidence.map((ev) => (
                  <tr key={ev.id} className="transition-colors hover:bg-row-highlight">
                    <td className="py-3.5 pl-4 pr-3 font-mono text-xs font-medium text-ink">
                      {ev.batchCode || "-"}
                    </td>
                    <td className="px-3 py-3.5 text-xs font-medium text-ink">
                      {eventText(ev.eventType)}
                    </td>
                    <td className="px-3 py-3.5 text-xs text-ink-muted tnum">
                      {formatDateTime(ev.eventTime)}
                    </td>
                    <td className="px-3 py-3.5">
                      <ChainSyncStatusBadge status={ev.syncStatus} />
                    </td>
                    <td className="py-3.5 pl-3 pr-4 text-right">
                      {ev.txHash ? (
                        <div className="inline-flex justify-end">
                          <TraceId
                            value={ev.txHash}
                            isTx={true}
                            label="Hash transaksi audit"
                            className="max-w-[180px]"
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-ink-muted">Menunggu antrean</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-ink-muted">
                    Belum ada referensi bukti audit pada periode ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
