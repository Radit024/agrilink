import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Info } from "lucide-react";
import { BrandLogo, BrandWordmark } from "@/components/brand/brand-logo";
import { PublicLookup } from "@/components/shared/public-lookup";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Tentang Ketertelusuran" };

export default function AboutTraceability() {
  return (
    <div className="min-h-dvh bg-background pb-12">
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/tentang" className="flex items-center gap-2.5">
            <BrandLogo size={32} />
            <BrandWordmark className="text-base" />
          </Link>
          <Link
            href="/masuk"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "h-9 rounded-full px-4 text-xs",
            })}
          >
            Masuk Petugas
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Tentang Sistem &amp; Batas Klaim
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-ink-muted">
            Pindai QR pada kemasan atau masukkan ID publik 16 karakter untuk melihat riwayat
            distribusi tercatat tanpa akun atau dompet kripto.
          </p>
        </div>

        {/* Telusuri Batch */}
        <section className="rounded-[20px] border border-border bg-card p-6">
          <h2 className="text-base font-semibold text-ink">Telusuri Batch Publik</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Masukkan ID publik atau tempel tautan QR untuk membuka ringkasan riwayat distribusi.
          </p>
          <PublicLookup />
        </section>

        {/* Yang Dibuktikan vs Yang Tidak Diklaim */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section className="rounded-[20px] border border-border bg-card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
              <CheckCircle2 aria-hidden className="size-4 text-compliant" />
              Yang Dibuktikan Sistem
            </h2>
            <ul className="mt-3 list-inside list-disc space-y-2 text-xs leading-5 text-ink-muted">
              <li>
                Urutan perpindahan kustodi yang dikonfirmasi antara pabrik, distributor, dan
                retailer.
              </li>
              <li>Hasil evaluasi data kondisi tercatat terhadap snapshot profil standar batch.</li>
              <li>
                Referensi transaksi audit digital yang dapat diverifikasi publik di Polygon Amoy.
              </li>
              <li>
                Pemisahan tegas antara status kondisi dengan ketersediaan atau kesegaran data.
              </li>
            </ul>
          </section>

          <section className="rounded-[20px] border border-border bg-surface-muted p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
              <Info aria-hidden className="size-4 text-ink-muted" />
              Yang Tidak Diklaim Sistem
            </h2>
            <ul className="mt-3 list-inside list-disc space-y-2 text-xs leading-5 text-ink-muted">
              <li>
                Tidak menyatakan produk aman secara fisik atau menggantikan sertifikasi uji pangan.
              </li>
              <li>
                Data kondisi pada prototipe ini bersumber dari simulator internal, bukan perangkat
                sensor fisik di kendaraan.
              </li>
              <li>Tidak menjamin keaslian fisik kemasan karena kode QR publik dapat disalin.</li>
              <li>
                Tidak menampilkan koordinat GPS presisi, nomor plat kendaraan, atau identitas
                pribadi petugas di halaman publik.
              </li>
            </ul>
          </section>
        </div>
      </main>
    </div>
  );
}
