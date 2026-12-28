import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { ActionError } from "../actions/errors";
import type { DbAdapter } from "../actions/invitations";
import type { Session } from "../auth/session";
import {
  encodeLedgerCall,
  getLedgerAddress,
  getLedgerProvider,
  verifyLedgerReceipt,
} from "./ledger";
import { getLedgerReader } from "./ledger-reader";
import { reconcileChainWrites } from "./reconcile";

/**
 * Pengiriman bukti on-chain oleh dompet pengguna:
 * prepare (server menyusun calldata) → tanda tangan di client → record (server
 * menyimpan hash, lalu memeriksa receipt sendiri). Submitted ≠ confirmed.
 */

type ReferenceRow = {
  id: string;
  batch_id: string;
  intent_id: string | null;
  intent_status: string | null;
  event_type: string;
  chain_sync_status: string;
  chain_tx_hash: string | null;
  submitted_by: string | null;
  created_at: string;
  chain_batch_key: string;
  org_id: string;
  public_id: string;
  registered_wallet: string | null;
  recipient_wallet: string | null;
  recipient_org_id: string | null;
  expires_at: string | null;
};

const USER_EVENTS = [
  "BATCH_REGISTERED",
  "HANDOFF_INITIATED",
  "HANDOFF_CONFIRMED",
  "HANDOFF_CANCELLED",
];

export interface PreparedChainCall {
  transactionReferenceId: string;
  to: string;
  data: string;
  chainId: number;
  /** Dompet yang diwajibkan kontrak sebagai pengirim. */
  from: string;
  /** Terisi bila transaksi sudah pernah dikirim: cukup periksa, jangan kirim ulang. */
  txHash: string | null;
}

/** Pengajuan yang batal/kedaluwarsa sebelum terkirim tidak pernah ada di kontrak. */
const NEVER_ON_CHAIN = `(hi.status in ('CANCELLED','EXPIRED') and exists (
  select 1 from transaction_references init
  where init.intent_id = hi.id and init.event_type = 'HANDOFF_INITIATED'
    and (init.chain_tx_hash is null or init.chain_sync_status = 'FAILED')))`;

const hash = (value: string) => `0x${createHash("sha256").update(value).digest("hex")}`;

/** Kontrak mewajibkan msg.sender = pelaku, jadi hanya pembuat referensi yang boleh mengirim. */
async function referenceForSession(
  db: DbAdapter,
  session: Session,
  id: string,
): Promise<ReferenceRow> {
  if (!z.guid().safeParse(id).success) throw new ActionError("INPUT_INVALID");
  // Dompet kustodian awal diambil dari serah terima pertama: pendaftaran bisa
  // dikirim setelah kustodi di aplikasi sudah berpindah.
  const rows = await db.query<ReferenceRow>(
    `select tr.id, tr.batch_id, tr.intent_id, hi.status as intent_status, tr.event_type, tr.chain_sync_status, tr.chain_tx_hash,
            tr.submitted_by, tr.created_at, b.chain_batch_key, b.org_id, b.public_id,
            coalesce(
              (select r.sender_wallet from handoff_records r
               where r.batch_id = b.id order by r.confirmed_at asc limit 1),
              b.custodian_wallet) as registered_wallet,
            hi.recipient_wallet, hi.recipient_org_id, hi.expires_at
     from transaction_references tr join batches b on b.id = tr.batch_id
     left join handoff_intents hi on hi.id = tr.intent_id where tr.id = $1`,
    [id],
  );
  const reference = rows[0];
  if (!reference || reference.submitted_by !== session.user.id) throw new ActionError("NOT_FOUND");
  if (!USER_EVENTS.includes(reference.event_type)) throw new ActionError("INPUT_INVALID");
  return reference;
}

