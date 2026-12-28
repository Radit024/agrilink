"use client";

import { useState } from "react";
import { Check, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Bagikan tautan publik batch (REKOMENDASI-FITUR §4.6): tautan hanya
 * memuat public ID stabil → halaman publik /p/[publicId] yang tidak
 * memerlukan login/wallet. Tanpa token sesi, kredensial, atau
 * identifier internal. Berbagi via Web Share API bila tersedia,
 * dengan fallback salin tautan.
 */

export function SharePublicLinkButton({
  publicId,
  batchCode,
}: {
  publicId: string;
  batchCode: string;
}) {
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);

  function publicUrl(): string {
    return `${window.location.origin}/p/${publicId}`;
  }

  async function copyToClipboard(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Jatuh ke metode lama di bawah
    }
    try {
      const input = document.createElement("textarea");
      input.value = text;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      const ok = document.execCommand("copy");
      input.remove();
      return ok;
    } catch {
      return false;
    }
  }

  async function handleShare() {
    setPending(true);
    try {
      const url = publicUrl();
      const nav = navigator as Navigator & {
        share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
      };
      if (typeof nav.share === "function") {
        try {
          await nav.share({
            title: `Batch ${batchCode}`,
            text: `Lihat ringkasan publik batch ${batchCode} di Agrichain`,
            url,
          });
          // Berbagi selesai atau dibatalkan pengguna — keduanya bukan kegagalan.
        } catch (err) {
          if ((err as Error)?.name === "AbortError") return; // dibatalkan pengguna
          const ok = await copyToClipboard(url);
          if (ok) {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2500);
            toast.success("Berbagi dibatalkan. Tautan disalin ke papan klip.");
          } else {
            toast.error("Penyalinan tautan gagal. Salin manual dari bilah alamat: " + url);
          }
        }
        return;
      }
      const ok = await copyToClipboard(url);
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
        toast.success("Tautan publik disalin ke papan klip.");
      } else {
        toast.error("Penyalinan tautan gagal. Salin manual dari bilah alamat.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleShare}
      disabled={pending}
      className="h-10 rounded-full px-4 text-xs font-medium gap-1.5"
      aria-label={`Bagikan tautan publik batch ${batchCode}`}
    >
      {pending ? (
        <Loader2 aria-hidden className="size-3.5 animate-spin" />
      ) : copied ? (
        <Check aria-hidden className="size-3.5 text-compliant" />
      ) : (
        <Share2 aria-hidden className="size-3.5" />
      )}

      {copied ? "Tautan Tersalin" : "Salin Tautan"}
    </Button>
  );
}
