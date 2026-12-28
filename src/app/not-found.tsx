import Link from "next/link";
import { SearchX } from "lucide-react";
import { BrandLogo, BrandWordmark } from "@/components/brand/brand-logo";
import { PublicLookup } from "@/components/shared/public-lookup";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-surface-muted px-4 py-10 dark:bg-background">
      <div className="w-full max-w-[460px] rounded-[24px] border border-border bg-card p-6 text-center sm:p-8">
        <div className="mb-5 flex items-center justify-center gap-2">
          <BrandLogo size={32} />
          <BrandWordmark className="text-base" />
        </div>

        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface-muted text-ink-muted">
          <SearchX aria-hidden className="size-6" />
        </span>

        <h1 className="mt-4 text-lg font-semibold text-ink">Halaman atau Batch Tidak Ditemukan</h1>
        <p className="mt-1.5 text-xs leading-5 text-ink-muted">
          Periksa kembali QR yang dipindai atau masukkan ID publik batch secara manual di bawah ini.
        </p>

        <PublicLookup />

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t border-border pt-5">
          <Link
            href="/tentang"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "h-10 rounded-full px-4 text-xs",
            })}
          >
            Tentang Ketertelusuran
          </Link>
          <Link
            href="/masuk"
            className={buttonVariants({
              variant: "ghost",
              size: "sm",
              className: "h-10 rounded-full px-4 text-xs text-brand",
            })}
          >
            Masuk Petugas
          </Link>
        </div>
      </div>
    </main>
  );
}
