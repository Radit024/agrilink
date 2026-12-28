import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronRight,
  Package,
  QrCode,
  Truck,
} from "lucide-react";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDashboardMetrics, listBatches, listCategoryOptions } from "@/server/queries/internal";
import { getDbAdapter } from "@/server/db/adapter";
import { AccessStatusDonutChart, ConditionBarChart } from "@/components/shared/trend-charts";
import {
  ChainSyncStatusBadge,
  ConditionStatusBadge,
  DistributionStatusBadge,
} from "@/components/status/status-badges";
import { RegisterBatchDialog } from "@/components/batch/register-batch-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;

  const params = await searchParams;
  const periodParam = typeof params.periode === "string" ? Number(params.periode) : 7;
  const trendDays = periodParam === 14 ? 14 : 7;

  const db = await getDbAdapter();
  const orgIds = session.memberships.map((m) => m.orgId);

  const [m, allBatches, categories, chainSummary] = await Promise.all([
    getDashboardMetrics(db, session),
    listBatches(db, session, {}),
    listCategoryOptions(db, session),
    orgIds.length > 0
      ? db.query<{ confirmed: number; total: number }>(
          `select
             count(*) filter (where chain_sync_status = 'CONFIRMED')::int as confirmed,
             count(*)::int as total
           from batches
           where org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[])`,
          [orgIds],
        )
      : Promise.resolve([{ confirmed: 0, total: 0 }]),
  ]);

  const canRegister = session.memberships.some(
    (mem) => mem.role === "PRODUCER_ADMIN" || mem.role === "FACTORY_STAFF",
  );

  const totalBatches = allBatches.length;
  const evaluatedCount = m.compliant + m.atRisk;
  const compliancePct =
    evaluatedCount > 0 ? Math.round((m.compliant / evaluatedCount) * 1000) / 10 : 0;
  const complianceDisplay =
    evaluatedCount > 0
      ? `${compliancePct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`
      : "0%";

  const completedBatches = allBatches.filter((b) => b.distributionStatus === "SELESAI").length;
  const confirmedAudit = chainSummary[0]?.confirmed ?? 0;
  const totalAudit = chainSummary[0]?.total ?? 0;
  const pendingAudit = Math.max(0, totalAudit - confirmedAudit);

  const totalAccess = m.sahAttempts + m.tidakSahAttempts + m.anomaliAttempts;
  const pctOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

  const trendSlice = m.conditionTrend.slice(-trendDays);
  const latestBatches = allBatches.slice(0, 5);

  // Empty state (3-Part Formula matching FigCraft "Dashboard: Empty State")
  if (totalBatches === 0) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center rounded-[20px] border border-border bg-card px-6 py-16 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-surface-muted text-brand">
          <Package aria-hidden="true" className="size-7" />
        </div>
        <h2 className="mt-5 text-xl font-semibold text-ink">Belum ada batch yang terdaftar</h2>
        <p className="mt-2 max-w-md text-sm leading-6 text-ink-muted">
          Daftarkan batch pertama untuk memantau kepatuhan data kondisi simulator dan menerbitkan QR
          pelacakan distribusi.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {canRegister ? (
            <RegisterBatchDialog
              categories={categories}
              custodianWallet={session.user.walletAddress}
              triggerLabel="Daftarkan Batch Pertama"
              triggerClassName="h-12 px-6 text-sm"
            />
          ) : (
            <Link
              href="/mainapp/verifikasi"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-brand-hover"
            >
              <QrCode aria-hidden="true" className="size-4" />
              Pindai QR untuk Verifikasi
            </Link>
          )}
        </div>
      </div>
    );
  }

  const compliantBarWidth =
    evaluatedCount > 0 ? Math.round((m.compliant / evaluatedCount) * 100) : 100;
  const atRiskBarWidth = evaluatedCount > 0 ? 100 - compliantBarWidth : 0;

  return (
    <div className="space-y-5">
      {/* ─── Incoming Handoff Action Banner (calm hairline, no pastel pill wall) ─── */}
      {m.pendingIncomingItems && m.pendingIncomingItems.length > 0 && (
        <section
          aria-label="Kiriman masuk menunggu konfirmasi"
          className="flex flex-col items-start justify-between gap-3 rounded-[20px] border border-border bg-card px-5 py-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <Truck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
            <div>
              <p className="text-sm font-semibold text-ink">
                {m.pendingIncomingItems.length} kiriman masuk menunggu konfirmasi penerimaan
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Muatan dari {m.pendingIncomingItems[0].senderOrg} (
                <span className="font-mono text-ink">{m.pendingIncomingItems[0].batchCode}</span>)
                siap dikonfirmasi pada halaman Serah Terima.
              </p>
            </div>
          </div>
          <Link
            href="/mainapp/serah-terima"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-brand px-4 text-xs font-medium text-brand transition-colors hover:bg-brand-soft"
          >
            Konfirmasi Serah Terima
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </Link>
        </section>
      )}

      {/* ═══════════════════════════════════════════════════════════════
          MOBILE DASHBOARD HERO (< lg) — FigCraft "Mobile: Dashboard"
          ═══════════════════════════════════════════════════════════════ */}
      <section className="space-y-4 lg:hidden">
        {/* Hero Metric Card */}
        <div className="rounded-[20px] border border-border bg-card p-5">
          <p className="text-xs font-medium text-ink-muted">Batch Aktif</p>
          <div className="mt-1.5 flex items-baseline gap-3">
            <span className="text-[34px] leading-none font-semibold tracking-tight text-ink tnum">
              {m.activeBatches}
            </span>
            <span className="text-xs text-ink-muted">
              {m.compliant} Sesuai · {m.atRisk} Perlu Perhatian
            </span>
          </div>

          {/* Horizontal Segmented Bar */}
          <div
            className="mt-4 flex h-2 w-full gap-1 overflow-hidden rounded-full bg-surface-muted"
            aria-label={`Kepatuhan ${complianceDisplay}`}
          >
            {compliantBarWidth > 0 && (
              <div
                className="h-full rounded-full bg-compliant-dot"
                style={{ width: `${compliantBarWidth}%` }}
              />
            )}
            {atRiskBarWidth > 0 && (
              <div
                className="h-full rounded-full bg-warning-bar"
                style={{ width: `${atRiskBarWidth}%` }}
              />
            )}
          </div>

          <Link
            href="/mainapp/serah-terima"
            className="mt-3.5 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
          >
            {m.awaitingReception} serah terima menunggu konfirmasi
          </Link>
        </div>

        {/* Side-by-side Mobile Quick CTAs */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/mainapp/verifikasi"
            className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-brand-hover"
          >
            Pindai QR
          </Link>
          {canRegister ? (
            <RegisterBatchDialog
              categories={categories}
              custodianWallet={session.user.walletAddress}
              triggerVariant="outline"
              triggerLabel="Daftarkan Batch"
              showIcon={false}
              triggerClassName="h-11 w-full text-[13px]"
            />
          ) : (
            <Link
              href="/mainapp/batch"
              className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-card px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface-muted"
            >
              Lihat Batch
            </Link>
          )}
        </div>

        {/* Mobile Latest Batch List */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">Batch Terbaru</h2>
            <Link href="/mainapp/batch" className="text-[13px] font-medium text-brand">
              Semua
            </Link>
          </div>
          <div className="divide-y divide-border rounded-[20px] border border-border bg-card px-4">
            {latestBatches.map((b) => (
              <Link
                key={b.id}
                href={`/mainapp/batch/${b.id}`}
                className="flex min-h-[64px] items-center justify-between gap-3 py-3 transition-colors active:opacity-80"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold text-ink">{b.batchCode}</p>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {b.categoryName} ·{" "}
                    {b.custodyStage === 0
                      ? "Pabrik"
                      : b.custodyStage === 1
                        ? "Distributor"
                        : "Retailer"}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <ConditionStatusBadge
                    value={b.conditionStatus as "NOT_EVALUATED" | "COMPLIANT" | "AT_RISK"}
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════
          DESKTOP OPERATIONAL DASHBOARD (lg+) — FigCraft Light & Dark
          ═══════════════════════════════════════════════════════════════ */}
      <div className="hidden space-y-5 lg:block">
        {/* Action Toolbar Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-ink"
            >
              <Calendar className="size-4" />
            </span>
            <div
              role="group"
              aria-label="Rentang periode grafik"
              className="inline-flex h-10 items-center rounded-full border border-border bg-card p-1"
            >
              <Link
                href="/mainapp/dashboard?periode=7"
                aria-current={trendDays === 7 ? "true" : undefined}
                className={cn(
                  "flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors",
                  trendDays === 7 ? "bg-surface-muted text-ink" : "text-ink-muted hover:text-ink",
                )}
              >
                7 hari terakhir
              </Link>
              <Link
                href="/mainapp/dashboard?periode=14"
                aria-current={trendDays === 14 ? "true" : undefined}
                className={cn(
                  "flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors",
                  trendDays === 14 ? "bg-surface-muted text-ink" : "text-ink-muted hover:text-ink",
                )}
              >
                14 hari
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/mainapp/verifikasi"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-[13px] font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <QrCode aria-hidden="true" className="size-4" />
              <span>Verifikasi QR</span>
            </Link>
            {canRegister && (
              <RegisterBatchDialog
                categories={categories}
                custodianWallet={session.user.walletAddress}
              />
            )}
          </div>
        </div>

        {/* Row 1: 4 Equal KPI Cards (1px hairline, rounded-[20px], 1 focused sub-line) */}
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {/* KPI 1: Batch Aktif */}
          <div className="flex min-h-[128px] flex-col justify-between rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-medium text-ink">Batch Aktif</span>
              <Link
                href="/mainapp/batch"
                aria-label="Lihat daftar batch"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted"
              >
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            <div>
              <p className="text-[30px] leading-none font-semibold tracking-tight text-ink tnum">
                {m.activeBatches}
              </p>
              <p className="mt-2 text-xs text-ink-muted">{m.inDistribution} dalam distribusi</p>
            </div>
          </div>

          {/* KPI 2: Kepatuhan Kondisi */}
          <div className="flex min-h-[128px] flex-col justify-between rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-medium text-ink">Kepatuhan Kondisi</span>
              <Link
                href="/mainapp/peringatan"
                aria-label="Lihat pusat peringatan"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted"
              >
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            <div>
              <p className="text-[30px] leading-none font-semibold tracking-tight text-ink tnum">
                {complianceDisplay}
              </p>
              {m.atRisk > 0 ? (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-warning">
                  <AlertTriangle aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>{m.atRisk} perlu perhatian</span>
                </p>
              ) : (
                <p className="mt-2 text-xs text-ink-muted">Sesuai data tercatat</p>
              )}
            </div>
          </div>

          {/* KPI 3: Antrean Serah Terima */}
          <div className="flex min-h-[128px] flex-col justify-between rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-medium text-ink">Antrean Serah Terima</span>
              <Link
                href="/mainapp/serah-terima"
                aria-label="Buka antrean serah terima"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted"
              >
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            <div>
              <p className="text-[30px] leading-none font-semibold tracking-tight text-ink tnum">
                {m.awaitingReception}
              </p>
              <p className="mt-2 text-xs text-ink-muted">Menunggu konfirmasi</p>
            </div>
          </div>

          {/* KPI 4: Catatan Audit */}
          <div className="flex min-h-[128px] flex-col justify-between rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-medium text-ink">Catatan Audit</span>
              <Link
                href="/mainapp/laporan"
                aria-label="Lihat laporan audit"
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted"
              >
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
            <div>
              <p className="text-[30px] leading-none font-semibold tracking-tight text-ink tnum">
                {confirmedAudit}
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-brand">
                <Check aria-hidden="true" className="size-3.5 shrink-0" />
                <span>
                  {pendingAudit === 0 ? "Semua tercatat" : `${pendingAudit} menunggu sinkronisasi`}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Row 2: Evidence Band (Tren Evaluasi Kondisi 8 cols + Status Akses Donut 4 cols) */}
        <div className="grid grid-cols-12 gap-5">
          {/* Card: Tren Evaluasi Kondisi */}
          <section className="col-span-8 flex flex-col justify-between rounded-[20px] border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold text-ink">Tren Evaluasi Kondisi</h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Evaluasi data kondisi tercatat · Sumber simulator
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-ink">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2 rounded-full bg-chart-1" />
                  Sesuai Standar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2 rounded-full bg-chart-2" />
                  Perlu Perhatian
                </span>
              </div>
            </div>

            <div className="mt-4 min-w-0">
              <ConditionBarChart data={trendSlice} height={212} />
            </div>
          </section>

          {/* Card: Status Akses (Donut) */}
          <section className="col-span-4 flex flex-col justify-between rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-ink">Status Akses</h2>
              <Link
                href="/mainapp/verifikasi"
                aria-label="Buka halaman verifikasi QR"
                className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted"
              >
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>

            <div className="my-3 flex items-center justify-between gap-3">
              <ul className="space-y-3 text-xs">
                <li className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-1 size-2 shrink-0 rounded-full bg-compliant"
                  />
                  <div>
                    <p className="font-medium text-ink">Sah</p>
                    <p className="text-ink-muted tnum">
                      {m.sahAttempts} ({pctOf(m.sahAttempts, totalAccess)}%)
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-1 size-2 shrink-0 rounded-full bg-warning"
                  />
                  <div>
                    <p className="font-medium text-ink">Anomali</p>
                    <p className="text-ink-muted tnum">
                      {m.anomaliAttempts} ({pctOf(m.anomaliAttempts, totalAccess)}%)
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-1 size-2 shrink-0 rounded-full bg-danger"
                  />
                  <div>
                    <p className="font-medium text-ink">Tidak Sah</p>
                    <p className="text-ink-muted tnum">
                      {m.tidakSahAttempts} ({pctOf(m.tidakSahAttempts, totalAccess)}%)
                    </p>
                  </div>
                </li>
              </ul>

              <AccessStatusDonutChart
                sah={m.sahAttempts}
                anomali={m.anomaliAttempts}
                tidakSah={m.tidakSahAttempts}
              />
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
              <span className="text-ink-muted">7 hari terakhir</span>
              <Link
                href="/mainapp/laporan"
                className="inline-flex items-center gap-0.5 font-medium text-brand hover:underline"
              >
                Lihat <ChevronRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>
          </section>
        </div>

        {/* Row 3: Action Band (Batch Terbaru 8 cols + Kepatuhan & Sistem 4 cols) */}
        <div className="grid grid-cols-12 gap-5">
          {/* Card: Batch Terbaru */}
          <section className="col-span-8 rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[17px] font-semibold text-ink">Batch Terbaru</h2>
              <Link
                href="/mainapp/batch"
                className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-card px-3.5 text-xs font-medium text-brand transition-colors hover:bg-surface-muted"
              >
                Lihat
                <ChevronRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>

            <div className="mt-4 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-0 bg-surface-muted hover:bg-surface-muted [&>th:first-child]:rounded-l-[8px] [&>th:last-child]:rounded-r-[8px]">
                    <TableHead className="h-9 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      ID Batch
                    </TableHead>
                    <TableHead className="h-9 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Produk
                    </TableHead>
                    <TableHead className="hidden xl:table-cell h-9 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Distribusi
                    </TableHead>
                    <TableHead className="h-9 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Kondisi
                    </TableHead>
                    <TableHead className="h-9 px-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                      Audit
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/70">
                  {latestBatches.map((b, idx) => (
                    <TableRow
                      key={b.id}
                      className={cn(
                        "border-border/70 transition-colors hover:bg-surface-muted/60",
                        idx === 0 && "bg-surface-row-highlight/70",
                      )}
                    >
                      <TableCell className="py-3 px-2.5 font-mono text-xs font-medium whitespace-nowrap">
                        <Link
                          href={`/mainapp/batch/${b.id}`}
                          className={cn(
                            "hover:underline",
                            idx === 0 ? "text-brand font-semibold" : "text-ink",
                          )}
                        >
                          {b.batchCode}
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-[140px] truncate py-3 px-2.5 text-xs text-ink">
                        {b.categoryName}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell py-3 px-2.5 whitespace-nowrap">
                        <DistributionStatusBadge
                          value={
                            b.distributionStatus as "DIDAFTARKAN" | "DALAM_DISTRIBUSI" | "SELESAI"
                          }
                        />
                      </TableCell>
                      <TableCell className="py-3 px-2.5 whitespace-nowrap">
                        <ConditionStatusBadge
                          value={b.conditionStatus as "NOT_EVALUATED" | "COMPLIANT" | "AT_RISK"}
                        />
                      </TableCell>
                      <TableCell className="py-3 px-3 text-right">
                        <ChainSyncStatusBadge
                          value={
                            (b.chainSyncStatus as "CONFIRMED" | "PENDING" | "FAILED") ?? "PENDING"
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>

          {/* Card: Kepatuhan & Sistem (Goal Gradient Progress Bars) */}
          <section className="col-span-4 flex flex-col justify-between rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-ink">Kepatuhan & Sistem</h2>
              <Link
                href="/mainapp/laporan"
                aria-label="Lihat laporan kepatuhan"
                className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted"
              >
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>

            <div className="my-4 space-y-5">
              <ProgressMetricRow
                label="Kepatuhan Kondisi"
                fraction={`${m.compliant}/${evaluatedCount}`}
                percent={pctOf(m.compliant, evaluatedCount)}
              />
              <ProgressMetricRow
                label="Distribusi Selesai"
                fraction={`${completedBatches}/${totalBatches}`}
                percent={pctOf(completedBatches, totalBatches)}
              />
              <ProgressMetricRow
                label="Audit Tercatat"
                fraction={`${confirmedAudit}/${totalAudit}`}
                percent={pctOf(confirmedAudit, totalAudit)}
              />
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
              <span className="text-ink-muted">{m.activePointsCount} titik distribusi aktif</span>
              <Link
                href="/mainapp/titik-distribusi"
                className="inline-flex items-center gap-0.5 font-medium text-brand hover:underline"
              >
                Lihat <ChevronRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function ProgressMetricRow({
  label,
  fraction,
  percent,
}: {
  label: string;
  fraction: string;
  percent: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="truncate font-medium text-ink">{label}</span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-brand">{fraction}</span>
      </div>
      <div
        className="relative h-5 w-full overflow-hidden rounded-full bg-surface-muted"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className="flex h-full items-center rounded-full bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground transition-all duration-200"
          style={{ width: `${Math.max(clamped, clamped > 0 ? 18 : 0)}%` }}
        >
          {clamped > 0 && <span className="tnum">{clamped}%</span>}
        </div>
        {clamped === 0 && (
          <span className="absolute inset-y-0 left-2.5 flex items-center text-[11px] font-medium text-ink-muted tnum">
            0%
          </span>
        )}
      </div>
    </div>
  );
}
