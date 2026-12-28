"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { getEmbeddedConnectedWallet, useWallets } from "@privy-io/react-auth";
import { toast } from "sonner";
import { submitChainEvidence } from "@/lib/chain-client";

/**
 * Kirim bukti on-chain setelah mutasi aplikasi tersimpan. Kegagalan di sini tidak
 * membatalkan catatan aplikasi; pengguna dapat mengirim ulang dari tab Audit.
 */
export function useChainEvidence() {
  const router = useRouter();
  const { wallets } = useWallets();

  return useCallback(
    async (transactionReferenceId: string) => {
      const wallet = getEmbeddedConnectedWallet(wallets);
      if (!wallet) {
        toast.info("Bukti blockchain belum dikirim karena dompet akun ini belum terhubung.");
        return;
      }
      const id = toast.loading("Mengirim bukti ke blockchain...");
      try {
        const status = await submitChainEvidence(wallet, transactionReferenceId);
        if (status === "CONFIRMED") toast.success("Bukti blockchain terkonfirmasi.", { id });
        else if (status === "PENDING")
          toast.info("Bukti terkirim dan masih menunggu konfirmasi jaringan.", { id });
        else toast.error("Transaksi gagal di jaringan.", { id });
      } catch (error) {
        const reason = error instanceof Error ? error.message : "Layanan belum tersedia.";
        toast.error(`Bukti blockchain belum terkirim. ${reason}`, { id });
      }
      router.refresh();
    },
    [router, wallets],
  );
}
