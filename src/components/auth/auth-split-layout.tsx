import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLogo, BrandWordmark } from "@/components/brand/brand-logo";

type AuthSplitLayoutProps = {
  title?: string;
  description?: string;
  children: ReactNode;
  note?: ReactNode;
  hideHeader?: boolean;
};

/**
 * Layout Auth terpusat sesuai kontrak desain FigCraft:
 * kanvas netral (#F5F5F7 / #121212), kartu tunggal bersih (rounded-24px),
 * logo Agrilink, tanpa animasi mengambang atau warna RGB murni.
 */
export function AuthSplitLayout({
  title,
  description,
  children,
  note,
  hideHeader = false,
}: AuthSplitLayoutProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-surface-muted px-4 py-10 dark:bg-background">
      <div className="w-full max-w-[460px] rounded-[24px] border border-border bg-card p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={40} />
            <BrandWordmark className="text-xl" />
          </div>

          {!hideHeader && title ? (
            <header className="mt-5">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
              {description ? <p className="mt-1.5 text-sm text-ink-muted">{description}</p> : null}
            </header>
          ) : null}
        </div>

        {children}

        {note ? <div className="mt-5 text-center text-xs text-ink-muted">{note}</div> : null}
      </div>

      <footer className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-ink-muted">
        <span>Khusus akun organisasi terdaftar</span>
        <span aria-hidden>·</span>
        <Link href="/tentang" className="font-medium text-brand hover:underline">
          Telusuri Batch Publik
        </Link>
      </footer>
    </main>
  );
}
