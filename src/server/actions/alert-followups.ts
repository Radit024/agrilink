import { z } from "zod";
import { randomUUID } from "node:crypto";
import type { DbAdapter } from "./invitations";
import type { Session } from "../auth/session";
import { ActionError } from "./errors";
import { auditLog, newCorrelationId } from "../audit/log";

/**
 * Tindak lanjut peringatan (REKOMENDASI-FITUR §4.3) — status penanganan
 * off-chain, TERPISAH dari evaluasi kondisi batch. Alur:
 * BARU → DITINJAU → SELESAI (dan kembali BARU bila gangguan berulang).
 * Menandai selesai TIDAK mengubah condition_status/data_quality_status
 * batch; kondisi pulih ditentukan dari evaluasi data.
 */

export type AlertFollowupStatus = "BARU" | "DITINJAU" | "SELESAI";

export type AlertCategory = "AT_RISK" | "DATA_UNAVAILABLE" | "OPERATIONAL";

export const ALERT_CATEGORY_VALUES: AlertCategory[] = [
  "AT_RISK",
  "DATA_UNAVAILABLE",
  "OPERATIONAL",
];

export const ALERT_STATUS_VALUES: AlertFollowupStatus[] = ["BARU", "DITINJAU", "SELESAI"];

const updateSchema = z.object({
  batchId: z.guid(),
  category: z.enum(ALERT_CATEGORY_VALUES),
  alertKey: z.string().min(1).max(240),
  parameterCode: z
    .string()
    .refine(
      (v) =>
        v === "" || ["TEMPERATURE", "HUMIDITY", "SHOCK_LEVEL", "DOOR_OPEN_DURATION"].includes(v),
    )
    .optional(),
  status: z.enum(ALERT_STATUS_VALUES),
  note: z.string().max(500).optional(),
});

const LOOKBACK_DAYS = 90;

/** Cek peringatan benar-benar muncul pada batch (dasar validasi mutasi). */
async function alertExists(
  db: DbAdapter,
  batchId: string,
  category: AlertCategory,
  alertKey: string,
): Promise<boolean> {
  if (category === "OPERATIONAL") {
    const rows = await db.query<{ n: number }>(
      `select count(*)::int as n from condition_evaluations
       where batch_id = $1 and created_at >= now() - ($2::int * interval '1 day')
         and exists (
           select 1 from jsonb_array_elements_text(operational_alerts) a
           where a = $3 or a like $3 || ':%'
         )`,
      [batchId, LOOKBACK_DAYS, alertKey],
    );
    return (rows[0]?.n ?? 0) > 0;
  }
  const column = category === "AT_RISK" ? "condition_status" : "data_quality_status";
  const value = category === "AT_RISK" ? "AT_RISK" : "DATA_UNAVAILABLE";
  const rows = await db.query<{ n: number }>(
    `select count(*)::int as n from condition_evaluations
     where batch_id = $1 and created_at >= now() - ($2::int * interval '1 day')
       and ${column} = $3
       and (reasons::jsonb->>0) = $4`,
    [batchId, LOOKBACK_DAYS, value, alertKey],
  );
  return (rows[0]?.n ?? 0) > 0;
}

export interface AlertFollowupResult {
  id: string;
  status: AlertFollowupStatus;
}

/**
 * Mutasi status penanganan. Otorisasi: sesi wajib aktif, batch harus
 * dalam cakupan organisasi user (owner atau kustodian saat ini), dan
 * peringatan harus benar-benar tercatat pada batch tersebut.
 */
export async function updateAlertFollowup(
  input: unknown,
  db: DbAdapter,
  session: Session,
): Promise<AlertFollowupResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) throw new ActionError("INPUT_INVALID");
  if (session.memberships.length === 0) throw new ActionError("ROLE_REQUIRED");
  const { batchId, category, alertKey, status, note } = parsed.data;
  const parameterCode = parsed.data.parameterCode ?? "";

  const batch = await db.query<{
    id: string;
    org_id: string;
    custodian_org_id: string | null;
  }>(`select id, org_id, custodian_org_id from batches where id = $1`, [batchId]);
  if (batch.length === 0) throw new ActionError("NOT_FOUND");
  const authorized = session.memberships.some(
    (m) => m.orgId === batch[0].org_id || m.orgId === batch[0].custodian_org_id,
  );
  if (!authorized) throw new ActionError("BATCH_FORBIDDEN");

  const exists = await alertExists(db, batchId, category, alertKey);
  if (!exists) throw new ActionError("NOT_FOUND");

  const existing = await db.query<{ id: string; status: string }>(
    `select id, status from alert_followups
     where batch_id = $1 and category = $2 and alert_key = $3`,
    [batchId, category, alertKey],
  );

  const correlationId = newCorrelationId();
  let followupId: string;
  let fromStatus: string | null;

  if (existing.length > 0) {
    followupId = existing[0].id;
    fromStatus = existing[0].status;
    await db.query(
      `update alert_followups
       set status = $2, latest_note = $3, handled_by_app_user = $4,
           parameter_code = case when $5 = '' then parameter_code else $5 end,
           updated_at = now()
       where id = $1`,
      [followupId, status, note?.trim() || null, session.user.id, parameterCode],
    );
  } else {
    followupId = randomUUID();
    fromStatus = null;
    await db.query(
      `insert into alert_followups
         (id, batch_id, category, alert_key, parameter_code, status, latest_note,
          handled_by_app_user, first_alert_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())`,
      [
        followupId,
        batchId,
        category,
        alertKey,
        parameterCode,
        status,
        note?.trim() || null,
        session.user.id,
      ],
    );
  }

  // Riwayat append-only — pembaruan bersamaan tidak menghilangkan catatan.
  await db.query(
    `insert into alert_followup_history (followup_id, from_status, to_status, note, actor_user_id)
     values ($1, $2, $3, $4, $5)`,
    [followupId, fromStatus, status, note?.trim() || null, session.user.id],
  );

  await auditLog(
    db,
    correlationId,
    "ALERT_FOLLOWUP_UPDATED",
    {
      followupId,
      batchId,
      category,
      alertKey,
      parameterCode: parameterCode || null,
      fromStatus,
      toStatus: status,
    },
    session.user.did,
  );

  return { id: followupId, status };
}
