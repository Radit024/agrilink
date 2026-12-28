import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb, asService } from "../helpers/pglite";
import { pgliteAdapter } from "@/server/actions/invitations";
import { registerBatch } from "@/server/actions/batches";
import { updateAlertFollowup } from "@/server/actions/alert-followups";
import { listAlertCenter } from "@/server/queries/alerts";
import type { Session, Membership } from "@/server/auth/session";

vi.mock("server-only", () => ({}));

let db: PGlite;
const A = pgliteAdapter as (db: PGlite) => ReturnType<typeof pgliteAdapter>;

const ORG_PRODUCER = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
const ORG_DISTRIBUTOR = "c9bf9e57-1685-4c89-bafb-ff14af961f90";
const USER_PRODUCER = "1c9d9e57-6f0f-4c2b-9a3d-3f2a6b1c8d02";
const USER_DISTRIBUTOR = "1c9d9e57-6f0f-4c2b-9a3d-3f2a6b1c8d03";
const CATEGORY = "2c9d9e57-6f0f-4c2b-9a3d-3f2a6b1c8d05";
const PROFILE = "3c9d9e57-6f0f-4c2b-9a3d-3f2a6b1c8d06";

const WALLET_PRODUCER = "0x1111111111111111111111111111111111111111";
const WALLET_DISTRIBUTOR = "0x2222222222222222222222222222222222222222";

const memProducer: Membership = {
  orgId: ORG_PRODUCER,
  orgName: "Produsen",
  role: "PRODUCER_ADMIN",
};
const memDistributor: Membership = {
  orgId: ORG_DISTRIBUTOR,
  orgName: "Dist",
  role: "DISTRIBUTOR_ADMIN",
};

function sessionOf(userId: string, wallet: string, memberships: Membership[]): Session {
  return {
    user: {
      id: userId,
      did: `did:privy:${userId}`,
      displayName: "Test",
      email: null,
      walletAddress: wallet,
      mfaVerified: true,
      status: "ACTIVE",
    },
    memberships,
  };
}

let batchId = "";

beforeAll(async () => {
  db = await createTestDb();
  await asService(
    db,
    `insert into orgs (id, name, kind) values
     ('${ORG_PRODUCER}','Produsen','PRODUCER'),
     ('${ORG_DISTRIBUTOR}','Distributor','DISTRIBUTOR')`,
  );
  await asService(
    db,
    `insert into monitoring_parameter_definitions (code, unit, value_kind) values
    ('TEMPERATURE','°C','NUMBER'),('HUMIDITY','%RH','NUMBER')`,
  );
  await asService(
    db,
    `insert into product_categories (id, org_id, name, handling_mode) values
     ('${CATEGORY}','${ORG_PRODUCER}','Susu Pasteurisasi','COLD_CHAIN')`,
  );
  await asService(
    db,
    `insert into monitoring_profiles (id, category_id, version, stale_after_seconds)
     values ('${PROFILE}','${CATEGORY}',1,900)`,
  );
  await asService(
    db,
    `insert into profile_parameter_rules (profile_id, parameter_code, required, min_value_ppm, max_value_ppm, tolerance_seconds, severity)
     values ('${PROFILE}','TEMPERATURE',true,2000000,6000000,900,'CRITICAL')`,
  );
  await asService(
    db,
    `insert into app_users (id, privy_did, display_name, wallet_address, mfa_verified, status) values
     ('${USER_PRODUCER}','did:privy:producer','Admin Produsen','${WALLET_PRODUCER}',true,'ACTIVE'),
     ('${USER_DISTRIBUTOR}','did:privy:distributor','Admin Distributor','${WALLET_DISTRIBUTOR}',true,'ACTIVE')`,
  );
  await asService(
    db,
    `insert into memberships (user_id, org_id, role) values
     ('${USER_PRODUCER}','${ORG_PRODUCER}','PRODUCER_ADMIN'),
     ('${USER_DISTRIBUTOR}','${ORG_DISTRIBUTOR}','DISTRIBUTOR_ADMIN')`,
  );

  const r = await registerBatch(
    {
      categoryId: CATEGORY,
      profileId: PROFILE,
      batchCode: "BATCH-ALERT-001",
      custodianWallet: WALLET_PRODUCER,
    },
    A(db),
    sessionOf(USER_PRODUCER, WALLET_PRODUCER, [memProducer]),
  );
  batchId = r.batchId;
});

