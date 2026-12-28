import { z } from "zod";
import type { DbAdapter } from "./invitations";
import type { Session } from "../auth/session";
import { managedOrganizationIds } from "../auth/organization-admin";
import { validateMonitoringProfile } from "@/modules/monitoring-profile";
import { ActionError } from "./errors";

const decimal = z
  .string()
  .trim()
  .regex(/^-?\d+(\.\d{1,6})?$/)
  .or(z.literal(""));
const profileInput = z.object({
  orgId: z.guid(),
  categoryId: z.guid().optional(),
  name: z.string().trim().min(2).max(100),
  handlingMode: z.enum(["COLD_CHAIN", "NON_COLD_CHAIN"]),
  staleAfterSeconds: z.number().int().min(1).max(604800),
  rules: z
    .array(
      z.object({
        code: z.enum(["TEMPERATURE", "HUMIDITY", "SHOCK_LEVEL", "DOOR_OPEN_DURATION"]),
        required: z.boolean(),
        min: decimal,
        max: decimal,
        toleranceSeconds: z.number().int().min(0).max(604800),
        severity: z.enum(["CRITICAL", "WARNING", "CONTEXT"]),
      }),
    )
    .min(1)
    .max(4),
});

/** Exact decimal parsing at the input boundary; no floating-point evaluation. */
function decimalPPM(value: string): bigint | undefined {
  if (!value) return undefined;
  const negative = value.startsWith("-");
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  const ppm = BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, "0"));
  if (ppm > BigInt(Number.MAX_SAFE_INTEGER)) throw new ActionError("INPUT_INVALID");
  return negative ? -ppm : ppm;
}

export async function createOrganizationProfile(input: unknown, db: DbAdapter, session: Session) {
  const data = profileInput.parse(input);
  if (!session.memberships.some((m) => m.orgId === data.orgId && m.role === "PRODUCER_ADMIN"))
    throw new ActionError("ROLE_REQUIRED");
  const rules = data.rules.map((r) => ({
    ...r,
    unit: "",
    min: decimalPPM(r.min),
    max: decimalPPM(r.max),
  }));
  if (
    validateMonitoringProfile({
      handlingMode: data.handlingMode,
      version: 1,
      staleAfterSeconds: data.staleAfterSeconds,
      rules,
    }).length
  )
    throw new ActionError("INPUT_INVALID");
  if (data.categoryId) {
    const category = await db.query<{ id: string }>(
      `select id from product_categories where id = $1 and org_id = $2 and handling_mode = $3`,
      [data.categoryId, data.orgId, data.handlingMode],
    );
    if (!category.length) throw new ActionError("NOT_FOUND");
  }
  const definitions = await db.query<{ code: string }>(
    `select code from monitoring_parameter_definitions where code = any($1::text[])`,
    [rules.map((r) => r.code)],
  );
  if (definitions.length !== rules.length) throw new ActionError("INPUT_INVALID");
  // Single statement: category, new immutable version and all rules succeed together.
  const result = await db.query<{ id: string }>(
    `with new_category as (
       insert into product_categories (org_id, name, handling_mode)
       select $1, $2, $3::handling_mode where $4::uuid is null returning id
     ), target as (select id from new_category union all select $4::uuid where $4::uuid is not null),
     profile as (
       insert into monitoring_profiles (category_id, version, stale_after_seconds)
       select t.id, coalesce((select max(p.version) from monitoring_profiles p where p.category_id = t.id), 0) + 1, $5
       from target t returning id
     ), rules as (
       insert into profile_parameter_rules (profile_id, parameter_code, required, min_value_ppm, max_value_ppm, tolerance_seconds, severity)
       select p.id, r.code, r.required, r.min, r.max, r.tolerance, r.severity
       from profile p cross join jsonb_to_recordset($6::jsonb) as r(code text, required boolean, min bigint, max bigint, tolerance int, severity text)
     ) select id from profile`,
    [
      data.orgId,
      data.name,
      data.handlingMode,
      data.categoryId ?? null,
      data.staleAfterSeconds,
      JSON.stringify(
        rules.map((r) => ({
          code: r.code,
          required: r.required,
          min: r.min?.toString() ?? null,
          max: r.max?.toString() ?? null,
          tolerance: r.toleranceSeconds,
          severity: r.severity,
        })),
      ),
    ],
  );
  return result[0];
}

export async function assignPointUser(input: unknown, db: DbAdapter, session: Session) {
  const data = z
    .object({ pointId: z.guid(), userId: z.guid(), assigned: z.boolean() })
    .parse(input);
  const orgIds = managedOrganizationIds(session);
  const target = await db.query<{ id: string }>(
    `select p.id from distribution_points p where p.id = $1 and p.org_id = any($3::uuid[])
     and exists (select 1 from memberships m join app_users u on u.id = m.user_id
       where m.org_id = p.org_id and m.user_id = $2 and u.status = 'ACTIVE' and m.role != 'CONTRACT_ADMIN')`,
    [data.pointId, data.userId, orgIds],
  );
  if (!target.length) throw new ActionError("NOT_FOUND");
  if (data.assigned)
    await db.query(
      `insert into point_assignments (user_id, point_id) values ($1, $2) on conflict do nothing`,
      [data.userId, data.pointId],
    );
  else
    await db.query(`delete from point_assignments where user_id = $1 and point_id = $2`, [
      data.userId,
      data.pointId,
    ]);
  return { ok: true };
}
