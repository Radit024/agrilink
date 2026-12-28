import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Check, Clock, ExternalLink, Info } from "lucide-react";
import { normalizePublicId } from "@/modules/public-id";
import { getPublicBatchByPublicId, type PublicBatchView } from "@/server/actions/public-batch";
import { getDbAdapter } from "@/server/db/adapter";
import { BrandLogo, BrandWordmark } from "@/components/brand/brand-logo";
import {
  ConditionStatusBadge,
  DataQualityStatusBadge,
  DistributionStatusBadge,
} from "@/components/status/status-badges";
import { TraceId } from "@/components/status/trace-id";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ publicId: string }>;
}): Promise<Metadata> {
  const { publicId } = await params;
  return { title: `Riwayat Publik ${publicId.slice(0, 9)}` };
}

/**
 * Halaman publik QR (tanpa login/wallet, proyeksi tersanitasi sesuai K9 & FigCraft):
 * Mobile single-column & Desktop 2-column (Ringkasan + Perjalanan Distribusi di kiri,
 * Bukti Audit Publik + Batasan Informasi di kanan).
 */
export default async function PublicBatchPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId: raw } = await params;
  const publicId = normalizePublicId(decodeURIComponent(raw));
  if (!publicId) notFound();

  const db = await getDbAdapter();
  const batch = await getPublicBatchByPublicId(db, publicId);
  if (!batch) notFound();

  const explorerUrl = batch.chainTxHash
    ? `https://amoy.polygonscan.com/tx/${batch.chainTxHash}`
    : null;

  return (
    <div className="min-h-dvh bg-background pb-12">
      {/* Sticky Public Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={32} />
            <BrandWordmark className="text-base" />
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-ink-muted">Riwayat Publik</span>
            <Link
              href="/tentang"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "hidden h-9 rounded-full px-3.5 text-xs sm:inline-flex",
              })}
            >
              Batas Informasi
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column (7 cols): Ringkasan Produk + Perjalanan Distribusi */}
          <div className="space-y-6 lg:col-span-7">
            {/* Ringkasan Produk & Status */}
            <section
              aria-label="Ringkasan produk dan status"
              className="rounded-[20px] border border-border bg-card p-5 sm:p-6"
            >
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-ink">
                  {batch.categoryName}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  <span>ID Publik:</span>
                  <TraceId value={batch.publicId} label="ID publik" />
                </div>
              </div>

              <div className="mt-5 divide-y divide-border border-t border-border">
                <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                  <div>
                    <p className="text-xs text-ink-muted">Kondisi Tercatat (Simulator)</p>
                    <div className="mt-1">
                      <ConditionStatusBadge value={batch.conditionStatus} />
                    </div>
                  </div>
                  <div className="text-right">
                    <DataQualityStatusBadge value={batch.dataQualityStatus} />
                    <p className="mt-0.5 text-[11px] text-ink-muted tnum">
                      {batch.lastReadingAt
                        ? `Bacaan terakhir ${formatDate(batch.lastReadingAt)}`
                        : "Belum ada pembacaan"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 py-3.5">
                  <div>
                    <p className="text-xs text-ink-muted">Keaslian Catatan Digital</p>
                    <p
                      className={`mt-1 inline-flex items-center gap-1.5 text-sm font-medium ${
                        batch.chainTxHash ? "text-brand" : "text-ink-muted"
                      }`}
                    >
                      {batch.chainTxHash ? (
                        <>
                          <Check aria-hidden className="size-4 shrink-0" />
                          <span>Tercatat di Blockchain</span>
                        </>
                      ) : (
                        <>
                          <Clock aria-hidden className="size-4 shrink-0" />
                          <span>Menunggu Konfirmasi Jaringan</span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-ink-muted">Tahap Distribusi</p>
                    <div className="mt-1">
                      <DistributionStatusBadge value={batch.distributionStatus} />
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-4 text-xs leading-5 text-ink-muted">{statusExplanation(batch)}</p>

              {batch.paused ? (
                <p className="mt-3 text-xs font-medium text-warning">
                  Pencatatan status terkini sedang ditunda sementara.
                </p>
              ) : null}
            </section>

            {/* Perjalanan Distribusi (Timeline Tersanitasi) */}
            <section
              aria-label="Perjalanan distribusi"
              className="rounded-[20px] border border-border bg-card p-5 sm:p-6"
            >
              <h2 className="text-base font-semibold text-ink">Perjalanan Distribusi</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Urutan serah terima tercatat antar tahap rantai pasok tanpa lokasi presisi
              </p>

              <ol className="mt-5 space-y-0">
                <li className="relative flex items-start gap-3.5 pb-6">
                  <span
                    aria-hidden
                    className="absolute left-[5px] top-4 h-[calc(100%-0.5rem)] w-px bg-border"
                  />
                  <span
                    aria-hidden
                    className="relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full bg-compliant"
                  />
                  <div>
                    <p className="text-sm font-semibold text-ink">Didaftarkan oleh Produsen</p>
                    <p className="mt-0.5 text-xs text-ink-muted tnum">
                      Pabrik · {formatDate(batch.createdAt)}
                    </p>
                  </div>
                </li>

                {timelineStage(batch, 1, "Diterima Distributor", false)}
                {timelineStage(batch, 2, "Tiba di Titik Penjualan (Retailer)", true)}
              </ol>
            </section>
          </div>

          {/* Right Column (5 cols): Bukti Audit Publik + Batasan Informasi */}
          <aside className="space-y-6 lg:col-span-5">
            {/* Bukti Audit Publik */}
            <section
              aria-label="Bukti audit publik"
              className="rounded-[20px] border border-border bg-card p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">Bukti Audit Publik</h2>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    batch.chainTxHash ? "text-brand" : "text-ink-muted"
                  }`}
                >
                  {batch.chainTxHash ? (
                    <>
                      <Check aria-hidden className="size-3.5" />
                      Tercatat
                    </>
                  ) : (
                    <>
                      <Clock aria-hidden className="size-3.5" />
                      Menunggu
                    </>
                  )}
                </span>
              </div>

              <p className="mt-2 text-xs leading-5 text-ink-muted">
                Referensi transaksi mencatat integritas catatan digital di jaringan Polygon Amoy.
              </p>

              {batch.chainTxHash ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-[12px] border border-border bg-surface-muted px-3 py-2.5">
                    <TraceId
                      value={batch.chainTxHash}
                      isTx={true}
                      label="Hash transaksi publik"
                      className="w-full justify-between"
                    />
                  </div>
                  {explorerUrl ? (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({
                        variant: "outline",
                        className: "h-10 w-full rounded-full text-xs font-medium",
                      })}
                    >
                      Buka di Polygonscan
                      <ExternalLink aria-hidden className="size-3.5" />
                    </a>
                  ) : null}
                </div>
              ) : (
                <p className="mt-4 rounded-[12px] border border-border bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">
                  Hash transaksi belum tersedia. Bukti akan tampil setelah transaksi dikonfirmasi.
                </p>
              )}
            </section>

            {/* Batasan Informasi */}
            <section
              aria-label="Batasan informasi"
              className="rounded-[20px] border border-border bg-surface-muted p-5"
            >
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Info aria-hidden className="size-4 shrink-0 text-ink-muted" />
                Batasan Informasi
              </h2>
              <ul className="mt-3 list-inside list-disc space-y-2 text-xs leading-5 text-ink-muted">
                <li>
                  Data kondisi berasal dari simulator sistem, bukan sensor fisik. Status merupakan
                  evaluasi atas data tercatat.
                </li>
                <li>
                  Status sesuai standar tidak berarti produk aman dikonsumsi. Informasi ini bukan
                  sertifikasi keamanan pangan.
                </li>
                <li>
                  Riwayat menampilkan tahap distribusi secara umum tanpa lokasi presisi maupun
                  identitas petugas.
                </li>
                <li>QR dapat disalin; sistem tidak menyimpulkan keaslian fisik kemasan produk.</li>
              </ul>
            </section>

            <Link
              href="/tentang"
              className={buttonVariants({
                variant: "outline",
                className: "h-12 w-full rounded-full text-sm font-medium text-brand",
              })}
            >
              Pelajari Cara Kerja &amp; Batas Klaim
            </Link>
          </aside>
        </div>
      </main>
    </div>
  );
}

function timelineStage(batch: PublicBatchView, stage: number, heading: string, isLast: boolean) {
  const event = batch.timeline.find((t) => t.toStage === stage);
  const isWaiting = batch.custodyStage === stage - 1 && !event;
  const dotClass = event
    ? stage === 2
      ? "bg-compliant"
      : "bg-brand"
    : isWaiting
      ? "bg-warning"
      : "bg-ink-tertiary";

  return (
    <li className={`relative flex items-start gap-3.5 ${isLast ? "" : "pb-6"}`}>
      {!isLast ? (
        <span
          aria-hidden
          className="absolute left-[5px] top-4 h-[calc(100%-0.5rem)] w-px bg-border"
        />
      ) : null}
      <span
        aria-hidden
        className={`relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full ${dotClass}`}
      />
      <div>
        <p className="text-sm font-semibold text-ink">{heading}</p>
        <p className="mt-0.5 text-xs text-ink-muted tnum">
          {event
            ? `${stage === 1 ? "Distributor" : "Retailer"} · ${formatDate(event.confirmedAt)}`
            : isWaiting
              ? "Menunggu penerimaan"
              : "Belum tercatat"}
        </p>
      </div>
    </li>
  );
}

function statusExplanation(batch: PublicBatchView): string {
  const parts: string[] = [];
  switch (batch.distributionStatus) {
    case "DIDAFTARKAN":
      parts.push("Batch terdaftar dan masih berada di titik asal pabrik.");
      break;
    case "DALAM_DISTRIBUSI":
      parts.push("Batch sedang berada di jalur distribusi.");
      break;
    case "SELESAI":
      parts.push("Perjalanan distribusi batch telah tercatat selesai.");
      break;
  }
  switch (batch.conditionStatus) {
    case "NOT_EVALUATED":
      parts.push("Kondisi tidak dinilai karena data wajib belum tersedia.");
      break;
    case "COMPLIANT":
      parts.push("Data kondisi tercatat sesuai batas profil standar selama perjalanan.");
      break;
    case "AT_RISK":
      parts.push(
        "Terdapat data kondisi tercatat di luar batas profil. Tindak lanjut distribusi disarankan.",
      );
      break;
  }
  if (batch.dataQualityStatus === "DATA_UNAVAILABLE") {
    parts.push("Data kondisi terbaru tidak tersedia sehingga evaluasi tertunda.");
  }
  return parts.join(" ");
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