afterAll(async () => {
  await db.close();
});

/** Dua pembacaan + evaluasi AT_RISK berulang dengan tanda tangan sama. */
async function seedRepeatedAlerts() {
  await asService(
    db,
    `insert into condition_readings (batch_id, source, scenario, idempotency_key, device_health, read_at)
     values ($1,'SIMULATOR','TEMP_EXCURSION','alert-read-1','ONLINE', now() - interval '2 hours'),
            ($1,'SIMULATOR','TEMP_EXCURSION','alert-read-2','ONLINE', now() - interval '1 hours'),
            ($1,'SIMULATOR','DOOR_PROLONGED','alert-read-3','ONLINE', now())`,
    [batchId],
  );
  await asService(
    db,
    `insert into condition_evaluations (batch_id, condition_status, data_quality_status, reasons, operational_alerts, created_at)
     values
      ($1,'AT_RISK','AVAILABLE','["OUT_OF_RANGE","AT_RISK: Suhu 8.4°C melebihi ambang batas kritis (6.0°C)"]','[]'::jsonb, now() - interval '2 hours'),
      ($1,'AT_RISK','AVAILABLE','["OUT_OF_RANGE","AT_RISK: Suhu 8.1°C melebihi ambang batas kritis (6.0°C)"]','[]'::jsonb, now() - interval '1 hours'),
      ($1,'AT_RISK','AVAILABLE','["OUT_OF_RANGE"]','["DOOR_OPEN"]'::jsonb, now())`,
    [batchId],
  );
  // ingest pipeline memperbarui status batch saat evaluasi — tiru di sini
  await asService(
    db,
    "update batches set condition_status = 'AT_RISK', data_quality_status = 'AVAILABLE' where id = $1",
    [batchId],
  );
}

