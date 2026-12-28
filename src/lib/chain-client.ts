"use client";

import { BrowserProvider, type Eip1193Provider } from "ethers";
import { uiPrepareChainCall, uiRecordChainTransaction } from "@/server/actions/ui-actions";

export interface ChainWallet {
  address: string;
  switchChain(chainId: number): Promise<void>;
  getEthereumProvider(): Promise<unknown>;
}

const RECEIPT_TIMEOUT_MS = 90_000;
const RECORD_ATTEMPTS = 5;

/**
 * Tanda tangani satu bukti dengan embedded wallet, lalu minta server memeriksa receipt.
 * Mengembalikan status dari server; PENDING berarti terkirim tetapi belum terkonfirmasi.
 */
export async function submitChainEvidence(
  wallet: ChainWallet,
  transactionReferenceId: string,
): Promise<string> {
  const prepared = await uiPrepareChainCall(transactionReferenceId);
  if (!prepared.ok) throw new Error(prepared.error);
  const call = prepared.data;

  let txHash = call.txHash;
  if (!txHash) {
    if (wallet.address.toLowerCase() !== call.from.toLowerCase())
      throw new Error("Dompet yang aktif berbeda dari dompet akun ini.");
    await wallet.switchChain(call.chainId);
    const provider = new BrowserProvider((await wallet.getEthereumProvider()) as Eip1193Provider);
    let transaction;
    try {
      transaction = await (
        await provider.getSigner()
      ).sendTransaction({
        to: call.to,
        data: call.data,
      });
    } catch {
      throw new Error("Transaksi ditolak. Periksa saldo gas dan izin dompet pada kontrak.");
    }
    txHash = transaction.hash;
    // Simpan hash sebelum menunggu, agar tab yang ditutup tidak menghilangkan bukti.
    const saved = await uiRecordChainTransaction(transactionReferenceId, txHash);
    if (!saved.ok) throw new Error(saved.error);
    // Revert atau batas waktu tetap dinilai server pada langkah berikut.
    await transaction.wait(1, RECEIPT_TIMEOUT_MS).catch(() => null);
  }

  for (let attempt = 0; attempt < RECORD_ATTEMPTS; attempt++) {
    const result = await uiRecordChainTransaction(transactionReferenceId, txHash);
    if (!result.ok) throw new Error(result.error);
    if (result.data.status !== "PENDING") return result.data.status;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return "PENDING";
}
