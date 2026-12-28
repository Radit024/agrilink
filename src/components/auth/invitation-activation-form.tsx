"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getEmbeddedConnectedWallet, usePrivy, useWallets } from "@privy-io/react-auth";
import { AtSign, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { previewInvitation } from "@/server/actions/invitation-preview";

export function InvitationActivationForm({ invitationToken }: { invitationToken: string }) {
  const router = useRouter();
  const { authenticated, getAccessToken, login } = usePrivy();
  const { wallets } = useWallets();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [checked, setChecked] = useState(false);

  async function activate() {
    setPending(true);
    setMessage(null);

    try {
      const accessToken = await getAccessToken();
      if (!accessToken) throw new Error("Sesi Privy belum tersedia.");

      const wallet = getEmbeddedConnectedWallet(wallets);
      const response = await fetch("/api/invitations/activate", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          token: invitationToken,
          email,
          displayName,
          walletAddress: wallet?.address,
        }),
      });
      if (!response.ok) throw new Error("Undangan tidak dapat diaktivasi.");

      router.replace("/mainapp/dashboard");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Undangan tidak dapat diaktivasi.");
    } finally {
      setPending(false);
    }
  }

  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    return (
      <p className="rounded-[12px] border border-border bg-surface-muted px-4 py-3 text-xs leading-5 text-ink-muted">
        Konfigurasi login belum tersedia.
      </p>
    );
  }

  if (!checked) {
    return (
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setPending(true);
          setMessage(null);
          try {
            const valid = await previewInvitation({ email, token: invitationToken });
            if (valid) setChecked(true);
            else {
              setMessage(
                "Undangan tidak dapat digunakan. Periksa email dan tautan, atau minta undangan baru kepada admin.",
              );
            }
          } catch {
            setMessage("Layanan belum tersedia. Coba kembali.");
          } finally {
            setPending(false);
          }
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="preview-email" className="text-xs font-medium text-ink">
            Email Penerima Undangan
          </Label>
          <Input
            className="h-12"
            id="preview-email"
            type="email"
            required
            maxLength={254}
            placeholder="nama@organisasi.id"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        {message ? (
          <p role="alert" className="text-xs font-medium text-danger">
            {message}
          </p>
        ) : null}
        <Button type="submit" disabled={pending} className="h-12 w-full text-sm">
          {pending ? "Memeriksa..." : "Periksa Undangan"}
        </Button>
        <div className="text-center">
          <Link href="/masuk" className="text-xs font-medium text-brand hover:underline">
            Kembali ke Halaman Masuk
          </Link>
        </div>
      </form>
    );
  }

  if (!authenticated) {
    return (
      <div className="space-y-4">
        <p className="text-center text-xs text-ink-muted">
          Undangan terverifikasi untuk <span className="font-medium text-ink">{email}</span>.
          Lanjutkan autentikasi untuk menyelesaikan aktivasi.
        </p>
        <Button className="h-12 w-full text-sm" onClick={() => login()} type="button">
          Lanjutkan dengan Email atau Google
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void activate();
      }}
    >
      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-ink" htmlFor="activation-name">
          Nama Tampilan
        </Label>
        <div className="relative flex items-center">
          <User
            aria-hidden
            className="pointer-events-none absolute left-3.5 size-4 text-ink-muted"
          />
          <Input
            className="h-12 pl-10"
            id="activation-name"
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Masukkan nama lengkap"
            required
            type="text"
            value={displayName}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-ink" htmlFor="activation-email">
          Email Undangan
        </Label>
        <div className="relative flex items-center">
          <AtSign
            aria-hidden
            className="pointer-events-none absolute left-3.5 size-4 text-ink-muted"
          />
          <Input
            className="h-12 pl-10"
            id="activation-email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Masukkan email undangan"
            required
            type="email"
            value={email}
          />
        </div>
      </div>

      {message ? (
        <p className="text-xs font-medium text-danger" role="alert">
          {message}
        </p>
      ) : null}

      <Button className="h-12 w-full text-sm" disabled={pending} type="submit">
        {pending ? "Mengaktifkan akun..." : "Aktifkan Akun"}
      </Button>
    </form>
  );
}