describe("Pusat peringatan: tindak lanjut penanganan", () => {
  it("menolak input tidak valid", async () => {
    await expect(
      updateAlertFollowup(
        { batchId: "bukan-uuid", category: "AT_RISK", alertKey: "OUT_OF_RANGE", status: "BARU" },
        A(db),
        sessionOf(USER_PRODUCER, WALLET_PRODUCER, [memProducer]),
      ),
    ).rejects.toMatchObject({ code: "INPUT_INVALID" });
  });

  it("menolak mutasi lintas organisasi (BATCH_FORBIDDEN)", async () => {
    await seedRepeatedAlerts();
    await expect(
      updateAlertFollowup(
        { batchId, category: "AT_RISK", alertKey: "OUT_OF_RANGE", status: "BARU" },
        A(db),
        sessionOf(USER_DISTRIBUTOR, WALLET_DISTRIBUTOR, [memDistributor]),
      ),
    ).rejects.toMatchObject({ code: "BATCH_FORBIDDEN" });
  });

  it("menolak peringatan yang tidak tercatat pada batch (NOT_FOUND)", async () => {
    await expect(
      updateAlertFollowup(
        { batchId, category: "AT_RISK", alertKey: "TIDAK_PERNAH_TERCATAT", status: "BARU" },
        A(db),
        sessionOf(USER_PRODUCER, WALLET_PRODUCER, [memProducer]),
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("alur BARU → DITINJAU → SELESAI pada satu baris, riwayat append-only", async () => {
    const s = sessionOf(USER_PRODUCER, WALLET_PRODUCER, [memProducer]);
    const input = {
      batchId,
      category: "AT_RISK" as const,
      alertKey: "OUT_OF_RANGE",
      note: "hubungi penyedia pendingin",
    };

    const first = await updateAlertFollowup({ ...input, status: "DITINJAU" }, A(db), s);
    expect(first.status).toBe("DITINJAU");

    const second = await updateAlertFollowup({ ...input, status: "SELESAI" }, A(db), s);
    expect(second.id).toBe(first.id);

    const rows = await asService<{ id: string; status: string; latest_note: string | null }>(
      db,
      `select id, status, latest_note from alert_followups
       where batch_id = $1 and category = 'AT_RISK' and alert_key = 'OUT_OF_RANGE'`,
      [batchId],
    );
    expect(rows).toHaveLength(1); // dedup: satu gangguan → satu tugas
    expect(rows[0].status).toBe("SELESAI");
    expect(rows[0].latest_note).toBe("hubungi penyedia pendingin");

    const history = await asService<{ from_status: string | null; to_status: string }>(
      db,
      `select from_status, to_status from alert_followup_history
       where followup_id = $1 order by created_at asc`,
      [first.id],
    );
    expect(history.map((h) => h.to_status)).toEqual(["DITINJAU", "SELESAI"]);
    expect(history[0].from_status).toBeNull();
    expect(history[1].from_status).toBe("DITINJAU");

    // Status penanganan tidak mengubah hasil evaluasi batch
    const batch = await asService<{ condition_status: string }>(
      db,
      "select condition_status from batches where id = $1",
      [batchId],
    );
    expect(batch[0].condition_status).toBe("AT_RISK");
  });

  it("peringatan operasional terkelompok per kode alert", async () => {
    const s = sessionOf(USER_PRODUCER, WALLET_PRODUCER, [memProducer]);
    const res = await updateAlertFollowup(
      {
        batchId,
        category: "OPERATIONAL",
        alertKey: "DOOR_OPEN",
        status: "BARU",
      },
      A(db),
      s,
    );
    expect(res.status).toBe("BARU");
  });

  it("pusat peringatan menggabungkan gangguan berulang dan menampilkan status penanganan", async () => {
    const s = sessionOf(USER_PRODUCER, WALLET_PRODUCER, [memProducer]);
    const result = await listAlertCenter(A(db), s, { periodDays: 14 });

    const atRisk = result.items.filter((i) => i.category === "AT_RISK");
    expect(atRisk.length).toBe(1); // dua evaluasi tanda tangan sama → satu tugas
    expect(atRisk[0].status).toBe("SELESAI");
    expect(atRisk[0].history.length).toBeGreaterThanOrEqual(2);
    expect(atRisk[0].isOpen).toBe(true); // evaluasi terakhir masih AT_RISK
    expect(atRisk[0].urgency).toBe("KRITIS");

    const door = result.items.filter((i) => i.category === "OPERATIONAL");
    expect(door.length).toBe(1);
    expect(door[0].alertKey).toBe("DOOR_OPEN");
    expect(door[0].status).toBe("BARU");
    expect(door[0].urgency).toBe("INFO");

    expect(result.counts.selesai).toBeGreaterThanOrEqual(1);
    expect(result.counts.baru).toBeGreaterThanOrEqual(1);
    expect(result.counts.open).toBeGreaterThanOrEqual(1);
  });

  it("filter status penanganan hanya mengembalikan status yang dipilih", async () => {
    const s = sessionOf(USER_PRODUCER, WALLET_PRODUCER, [memProducer]);
    const selesai = await listAlertCenter(A(db), s, { periodDays: 14, status: "SELESAI" });
    expect(selesai.items.every((i) => i.status === "SELESAI")).toBe(true);
    expect(selesai.items.length).toBeGreaterThanOrEqual(1);

    const kosong = await listAlertCenter(A(db), s, {
      periodDays: 1,
      status: "DITINJAU",
    });
    expect(kosong.items.every((i) => i.status === "DITINJAU")).toBe(true);
  });

  it("organisasi lain tidak melihat peringatan batch ini", async () => {
    const s = sessionOf(USER_DISTRIBUTOR, WALLET_DISTRIBUTOR, [memDistributor]);
    const result = await listAlertCenter(A(db), s, { periodDays: 14 });
    expect(result.items).toHaveLength(0);
    expect(result.counts.total).toBe(0);
  });
});
