import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Interface } from "ethers";
import { z } from "zod";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb } from "../helpers/pglite";
import { pgliteAdapter } from "@/server/actions/invitations";
import { registerBatch } from "@/server/actions/batches";
import { cancelHandoff, confirmHandoff, initiateHandoff } from "@/server/actions/handoffs";
import { listChainEvidence, prepareChainCall, recordChainTransaction } from "@/server/chain/submit";
import type { Membership, Session } from "@/server/auth/session";

vi.mock("server-only", () => ({}));

const LEDGER = "0x9999999999999999999999999999999999999999";
const receipts = new Map<string, unknown>();
vi.mock("@/server/chain/ledger", async (original) => ({
  ...(await original<typeof import("@/server/chain/ledger")>()),
  getLedgerProvider: () => ({
    getNetwork: async () => ({ chainId: 31337n }),
    getTransactionReceipt: async (hash: string) => receipts.get(hash) ?? null,
  }),
}));

// Format ID seed demo: sah sebagai uuid Postgres walau bukan UUID RFC 4122.
const ORG_P = "11111111-1111-1111-1111-111111111111";
const ORG_D = "11111111-1111-1111-1111-111111111112";
const USER_P = "22222222-2222-2222-2222-222222222221";
const USER_D = "22222222-2222-2222-2222-222222222222";
const CATEGORY = "44444444-4444-4444-4444-444444444441";
const PROFILE = "55555555-5555-5555-5555-555555555551";
const WALLET_P = "0x1111111111111111111111111111111111111111";
const WALLET_D = "0x2222222222222222222222222222222222222222";

let db: PGlite;
let batchNo = 0;
let txNo = 0;

const session = (id: string, wallet: string, orgId: string, role: Membership["role"]): Session => ({
  user: {
    id,
    did: `did:${id}`,
    displayName: "Uji",
    email: null,
    walletAddress: wallet,
    mfaVerified: true,
    status: "ACTIVE",
  },
  memberships: [{ orgId, orgName: "Uji", role }],
});
const producer = session(USER_P, WALLET_P, ORG_P, "PRODUCER_ADMIN");
const distributor = session(USER_D, WALLET_D, ORG_D, "DISTRIBUTOR_ADMIN");
const A = () => pgliteAdapter(db);

const nextHash = () => `0x${String(++txNo).padStart(64, "0")}`;

const events = new Interface([
  "event BatchRegistered(bytes32 indexed batchKey, bytes32 publicIdHash, address indexed custodian, uint64 at)",
]);

async function register() {
  return registerBatch(
    {
      categoryId: CATEGORY,
      profileId: PROFILE,
      batchCode: `BATCH-CHAIN-${++batchNo}`,
      custodianWallet: WALLET_P,
    },
    A(),
    producer,
  );
}
const markConfirmed = (id: string) =>
  db.query("update transaction_references set chain_sync_status = 'CONFIRMED' where id = $1", [id]);
const handoffInput = (batchId: string) => ({
  batchId,
  recipientWallet: WALLET_D,
  recipientOrgId: ORG_D,
});

beforeAll(async () => {
  process.env.NEXT_PUBLIC_CONTRACT_ADDRESS = LEDGER;
  db = await createTestDb();
  await db.exec(`
    insert into orgs (id,name,kind) values ('${ORG_P}','P','PRODUCER'),('${ORG_D}','D','DISTRIBUTOR');
    insert into monitoring_parameter_definitions (code,unit,value_kind) values ('TEMPERATURE','°C','NUMBER');
    insert into product_categories (id,org_id,name,handling_mode) values ('${CATEGORY}','${ORG_P}','Susu','COLD_CHAIN');
    insert into monitoring_profiles (id,category_id,version,stale_after_seconds) values ('${PROFILE}','${CATEGORY}',1,900);
    insert into profile_parameter_rules (profile_id,parameter_code,required,min_value_ppm,max_value_ppm,tolerance_seconds,severity)
      values ('${PROFILE}','TEMPERATURE',true,2000000,6000000,900,'CRITICAL');
    insert into app_users (id,privy_did,display_name,wallet_address,mfa_verified,status) values
      ('${USER_P}','did:p','P','${WALLET_P}',true,'ACTIVE'),('${USER_D}','did:d','D','${WALLET_D}',true,'ACTIVE');
    insert into memberships (user_id,org_id,role) values
      ('${USER_P}','${ORG_P}','PRODUCER_ADMIN'),('${USER_D}','${ORG_D}','DISTRIBUTOR_ADMIN');`);
});
afterAll(() => db.close());
beforeEach(() => receipts.clear());

describe("format ID", () => {
  it("menerima ID seed dan menolak teks bebas", async () => {
    expect(z.guid().safeParse(CATEGORY).success).toBe(true);
    await expect(register()).resolves.toHaveProperty("batchId");
    await expect(prepareChainCall(A(), producer, "bukan-id")).rejects.toMatchObject({
      code: "INPUT_INVALID",
    });
  });
});

