import type { Metadata } from "next";
import Link from "next/link";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { InvitationActivationForm } from "@/components/auth/invitation-activation-form";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Aktivasi Undangan" };

export default async function AktivasiPage({ searchParams }: PageProps<"/aktivasi">) {
  const token = (await searchParams).token;

  return (
    <AuthSplitLayout
      title="Aktifkan Undangan"
      description="Konfirmasikan email penerima sebelum mengaktifkan akun organisasi."
      note="Undangan tidak dikenal atau kedaluwarsa tidak membuka pendaftaran mandiri."
    >
      {typeof token === "string" && token.length >= 16 ? (
        <InvitationActivationForm invitationToken={token} />
      ) : (
        <div className="space-y-4 text-center">
          <p className="rounded-[12px] border border-danger/35 bg-surface-muted px-4 py-3 text-xs leading-5 text-danger">
            Tautan undangan tidak valid atau kedaluwarsa. Hubungi administrator organisasi Anda
            untuk tautan baru.
          </p>
          <Link
            href="/masuk"
            className={buttonVariants({ variant: "outline", className: "h-11 w-full text-xs" })}
          >
            Kembali ke Halaman Masuk
          </Link>
        </div>
      )}
    </AuthSplitLayout>
  );
}
