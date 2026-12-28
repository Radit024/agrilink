import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createTestDb } from "../helpers/pglite";
import { pgliteAdapter, createManagedInvitation } from "@/server/actions/invitations";
import { createOrganizationProfile, assignPointUser } from "@/server/actions/organization-setup";
import { listAllOrganizations, listAllUsersWithRoles } from "@/server/queries/user-roles";
import { listHandoffs, getReportMetrics } from "@/server/queries/internal";
import { listAlertCenter } from "@/server/queries/alerts";
import { getPublicBatchByPublicId } from "@/server/actions/public-batch";
import type { Session } from "@/server/auth/session";
import { hash } from "@node-rs/argon2";
import { verifyAccess } from "@/server/actions/access";
vi.mock("server-only", () => ({}));

let db: PGlite;
const ids = Array.from(
  { length: 10 },
  (_, i) => `90000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
);
const [orgA, orgB, orgC, userA, userB, pointA, pointB, batch, reading] = ids;
const session: Session = {
  user: {
    id: userA,
    did: "did:privy:audit",
    displayName: "Admin A",
    email: null,
    walletAddress: "0x" + "1".repeat(40),
    status: "ACTIVE",
    mfaVerified: true,
  },
  memberships: [{ orgId: orgA, orgName: "Produsen A", role: "PRODUCER_ADMIN" }],
};
const input = {
  orgId: orgA,
  name: "Susu",
  handlingMode: "COLD_CHAIN",
  staleAfterSeconds: 900,
  rules: [
    {
      code: "TEMPERATURE",
      required: true,
      min: "0",
      max: "6.000001",
      toleranceSeconds: 30,
      severity: "CRITICAL",
    },
  ],
};
let profileId: string;
let categoryId: string;

beforeAll(async () => {
  db = await createTestDb();
  await db.query(
    `insert into orgs (id,name,kind) values ($1,'Produsen A','PRODUCER'),($2,'Distributor B','DISTRIBUTOR'),($3,'Retailer C','RETAILER')`,
    [orgA, orgB, orgC],
  );
  await db.query(
    `insert into app_users (id,privy_did,display_name,status,wallet_address) values ($1,'did:privy:audit','Admin A','ACTIVE',$3),($2,'did:privy:other','Admin B','ACTIVE',$4)`,
    [userA, userB, session.user.walletAddress, "0x" + "2".repeat(40)],
  );
  await db.query(
    `insert into memberships (user_id,org_id,role) values ($1,$3,'PRODUCER_ADMIN'),($2,$4,'DISTRIBUTOR_ADMIN')`,
    [userA, userB, orgA, orgB],
  );
  await db.query(
    `insert into monitoring_parameter_definitions (code,unit,value_kind) values ('TEMPERATURE','°C','NUMBER')`,
  );
  await db.query(
    `insert into distribution_points (id,org_id,public_name) values ($1,$3,'Titik A'),($2,$4,'Titik B')`,
    [pointA, pointB, orgA, orgB],
  );
});
afterAll(async () => db.close());

describe("organization setup and authority", () => {
  it("creates category, exact fixed-point rules and successive profile versions atomically", async () => {
    profileId = (await createOrganizationProfile(input, pgliteAdapter(db), session)).id;
    const profiles = await db.query<{ category_id: string }>(
      `select category_id from monitoring_profiles where id = $1`,
      [profileId],
    );
    categoryId = profiles.rows[0].category_id;
    const rules = await db.query<{ max_value_ppm: bigint }>(
      `select max_value_ppm from profile_parameter_rules where profile_id = $1`,
      [profileId],
    );
    expect(String(rules.rows[0].max_value_ppm)).toBe("6000001");
    await createOrganizationProfile({ ...input, categoryId }, pgliteAdapter(db), session);
    const versions = await db.query<{ version: number }>(
      `select version from monitoring_profiles where category_id = $1 order by version`,
      [categoryId],
    );
    expect(versions.rows.map((p) => p.version)).toEqual([1, 2]);
  });
  it("rejects foreign org, non-admin, inverted bounds and missing cold-chain temperature", async () => {
    const adapter = pgliteAdapter(db);
    await expect(
      createOrganizationProfile({ ...input, orgId: orgB }, adapter, session),
    ).rejects.toMatchObject({ code: "ROLE_REQUIRED" });
    await expect(
      createOrganizationProfile(input, adapter, {
        ...session,
        memberships: [{ ...session.memberships[0], role: "FACTORY_STAFF" }],
      }),
    ).rejects.toMatchObject({ code: "ROLE_REQUIRED" });
    await expect(
      createOrganizationProfile(
        { ...input, rules: [{ ...input.rules[0], min: "7" }] },
        adapter,
        session,
      ),
    ).rejects.toMatchObject({ code: "INPUT_INVALID" });
    await expect(
      createOrganizationProfile(
        { ...input, rules: [{ ...input.rules[0], code: "HUMIDITY" }] },
        adapter,
        session,
      ),
    ).rejects.toMatchObject({ code: "INPUT_INVALID" });
  });
  it("assigns only active users of the point organization, idempotently", async () => {
    const adapter = pgliteAdapter(db);
    await assignPointUser({ userId: userA, pointId: pointA, assigned: true }, adapter, session);
    await assignPointUser({ userId: userA, pointId: pointA, assigned: true }, adapter, session);
    expect((await db.query(`select * from point_assignments`)).rows).toHaveLength(1);
    await expect(
      assignPointUser({ userId: userB, pointId: pointA, assigned: true }, adapter, session),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      assignPointUser({ userId: userA, pointId: pointB, assigned: true }, adapter, session),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("scopes directories and does not let organization admins grant contract or foreign roles", async () => {
    const adapter = pgliteAdapter(db);
    expect((await listAllOrganizations(adapter, session)).map((o) => o.id)).toEqual([orgA]);
    expect((await listAllUsersWithRoles(adapter, session)).users.map((u) => u.id)).toEqual([userA]);
    for (const role of ["CONTRACT_ADMIN", "RETAILER_ADMIN"] as const)
      await expect(
        createManagedInvitation(
          { email: "new@example.test", orgId: orgA, role, ttlHours: 48 },
          adapter,
          session,
        ),
      ).rejects.toMatchObject({ code: "INVALID" });
    await expect(
      createManagedInvitation(
        { email: "new@example.test", orgId: orgA, role: "FACTORY_STAFF", ttlHours: 48 },
        adapter,
        { ...session, memberships: [{ ...session.memberships[0], role: "CONTRACT_ADMIN" }] },
      ),
    ).rejects.toMatchObject({ code: "INVALID" });
  });
});

describe("historical evidence and actionable handoffs", () => {
  beforeAll(async () => {
    await db.query(
      `insert into batches (id,org_id,category_id,profile_id,batch_code,public_id,chain_batch_key,profile_snapshot,condition_status) values ($1,$2,$3,$4,'AUDIT','1234-5678-9ABC-DEFG','audit-key',$5,'COMPLIANT')`,
      [
        batch,
        orgA,
        categoryId,
        profileId,
        JSON.stringify({
          handlingMode: "COLD_CHAIN",
          version: 1,
          staleAfterSeconds: 900,
          rules: [{ code: "TEMPERATURE", required: true, min: 0, max: 6000000 }],
        }),
      ],
    );
    await db.query(
      `insert into condition_readings (id,batch_id,source,scenario,idempotency_key,device_health,read_at) values ($1,$2,'SIMULATOR','NORMAL','audit-reading','ONLINE',now()-interval '40 days')`,
      [reading, batch],
    );
    await db.query(
      `insert into handoff_intents (batch_id,from_stage,to_stage,sender_user_id,sender_wallet,recipient_wallet,recipient_org_id,status,idempotency_key,expires_at,initiated_at,confirmed_at) values ($1,0,1,$2,$3,$4,$5,'CONFIRMED','audit-first',now()-interval '38 days',now()-interval '40 days',now()-interval '39 days'),($1,1,2,$6,$4,$7,$8,'PENDING','audit-second',now()-interval '1 hour',now()-interval '1 day',null)`,
      [
        batch,
        userA,
        session.user.walletAddress,
        "0x" + "2".repeat(40),
        orgB,
        userB,
        "0x" + "3".repeat(40),
        orgC,
      ],
    );
  });
  it("projects expired pending handoffs as inactive and retains distributor sender provenance", async () => {
    const rows = await listHandoffs(pgliteAdapter(db), session);
    expect(rows.find((r) => r.fromStage === 1)).toMatchObject({
      status: "EXPIRED",
      canConfirm: false,
      canCancel: false,
      senderOrgName: "Distributor B",
    });
  });

  it("evaluates WIB weekday and exact schedule bounds across the UTC date boundary", async () => {
    const codeHash = await hash("audit-code", { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    await db.query(
      `insert into access_codes (batch_id, point_id, code_hash, valid_from, valid_until) values ($1,$2,$3,'2026-10-25T00:00:00Z','2026-10-27T00:00:00Z')`,
      [batch, pointA, codeHash],
    );
    await db.query(
      `insert into distribution_point_schedules (point_id, weekday, start_time, end_time) values ($1,1,'00:00','00:30')`,
      [pointA],
    );
    const input = { publicId: "1234-5678-9ABC-DEFG", code: "audit-code", locationId: pointA };
    // Sunday 17:00 UTC is Monday 00:00 WIB.
    expect(
      (
        await verifyAccess(input, pgliteAdapter(db), session, "test-wib", {
          scheduleNow: new Date("2026-10-25T17:00:00Z"),
        })
      ).result,
    ).toBe("SAH");
    expect(
      (
        await verifyAccess(input, pgliteAdapter(db), session, "test-wib", {
          scheduleNow: new Date("2026-10-25T17:30:00Z"),
        })
      ).result,
    ).toBe("SAH");
    expect(
      (
        await verifyAccess(input, pgliteAdapter(db), session, "test-wib", {
          scheduleNow: new Date("2026-10-25T17:30:01Z"),
        })
      ).result,
    ).toBe("ANOMALI");
  });
  it("does not expose pending or malformed chain hashes as public references; old readings unavailable", async () => {
    await db.query(
      `insert into transaction_references (batch_id,event_type,chain_tx_hash,chain_sync_status,idempotency_key) values ($1,'BATCH_REGISTERED',$2,'CONFIRMED','bad-hash'),($1,'BATCH_REGISTERED',$3,'PENDING','pending-hash')`,
      [batch, "0xbad", "0x" + "a".repeat(64)],
    );
    expect(await getPublicBatchByPublicId(pgliteAdapter(db), "1234-5678-9ABC-DEFG")).toMatchObject({
      chainTxHash: null,
      dataQualityStatus: "DATA_UNAVAILABLE",
    });
    await db.query(
      `update transaction_references set chain_sync_status = 'CONFIRMED' where idempotency_key = 'pending-hash'`,
    );
    expect(
      (await getPublicBatchByPublicId(pgliteAdapter(db), "1234-5678-9ABC-DEFG"))?.chainTxHash,
    ).toBe("0x" + "a".repeat(64));
  });
  it("filters report evidence and makes old alerts reachable through all history", async () => {
    await db.query(`update transaction_references set created_at = now()-interval '40 days'`);
    expect((await getReportMetrics(pgliteAdapter(db), session, 14)).evidence).toEqual([]);
    await db.query(
      `insert into condition_evaluations (batch_id,condition_status,data_quality_status,reasons,operational_alerts,created_at) values ($1,'AT_RISK','AVAILABLE','["TEMPERATURE_HIGH"]','[]',now()-interval '40 days')`,
      [batch],
    );
    expect(
      (await listAlertCenter(pgliteAdapter(db), session, { periodDays: 14 })).items,
    ).toHaveLength(0);
    expect(
      (await listAlertCenter(pgliteAdapter(db), session, { periodDays: 0 })).items,
    ).toHaveLength(1);
  });
});