describe("pengajuan ulang serah terima", () => {
  it("setelah dibatalkan menghasilkan intent dan referensi baru; pengajuan ganda tetap ditolak", async () => {
    const batch = await register();
    const first = await initiateHandoff(handoffInput(batch.batchId), A(), producer);
    await cancelHandoff(batch.batchId, A(), producer);
    const second = await initiateHandoff(handoffInput(batch.batchId), A(), producer);
    expect(second.intentId).not.toBe(first.intentId);
    expect(second.transactionReferenceId).not.toBe(first.transactionReferenceId);
    await expect(initiateHandoff(handoffInput(batch.batchId), A(), producer)).rejects.toMatchObject(
      { name: "ActionError" },
    );
  });
});

describe("pengiriman bukti", () => {
  it("hanya pelaku yang dapat menyiapkan dan mencatat transaksinya", async () => {
    const batch = await register();
    await expect(
      prepareChainCall(A(), distributor, batch.transactionReferenceId),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      recordChainTransaction(A(), distributor, batch.transactionReferenceId, nextHash()),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const call = await prepareChainCall(A(), producer, batch.transactionReferenceId);
    expect(call).toMatchObject({ to: LEDGER, chainId: 31337, from: WALLET_P, txHash: null });
  });

  it("menjaga urutan dan mengizinkan penerima dari organisasi lain", async () => {
    const batch = await register();
    const intent = await initiateHandoff(handoffInput(batch.batchId), A(), producer);
    const confirmed = await confirmHandoff(batch.batchId, A(), distributor);
    await expect(
      prepareChainCall(A(), producer, intent.transactionReferenceId),
    ).rejects.toMatchObject({ code: "CHAIN_ORDER" });
    await markConfirmed(batch.transactionReferenceId);
    await prepareChainCall(A(), producer, intent.transactionReferenceId);
    await expect(
      prepareChainCall(A(), distributor, confirmed.transactionReferenceId),
    ).rejects.toMatchObject({ code: "CHAIN_ORDER" });
    await markConfirmed(intent.transactionReferenceId);
    await expect(
      prepareChainCall(A(), distributor, confirmed.transactionReferenceId),
    ).resolves.toMatchObject({ from: WALLET_D });
  });

  it("pengajuan yang batal sebelum terkirim tidak memblokir pengajuan baru", async () => {
    const batch = await register();
    await markConfirmed(batch.transactionReferenceId);
    const first = await initiateHandoff(handoffInput(batch.batchId), A(), producer);
    const cancelled = await cancelHandoff(batch.batchId, A(), producer);
    const second = await initiateHandoff(handoffInput(batch.batchId), A(), producer);
    await expect(
      prepareChainCall(A(), producer, first.transactionReferenceId),
    ).rejects.toMatchObject({ code: "INPUT_INVALID" });
    await expect(
      prepareChainCall(A(), producer, cancelled.transactionReferenceId),
    ).rejects.toMatchObject({ code: "CHAIN_ORDER" });
    await prepareChainCall(A(), producer, second.transactionReferenceId);
    const evidence = await listChainEvidence(A(), producer, batch.batchId);
    expect(evidence.filter((e) => e.canSubmit).map((e) => e.id)).toEqual([
      second.transactionReferenceId,
    ]);
  });

  it("pembatalan yang belum terkirim memblokir bila pengajuannya sudah di rantai", async () => {
    const batch = await register();
    await markConfirmed(batch.transactionReferenceId);
    const first = await initiateHandoff(handoffInput(batch.batchId), A(), producer);
    await db.query(
      "update transaction_references set chain_tx_hash = $2, chain_sync_status = 'CONFIRMED' where id = $1",
      [first.transactionReferenceId, nextHash()],
    );
    const cancelled = await cancelHandoff(batch.batchId, A(), producer);
    const second = await initiateHandoff(handoffInput(batch.batchId), A(), producer);
    await expect(
      prepareChainCall(A(), producer, second.transactionReferenceId),
    ).rejects.toMatchObject({ code: "CHAIN_ORDER" });
    await prepareChainCall(A(), producer, cancelled.transactionReferenceId);
  });

  it("receipt batch lain ditolak; transaksi gagal dapat dikirim ulang", async () => {
    const batch = await register();
    const other = await register();
    const foreign = nextHash();
    const event = events.encodeEventLog("BatchRegistered", [
      other.chainBatchKey,
      `0x${"0".repeat(64)}`,
      WALLET_P,
      1,
    ]);
    receipts.set(foreign, {
      status: 1,
      blockNumber: 1,
      to: LEDGER,
      logs: [{ address: LEDGER, topics: event.topics, data: event.data }],
    });
    await expect(
      recordChainTransaction(A(), producer, batch.transactionReferenceId, foreign),
    ).rejects.toMatchObject({ code: "INPUT_INVALID" });

    const pending = nextHash();
    const id = batch.transactionReferenceId;
    expect(await recordChainTransaction(A(), producer, id, pending)).toEqual({ status: "PENDING" });
    expect((await prepareChainCall(A(), producer, id)).txHash).toBe(pending);
    receipts.set(pending, { status: 0, blockNumber: 2, to: LEDGER, logs: [] });
    expect(await recordChainTransaction(A(), producer, id, pending)).toEqual({ status: "FAILED" });
    expect((await prepareChainCall(A(), producer, id)).txHash).toBeNull();
    expect(await recordChainTransaction(A(), producer, id, nextHash())).toEqual({
      status: "PENDING",
    });
  });
});