export async function prepareChainCall(
  db: DbAdapter,
  session: Session,
  referenceId: string,
): Promise<PreparedChainCall> {
  const reference = await referenceForSession(db, session, referenceId);
  if (reference.chain_sync_status === "CONFIRMED") throw new ActionError("INPUT_INVALID");
  const retry = reference.chain_sync_status === "FAILED";
  const txHash = retry ? null : reference.chain_tx_hash;
  if (
    !txHash &&
    reference.event_type === "HANDOFF_INITIATED" &&
    (reference.intent_status === "CANCELLED" || reference.intent_status === "EXPIRED")
  )
    throw new ActionError("INPUT_INVALID");
  if (!session.user.walletAddress) throw new ActionError("ROLE_REQUIRED");

  // Kontrak menolak peristiwa yang melompati urutan; cegah sebelum pengguna membayar gas.
  const earlier = await db.query<{ n: number }>(
    `select count(*)::int as n from transaction_references tr
     left join handoff_intents hi on hi.id = tr.intent_id
     where tr.batch_id = $1 and tr.event_type = any($2::text[]) and tr.created_at < $3
       and tr.id <> $4 and tr.chain_sync_status <> 'CONFIRMED'
       and (tr.intent_id is not distinct from $5::uuid or hi.id is null or not ${NEVER_ON_CHAIN})`,
    [reference.batch_id, USER_EVENTS, reference.created_at, reference.id, reference.intent_id],
  );
  if (earlier[0].n > 0) throw new ActionError("CHAIN_ORDER");

  const values: Record<string, string | number> = { batchKey: reference.chain_batch_key };
  if (reference.event_type === "BATCH_REGISTERED")
    Object.assign(values, {
      publicIdHash: hash(reference.public_id),
      // Huruf kecil: ethers menolak alamat campuran yang checksum-nya tidak baku.
      custodianWallet: (reference.registered_wallet ?? "").toLowerCase(),
      orgHash: hash(reference.org_id),
    });
  if (reference.event_type === "HANDOFF_INITIATED")
    Object.assign(values, {
      recipientWallet: (reference.recipient_wallet ?? "").toLowerCase(),
      recipientOrgHash: hash(reference.recipient_org_id ?? ""),
      expiresAt: Math.floor(new Date(reference.expires_at ?? 0).getTime() / 1000),
    });
  const data = encodeLedgerCall(reference.event_type, values);
  if (!data) throw new ActionError("INPUT_INVALID");
  const network = await getLedgerProvider().getNetwork();
  return {
    transactionReferenceId: reference.id,
    to: getLedgerAddress(),
    data,
    chainId: Number(network.chainId),
    from: session.user.walletAddress,
    txHash,
  };
}

export async function recordChainTransaction(
  db: DbAdapter,
  session: Session,
  referenceId: string,
  txHash: string,
): Promise<{ status: string }> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw new ActionError("INPUT_INVALID");
  const reference = await referenceForSession(db, session, referenceId);
  const failed = reference.chain_sync_status === "FAILED";
  if (reference.chain_sync_status === "CONFIRMED" || (failed && reference.chain_tx_hash === txHash))
    return { status: reference.chain_sync_status };
  if (!failed && reference.chain_tx_hash && reference.chain_tx_hash !== txHash)
    throw new ActionError("INPUT_INVALID");

  // Transaksi sukses untuk peristiwa/batch lain tidak boleh ditempelkan ke referensi ini.
  const receipt = await getLedgerProvider().getTransactionReceipt(txHash);
  const expected = { eventType: reference.event_type, chainBatchKey: reference.chain_batch_key };
  if (receipt?.status === 1 && !verifyLedgerReceipt(expected, receipt))
    throw new ActionError("INPUT_INVALID");

  await db.query(
    `update transaction_references
     set chain_tx_hash = $2, chain_sync_status = 'PENDING', error_detail = null, updated_at = now()
     where id = $1 and (chain_tx_hash is null or chain_sync_status = 'FAILED')`,
    [reference.id, txHash],
  );
  if (receipt) await reconcileChainWrites(db, getLedgerReader(), 24, reference.id);
  const rows = await db.query<{ chain_sync_status: string }>(
    "select chain_sync_status from transaction_references where id = $1",
    [reference.id],
  );
  return { status: rows[0].chain_sync_status };
}

export interface ChainEvidenceItem {
  id: string;
  eventType: string;
  txHash: string | null;
  syncStatus: "PENDING" | "CONFIRMED" | "FAILED";
  createdAt: string;
  canSubmit: boolean;
}

/** Status tiap bukti pada satu batch. Pemanggil sudah memeriksa akses ke batch. */
export async function listChainEvidence(
  db: DbAdapter,
  session: Session,
  batchId: string,
): Promise<ChainEvidenceItem[]> {
  const rows = await db.query<{
    id: string;
    event_type: string;
    chain_tx_hash: string | null;
    chain_sync_status: ChainEvidenceItem["syncStatus"];
    created_at: string;
    submitted_by: string | null;
    never_on_chain: boolean;
  }>(
    `select tr.id, tr.event_type, tr.chain_tx_hash, tr.chain_sync_status, tr.created_at,
            tr.submitted_by, coalesce(${NEVER_ON_CHAIN}, false) as never_on_chain
     from transaction_references tr left join handoff_intents hi on hi.id = tr.intent_id
     where tr.batch_id = $1 and tr.event_type = any($2::text[])
     order by tr.created_at asc`,
    [batchId, USER_EVENTS],
  );
  return rows.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    txHash: r.chain_tx_hash,
    syncStatus: r.chain_sync_status,
    createdAt: new Date(r.created_at).toISOString(),
    canSubmit:
      r.chain_sync_status !== "CONFIRMED" &&
      r.submitted_by === session.user.id &&
      !r.never_on_chain,
  }));
}
