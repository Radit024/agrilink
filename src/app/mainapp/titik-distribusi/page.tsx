import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import {
  listBatches,
  listCategoryProfiles,
  listDistributionPoints,
} from "@/server/queries/internal";
import { AddDistributionPointDialog } from "@/components/distribution/add-distribution-point-dialog";
import { DistributionPointsTable } from "@/components/distribution/distribution-points-table";

export const metadata: Metadata = { title: "Titik Distribusi" };
export const dynamic = "force-dynamic";

export default async function DistributionPointsPage() {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDbAdapter();

  const [points, batches, categories] = await Promise.all([
    listDistributionPoints(db, session),
    listBatches(db, session),
    listCategoryProfiles(db, session),
  ]);

  const activePointsCount = points.filter((p) => p.isActive).length;
  const scheduledPointsCount = points.filter((p) => p.schedules.length > 0).length;
  const totalActiveCodes = points.reduce((acc, p) => acc + (p.activeAccessCodesCount || 0), 0);
  const activeBatches = batches.map((b) => ({ id: b.id, batchCode: b.batchCode }));

  return (
    <div className="space-y-6 pb-8">
      {/* 4-Cell Summary Strip */}
      <section className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Total Titik</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink tnum">
            {points.length}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">Terdaftar di organisasi</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Titik Aktif</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-compliant tnum">
            {activePointsCount}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">Siap untuk verifikasi</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Memiliki Jadwal</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink tnum">
            {scheduledPointsCount}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">Jam operasional WIB</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-ink-muted">Kode Akses Aktif</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-brand tnum">
            {totalActiveCodes}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">Otorisasi berlaku</p>
        </div>
      </section>

      {/* FigCraft 2-Column Layout: Titik Distribusi (8 cols) + Profil Standar Aktif (4 cols) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-[20px] border border-border bg-card p-5 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Titik Distribusi &amp; Jadwal Akses
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Kelola lokasi verifikasi, jam operasional, dan kode otorisasi petugas
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/mainapp/pengaturan"
                className="inline-flex min-h-10 items-center px-3 text-xs font-medium text-brand hover:underline"
              >
                Penugasan Petugas
              </Link>
              <AddDistributionPointDialog />
            </div>
          </div>

          <DistributionPointsTable points={points} batches={activeBatches} />

          <p className="mt-4 border-t border-border pt-3 text-xs text-ink-muted tnum">
            Menampilkan {points.length} titik distribusi
          </p>
        </section>

        <aside className="rounded-[20px] border border-border bg-card p-5 xl:col-span-4">
          <div className="flex items-center justify-between gap-2 pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Profil Standar Aktif</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Snapshot batas evaluasi untuk pendaftaran batch
              </p>
            </div>
            <Link
              href="/mainapp/pengaturan"
              className="text-xs font-medium text-brand hover:underline"
            >
              Atur
            </Link>
          </div>

          {categories.length === 0 ? (
            <div className="rounded-[14px] border border-border bg-surface-muted p-4 text-xs text-ink-muted">
              Belum ada kategori dan profil pemantauan. Admin produsen dapat membuatnya pada menu
              Pengaturan.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {categories.map((cat) => {
                const latestVersion = cat.profiles.length
                  ? Math.max(...cat.profiles.map((p) => p.version))
                  : null;
                const latestProfile = cat.profiles.find((p) => p.version === latestVersion);
                return (
                  <li key={cat.categoryId} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-ink">{cat.categoryName}</p>
                      {latestVersion ? (
                        <span className="font-mono text-xs text-brand">v{latestVersion}</span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {cat.handlingMode === "COLD_CHAIN" ? "Rantai Dingin" : "Non-Dingin"}
                      {latestProfile
                        ? ` · ${latestProfile.rules.length} parameter · batas umur data ${Math.round(latestProfile.staleAfterSeconds / 60)} mnt`
                        : " · Belum memiliki profil"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
