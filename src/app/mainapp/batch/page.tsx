import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ChevronRight, Package } from "lucide-react";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import { listBatches, listCategoryOptions } from "@/server/queries/internal";
import { RegisterBatchDialog } from "@/components/batch/register-batch-dialog";
import { BatchFilterToolbar } from "@/components/batch/batch-filter-toolbar";
import { BatchMobileCard } from "@/components/batch/batch-filters";
import { formatDateTime } from "@/components/shared/handoff-timeline";
import {
  ChainSyncStatusBadge,
  ConditionStatusBadge,
  DistributionStatusBadge,
} from "@/components/status/status-badges";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Daftar Batch" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function BatchListPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const params = await searchParams;
  const db = await getDbAdapter();

  const get = (k: string) => {
    const v = params[k];
    return typeof v === "string" && v ? v : undefined;
  };

  const hasFilters = Boolean(
    get("mode") || get("distribution") || get("condition") || get("dataQuality") || get("q"),
  );

  const [batches, categories] = await Promise.all([
    listBatches(db, session, {
      mode: get("mode") as "COLD_CHAIN" | "NON_COLD_CHAIN" | undefined,
      distribution: get("distribution"),
      condition: get("condition"),
      dataQuality: get("dataQuality"),
      q: get("q"),
    }),
    listCategoryOptions(db, session),
  ]);

  const canRegister = session.memberships.some(
    (m) => m.role === "PRODUCER_ADMIN" || m.role === "FACTORY_STAFF",
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Toolbar: Search + Quick Filter Tabs + CSV + Daftarkan Batch */}
      <BatchFilterToolbar
        registerSlot={
          canRegister ? (
            <RegisterBatchDialog
              categories={categories}
              custodianWallet={session.user.walletAddress}
            />
          ) : null
        }
      />

      {/* Daftar Batch */}
      {batches.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-[20px] border border-border bg-card px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface-muted text-ink-muted">
            <Package aria-hidden className="size-6" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">
            {hasFilters ? "Tidak ada batch yang sesuai filter" : "Belum ada batch terdaftar"}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-ink-muted">
            {hasFilters
              ? "Coba ubah kata kunci pencarian atau reset filter untuk melihat seluruh batch organisasi Anda."
              : "Mulai dengan mendaftarkan batch produk pertama untuk menghasilkan QR ketertelusuran publik."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {hasFilters ? (
              <Link
                href="/mainapp/batch"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "h-10 px-4",
                })}
              >
                Reset Semua Filter
              </Link>
            ) : canRegister ? (
              <RegisterBatchDialog
                categories={categories}
                custodianWallet={session.user.walletAddress}
              />
            ) : null}
          </div>
        </section>
      ) : (
        <>
          {/* Mobile: Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {batches.map((row) => (
              <BatchMobileCard key={row.id} batch={row} />
            ))}
          </div>

          {/* Desktop: Tabel Batch (FigCraft Card: Tabel Batch) */}
          <section className="hidden rounded-[20px] border border-border bg-card p-5 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-surface-muted text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    <th className="rounded-l-[10px] py-2.5 pl-4 pr-3">ID Batch</th>
                    <th className="px-3 py-2.5">Produk</th>
                    <th className="px-3 py-2.5">Distribusi &amp; Kustodi</th>
                    <th className="px-3 py-2.5">Kondisi</th>
                    <th className="px-3 py-2.5">Status Audit</th>
                    <th className="rounded-r-[10px] py-2.5 pl-3 pr-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {batches.map((row) => {
                    const stage =
                      row.custodyStage === 0
                        ? "Pabrik"
                        : row.custodyStage === 1
                          ? "Distributor"
                          : "Retailer";
                    return (
                      <tr key={row.id} className="transition-colors hover:bg-row-highlight">
                        <td className="py-3.5 pl-4 pr-3">
                          <Link
                            href={`/mainapp/batch/${row.id}`}
                            className="font-mono text-sm font-medium text-ink hover:text-brand"
                          >
                            {row.batchCode}
                          </Link>
                          <p className="mt-0.5 text-[11px] text-ink-muted tnum">
                            {formatDateTime(row.lastUpdate)}
                          </p>
                        </td>
                        <td className="px-3 py-3.5">
                          <p className="font-medium text-ink">{row.categoryName}</p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {row.handlingMode === "COLD_CHAIN" ? "Rantai Dingin" : "Non-Dingin"}
                          </p>
                        </td>
                        <td className="px-3 py-3.5">
                          <DistributionStatusBadge
                            value={
                              row.distributionStatus as
                                "DIDAFTARKAN" | "DALAM_DISTRIBUSI" | "SELESAI"
                            }
                          />
                          <p className="mt-0.5 text-xs text-ink-muted">
                            Kustodi: {stage}
                            {row.lastPointName ? ` (${row.lastPointName})` : ""}
                          </p>
                        </td>
                        <td className="px-3 py-3.5">
                          <ConditionStatusBadge
                            value={row.conditionStatus as "NOT_EVALUATED" | "COMPLIANT" | "AT_RISK"}
                          />
                          {row.dataQualityStatus === "DATA_UNAVAILABLE" ? (
                            <p className="mt-0.5 text-[11px] text-warning">Data tertunda</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3.5">
                          <ChainSyncStatusBadge status={row.chainSyncStatus} />
                        </td>
                        <td className="py-3.5 pl-3 pr-4 text-right">
                          <Link
                            href={`/mainapp/batch/${row.id}`}
                            className="inline-flex min-h-9 items-center gap-0.5 text-xs font-medium text-brand hover:underline"
                          >
                            Detail
                            <ChevronRight aria-hidden className="size-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-ink-muted">
              <p className="tnum">Menampilkan {batches.length} batch terbaru</p>
              <p>Data kondisi bersumber dari simulator internal</p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
