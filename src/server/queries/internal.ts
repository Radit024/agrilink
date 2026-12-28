import { profileSnapshotView } from "@/modules/monitoring-profile/snapshot-view";
import { assessDataAvailability } from "@/modules/condition-policy/data-availability";
import "server-only";
import type { DbAdapter } from "../actions/invitations";
import type { Session } from "../auth/session";

/**
 * Query layer untuk layar internal (Fase I). Semua query membaca melalui
 * backend setelah sesi diverifikasi; organisasi disaring berdasarkan
 * membership sesi (IDOR guard di sini, bukan hanya di UI).
 */

export interface DashboardMetrics {
  activeBatches: number;
  awaitingReception: number;
  compliant: number;
  atRisk: number;
  inDistribution: number;
  registeredToday: number;
  activePointsCount: number;
  totalPointsCount: number;
  sahAttempts: number;
  tidakSahAttempts: number;
  anomaliAttempts: number;
  pendingIncomingHandoffsCount?: number;
  pendingIncomingItems?: Array<{
    batchId: string;
    batchCode: string;
    senderOrg: string;
    fromStage: number;
    initiatedAt: string;
  }>;
  attentionBatches: AttentionBatch[];
  conditionAlerts: ConditionAlert[];
  conditionTrend: Array<{ day: string; compliant: number; atRisk: number }>;
  handoffTrend: Array<{ day: string; dicatat: number; dikonfirmasi: number }>;
}

export interface AttentionBatch {
  id: string;
  batchCode: string;
  productName: string;
  distributionStatus: string;
  conditionStatus: string;
  dataQualityStatus: string;
  updatedAt: string;
}

export interface ConditionAlert {
  id: string;
  batchCode: string;
  reason: string;
  createdAt: string;
}

export async function getDashboardMetrics(
  db: DbAdapter,
  session: Session,
): Promise<DashboardMetrics> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) {
    return {
      activeBatches: 0,
      awaitingReception: 0,
      compliant: 0,
      atRisk: 0,
      inDistribution: 0,
      registeredToday: 0,
      activePointsCount: 0,
      totalPointsCount: 0,
      sahAttempts: 0,
      tidakSahAttempts: 0,
      anomaliAttempts: 0,
      attentionBatches: [],
      conditionAlerts: [],
      conditionTrend: [],
      handoffTrend: [],
    };
  }
  const params = orgIds.map((_, i) => `$${i + 1}`).join(",");
  // "orgIds" tuple — dipakai query di bawah
  void params;

  const counts = await db.query<{
    active_batches: number;
    in_distribution: number;
    compliant: number;
    at_risk: number;
    awaiting_reception: number;
    registered_today: number;
  }>(
    `select
       count(*) filter (where distribution_status <> 'SELESAI')::int as active_batches,
       count(*) filter (where distribution_status = 'DALAM_DISTRIBUSI')::int as in_distribution,
       count(*) filter (where condition_status = 'COMPLIANT')::int as compliant,
       count(*) filter (where condition_status = 'AT_RISK')::int as at_risk,
       count(*) filter (where pending_intent is not null)::int as awaiting_reception,
       count(*) filter (where created_at >= date_trunc('day', now()))::int as registered_today
     from (
       select b.*,
         (select i.id from handoff_intents i where i.batch_id = b.id and i.status = 'PENDING' and i.expires_at > now() limit 1) as pending_intent
       from batches b where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
     ) t`,
    [orgIds],
  );
  const c = counts[0];

  const attempts = await db.query<{
    sah: number;
    tidak_sah: number;
    anomali: number;
  }>(
    `select
       count(*) filter (where result = 'SAH')::int as sah,
       count(*) filter (where result = 'TIDAK_SAH')::int as tidak_sah,
       count(*) filter (where result = 'ANOMALI')::int as anomali
     from access_attempts a
     join batches b on b.id = a.batch_id
     where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[])) and a.attempted_at >= now() - interval '7 days'`,
    [orgIds],
  );
  const at = attempts[0];

  const attention = await db.query<{
    id: string;
    batch_code: string;
    distribution_status: string;
    condition_status: string;
    data_quality_status: string;
    updated_at: string;
    product_name: string;
  }>(
    `select b.id, b.batch_code, b.distribution_status, b.condition_status,
            b.data_quality_status, b.updated_at,
            coalesce(c.name, '') as product_name
     from batches b
     left join product_categories c on c.id = b.category_id
     where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
       and (b.condition_status = 'AT_RISK'
            or b.data_quality_status = 'DATA_UNAVAILABLE'
            or exists (select 1 from handoff_intents i where i.batch_id = b.id and i.status = 'PENDING' and i.expires_at > now()))
     order by b.updated_at desc
     limit 8`,
    [orgIds],
  );

  const alerts = await db.query<{
    id: string;
    batch_code: string;
    reason: string;
    created_at: string;
  }>(
    `select e.id, b.batch_code, e.reasons::text as reason, e.created_at
     from condition_evaluations e
     join batches b on b.id = e.batch_id
     where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
       and (e.reasons::text like '%AT_RISK%' or e.reasons::text like '%DATA_UNAVAILABLE%')
     order by e.created_at desc
     limit 6`,
    [orgIds],
  );

  const trend = await db.query<{
    day: string;
    compliant: number;
    at_risk: number;
  }>(
    `select to_char(d.day, 'YYYY-MM-DD') as day,
       count(e.id) filter (where e.condition_status = 'COMPLIANT')::int as compliant,
       count(e.id) filter (where e.condition_status = 'AT_RISK')::int as at_risk
     from generate_series(current_date - interval '13 days', current_date, interval '1 day') as d(day)
     left join condition_evaluations e
       on date_trunc('day', e.created_at) = d.day
       and e.batch_id in (select id from batches where org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[]))
     group by d.day order by d.day`,
    [orgIds],
  );

  const handoffTrend = await db.query<{
    day: string;
    initiated: number;
    confirmed: number;
  }>(
    `select to_char(d.day, 'YYYY-MM-DD') as day,
       count(i.id) filter (where i.status = 'PENDING')::int as initiated,
       count(i.id) filter (where i.status = 'CONFIRMED')::int as confirmed
     from generate_series(current_date - interval '13 days', current_date, interval '1 day') as d(day)
     left join handoff_intents i
       on date_trunc('day', i.initiated_at) = d.day
       and i.batch_id in (select id from batches where org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[]))
     group by d.day order by d.day`,
    [orgIds],
  );

  const pointCounts = await db.query<{
    total: number;
    active: number;
  }>(
    `select
       count(*)::int as total,
       count(*) filter (where is_active = true)::int as active
     from distribution_points
     where org_id = any($1::uuid[])`,
    [orgIds],
  );
  const pc = pointCounts[0] ?? { total: 0, active: 0 };

  const incoming = await db.query<{
    batch_id: string;
    batch_code: string;
    sender_org: string;
    from_stage: number;
    initiated_at: string;
  }>(
    `select b.id as batch_id, b.batch_code, so.name as sender_org, i.from_stage, i.initiated_at
     from handoff_intents i
     join batches b on b.id = i.batch_id
     left join orgs so on so.id = case when i.from_stage = 0 then b.org_id else (
       select previous.recipient_org_id from handoff_intents previous
       where previous.batch_id = i.batch_id and previous.status = 'CONFIRMED'
         and previous.to_stage = i.from_stage and previous.confirmed_at <= i.initiated_at
       order by previous.confirmed_at desc, previous.id desc limit 1
     ) end
     where i.recipient_org_id = any($1::uuid[]) and i.status = 'PENDING' and i.expires_at > now()
     order by i.initiated_at desc limit 3`,
    [orgIds],
  );
  const incomingCount = await db.query<{ n: number }>(
    `select count(*)::int as n from handoff_intents
     where recipient_org_id = any($1::uuid[]) and status = 'PENDING' and expires_at > now()`,
    [orgIds],
  );

  return {
    activeBatches: c.active_batches,
    awaitingReception: c.awaiting_reception,
    compliant: c.compliant,
    atRisk: c.at_risk,
    inDistribution: c.in_distribution,
    registeredToday: c.registered_today,
    activePointsCount: pc.active,
    totalPointsCount: pc.total,
    sahAttempts: at.sah,
    tidakSahAttempts: at.tidak_sah,
    anomaliAttempts: at.anomali,
    pendingIncomingHandoffsCount: incomingCount[0]?.n || 0,
    pendingIncomingItems: incoming.map((r) => ({
      batchId: r.batch_id,
      batchCode: r.batch_code,
      senderOrg: r.sender_org,
      fromStage: r.from_stage,
      initiatedAt: r.initiated_at,
    })),
    attentionBatches: attention.map((r) => ({
      id: r.id,
      batchCode: r.batch_code,
      productName: r.product_name,
      distributionStatus: r.distribution_status,
      conditionStatus: r.condition_status,
      dataQualityStatus: r.data_quality_status,
      updatedAt: r.updated_at,
    })),
    conditionAlerts: alerts.map((r) => ({
      id: r.id,
      batchCode: r.batch_code,
      reason: r.reason,
      createdAt: r.created_at,
    })),
    conditionTrend: trend.map((t) => ({
      day: t.day,
      compliant: t.compliant,
      atRisk: t.at_risk,
    })),
    handoffTrend: handoffTrend.map((t) => ({
      day: t.day,
      dicatat: t.initiated,
      dikonfirmasi: t.confirmed,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Batch list + filter                                                 */
/* ------------------------------------------------------------------ */

export interface BatchListItem {
  id: string;
  batchCode: string;
  publicId: string;
  categoryName: string;
  handlingMode: "COLD_CHAIN" | "NON_COLD_CHAIN";
  distributionStatus: string;
  conditionStatus: string;
  dataQualityStatus: string;
  chainSyncStatus: string;
  custodyStage: number;
  lastUpdate: string;
  lastPointName: string | null;
}

export interface BatchListFilters {
  mode?: "COLD_CHAIN" | "NON_COLD_CHAIN";
  distribution?: string;
  condition?: string;
  dataQuality?: string;
  q?: string;
}

export async function listBatches(
  db: DbAdapter,
  session: Session,
  filters: BatchListFilters = {},
): Promise<BatchListItem[]> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) return [];

  const rows = await db.query<{
    id: string;
    batch_code: string;
    public_id: string;
    category_name: string;
    handling_mode: string;
    distribution_status: string;
    condition_status: string;
    data_quality_status: string;
    chain_sync_status: string;
    custody_stage: number;
    updated_at: string;
    last_point: string | null;
  }>(
    `select b.id, b.batch_code, b.public_id, c.name as category_name, c.handling_mode,
            b.distribution_status, b.condition_status, b.data_quality_status,
            b.chain_sync_status, b.custody_stage, b.updated_at,
            (select p.public_name from handoff_records r
               join distribution_points p on p.id = (
                 select point_id from access_codes ac where ac.batch_id = b.id
                 order by ac.valid_until desc limit 1)
               where r.batch_id = b.id order by r.confirmed_at desc limit 1) as last_point
     from batches b join product_categories c on c.id = b.category_id
     where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
       and ($2::handling_mode is null or c.handling_mode = $2::handling_mode)
       and ($3::text is null or b.distribution_status = $3::text)
       and ($4::text is null or b.condition_status = $4::text)
       and ($5::text is null or b.data_quality_status = $5::text)
       and ($6::text is null or b.batch_code ilike '%' || $6::text || '%'
            or b.public_id ilike '%' || $6::text || '%'
            or c.name ilike '%' || $6::text || '%')
     order by
       case when b.condition_status = 'AT_RISK' then 0
            when b.data_quality_status = 'DATA_UNAVAILABLE' then 1
            else 2 end,
       b.updated_at desc
     limit 100`,
    [
      orgIds,
      filters.mode ?? null,
      filters.distribution ?? null,
      filters.condition ?? null,
      filters.dataQuality ?? null,
      filters.q ?? null,
    ],
  );

  return rows.map((r) => ({
    id: r.id,
    batchCode: r.batch_code,
    publicId: r.public_id,
    categoryName: r.category_name,
    handlingMode: r.handling_mode as "COLD_CHAIN" | "NON_COLD_CHAIN",
    distributionStatus: r.distribution_status,
    conditionStatus: r.condition_status,
    dataQualityStatus: r.data_quality_status,
    chainSyncStatus: r.chain_sync_status,
    custodyStage: r.custody_stage,
    lastUpdate: r.updated_at,
    lastPointName: r.last_point,
  }));
}

/* ------------------------------------------------------------------ */
/* Batch detail                                                        */
/* ------------------------------------------------------------------ */

export interface BatchDetail {
  id: string;
  batchCode: string;
  publicId: string;
  orgId: string;
  categoryName: string;
  handlingMode: "COLD_CHAIN" | "NON_COLD_CHAIN";
  distributionStatus: string;
  conditionStatus: string;
  dataQualityStatus: string;
  custodyStage: number;
  paused: boolean;
  createdAt: string;
  updatedAt: string;
  profileSnapshot: {
    handlingMode: string;
    version: number;
    staleAfterSeconds: number;
    rules: Array<{
      code: string;
      unit: string;
      required: boolean;
      minPPM: number | null;
      maxPPM: number | null;
      toleranceSeconds: number | null;
      severity: string;
    }>;
  } | null;
  latestEvaluation: {
    conditionStatus: string;
    dataQualityStatus: string;
    reasons: string[];
    alerts: string[];
    evaluatedAt: string;
  } | null;
  latestReading: {
    readAt: string;
    deviceHealth: string;
    values: Array<{ code: string; unit: string; valuePPM: string | null }>;
  } | null;
  evaluationHistory: Array<{
    id: string;
    conditionStatus: string;
    dataQualityStatus: string;
    reasons: string[];
    alerts: string[];
    evaluatedAt: string;
  }>;
  recentReadings: Array<{
    id: string;
    readAt: string;
    deviceHealth: string;
    scenario: string | null;
    values: Array<{ code: string; unit: string; valuePPM: string | null }>;
  }>;
  handoffs: Array<{
    fromStage: number;
    toStage: number;
    confirmedAt: string;
    pointName: string | null;
    senderName?: string | null;
    recipientName?: string | null;
    chainTxHash?: string | null;
  }>;
  pendingIntent: {
    id: string;
    toStage: number;
    expiresAt: string;
    status: string;
    senderName?: string | null;
    senderOrgName?: string | null;
    recipientName?: string | null;
    recipientOrgName?: string | null;
  } | null;
  chainSyncStatus: string;
  chainTxHash: string | null;
}

export async function getBatchDetail(
  db: DbAdapter,
  session: Session,
  batchId: string,
): Promise<BatchDetail | null> {
  const rows = await db.query<{
    id: string;
    batch_code: string;
    public_id: string;
    org_id: string;
    custodian_org_id: string | null;
    category_name: string;
    handling_mode: string;
    distribution_status: string;
    condition_status: string;
    data_quality_status: string;
    custody_stage: number;
    paused: boolean;
    created_at: string;
    updated_at: string;
    profile_snapshot: BatchDetail["profileSnapshot"];
    chain_sync_status: string;
  }>(
    `select b.id, b.batch_code, b.public_id, b.org_id, b.custodian_org_id, c.name as category_name,
            c.handling_mode, b.distribution_status, b.condition_status,
            b.data_quality_status, b.custody_stage, b.paused, b.created_at,
            b.updated_at, b.profile_snapshot, b.chain_sync_status
     from batches b join product_categories c on c.id = b.category_id
     where b.id = $1`,
    [batchId],
  );
  const b = rows[0];
  if (!b) return null;
  // IDOR guard: batch harus milik org pencipta atau org kustodian saat ini
  if (
    !session.memberships.some(
      (m) => m.orgId === b.org_id || (b.custodian_org_id && m.orgId === b.custodian_org_id),
    )
  )
    return null;

  const evalRows = await db.query<{
    id: string;
    condition_status: string;
    data_quality_status: string;
    reasons: string[];
    operational_alerts: string[];
    created_at: string;
  }>(
    `select id, condition_status, data_quality_status, reasons, operational_alerts, created_at
     from condition_evaluations where batch_id = $1 order by created_at desc limit 10`,
    [batchId],
  );

  const readingRows = await db.query<{
    id: string;
    read_at: string;
    device_health: string;
    scenario: string | null;
  }>(
    `select id, read_at, device_health, scenario from condition_readings
     where batch_id = $1 order by read_at desc limit 15`,
    [batchId],
  );
  const readingIds = readingRows.map((r) => r.id);
  const measurements =
    readingIds.length > 0
      ? await db.query<{
          reading_id: string;
          parameter_code: string;
          unit: string;
          value_ppm: string | null;
        }>(
          `select m.reading_id, m.parameter_code, d.unit, m.value_ppm
           from condition_measurements m
           join monitoring_parameter_definitions d on d.code = m.parameter_code
           where m.reading_id = any($1::uuid[])`,
          [readingIds],
        )
      : [];

  const reading = readingRows[0] ?? null;
  const latestMeasurements = reading ? measurements.filter((m) => m.reading_id === reading.id) : [];

  const handoffs = await db.query<{
    from_stage: number;
    to_stage: number;
    confirmed_at: string;
    point_name: string | null;
    sender_name: string | null;
    recipient_name: string | null;
    chain_tx_hash: string | null;
  }>(
    `select r.from_stage, r.to_stage, r.confirmed_at, p.public_name as point_name,
            su.display_name as sender_name,
            coalesce(cu.display_name, ru.display_name) as recipient_name,
            tr.chain_tx_hash
     from handoff_records r
     left join handoff_intents i on i.id = r.intent_id
     left join app_users su on su.id = i.sender_user_id
     left join app_users ru on lower(ru.wallet_address) = lower(r.recipient_wallet)
     left join transaction_references tr on tr.intent_id = r.intent_id and tr.event_type = 'HANDOFF_CONFIRMED'
     left join app_users cu on cu.id = tr.submitted_by
     left join distribution_points p on p.id = (
       select point_id from access_codes ac where ac.batch_id = r.batch_id
       order by ac.valid_until desc limit 1)
     where r.batch_id = $1 order by r.confirmed_at asc`,
    [batchId],
  );

  const intents = await db.query<{
    id: string;
    to_stage: number;
    expires_at: string;
    status: string;
    sender_name: string | null;
    sender_org_name: string | null;
    recipient_name: string | null;
    recipient_org_name: string | null;
  }>(
    `select i.id, i.to_stage, i.expires_at, i.status,
            su.display_name as sender_name,
            so.name as sender_org_name,
            ru.display_name as recipient_name,
            ro.name as recipient_org_name
     from handoff_intents i
     left join app_users su on su.id = i.sender_user_id
     left join app_users ru on lower(ru.wallet_address) = lower(i.recipient_wallet)
     left join orgs so on so.id = case when i.from_stage = 0 then (select org_id from batches where id = $1) else (
       select previous.recipient_org_id from handoff_intents previous
       where previous.batch_id = i.batch_id and previous.status = 'CONFIRMED'
         and previous.to_stage = i.from_stage and previous.confirmed_at <= i.initiated_at
       order by previous.confirmed_at desc, previous.id desc limit 1
     ) end
     left join orgs ro on ro.id = i.recipient_org_id
     where i.batch_id = $1 and i.status = 'PENDING' and i.expires_at > now() limit 1`,
    [batchId],
  );

  const tx = await db.query<{ chain_tx_hash: string | null }>(
    `select chain_tx_hash from transaction_references
     where batch_id = $1 order by created_at desc limit 1`,
    [batchId],
  );

  function parseJsonArray(val: unknown): string[] {
    if (Array.isArray(val)) return val;
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return [];
  }

  const snapshot = profileSnapshotView(b.profile_snapshot);
  const availability = assessDataAvailability({
    readAt: reading ? new Date(reading.read_at) : null,
    staleAfterSeconds: snapshot?.staleAfterSeconds ?? null,
    deviceHealth: reading?.device_health ?? null,
    requiredCodes: snapshot?.rules.filter((rule) => rule.required).map((rule) => rule.code) ?? [],
    measuredCodes: latestMeasurements
      .filter((item) => item.value_ppm !== null)
      .map((item) => item.parameter_code),
  });
  return {
    id: b.id,
    batchCode: b.batch_code,
    publicId: b.public_id,
    orgId: b.org_id,
    categoryName: b.category_name,
    handlingMode: b.handling_mode as "COLD_CHAIN" | "NON_COLD_CHAIN",
    distributionStatus: b.distribution_status,
    conditionStatus:
      b.condition_status === "COMPLIANT" && (!reading || availability.missing.length > 0)
        ? "NOT_EVALUATED"
        : b.condition_status,
    dataQualityStatus:
      availability.dataQualityStatus === "DATA_UNAVAILABLE"
        ? "DATA_UNAVAILABLE"
        : b.data_quality_status,
    custodyStage: b.custody_stage,
    paused: b.paused,
    createdAt: b.created_at,
    updatedAt: b.updated_at,
    profileSnapshot: snapshot,
    chainSyncStatus: b.chain_sync_status,
    chainTxHash: tx[0]?.chain_tx_hash ?? null,
    latestEvaluation: evalRows[0]
      ? {
          conditionStatus: evalRows[0].condition_status,
          dataQualityStatus: evalRows[0].data_quality_status,
          reasons: parseJsonArray(evalRows[0].reasons),
          alerts: parseJsonArray(evalRows[0].operational_alerts),
          evaluatedAt: evalRows[0].created_at,
        }
      : null,
    latestReading: reading
      ? {
          readAt: reading.read_at,
          deviceHealth: reading.device_health,
          values: latestMeasurements.map((m) => ({
            code: m.parameter_code,
            unit: m.unit,
            valuePPM: m.value_ppm,
          })),
        }
      : null,
    evaluationHistory: evalRows.map((e) => ({
      id: e.id,
      conditionStatus: e.condition_status,
      dataQualityStatus: e.data_quality_status,
      reasons: parseJsonArray(e.reasons),
      alerts: parseJsonArray(e.operational_alerts),
      evaluatedAt: e.created_at,
    })),
    recentReadings: readingRows.map((r) => ({
      id: r.id,
      readAt: r.read_at,
      deviceHealth: r.device_health,
      scenario: r.scenario,
      values: measurements
        .filter((m) => m.reading_id === r.id)
        .map((m) => ({
          code: m.parameter_code,
          unit: m.unit,
          valuePPM: m.value_ppm,
        })),
    })),
    handoffs: handoffs.map((h) => ({
      fromStage: h.from_stage,
      toStage: h.to_stage,
      confirmedAt: h.confirmed_at,
      pointName: h.point_name,
      senderName: h.sender_name ?? null,
      recipientName: h.recipient_name ?? null,
      chainTxHash: h.chain_tx_hash ?? null,
    })),
    pendingIntent: intents[0]
      ? {
          id: intents[0].id,
          toStage: intents[0].to_stage,
          expiresAt: intents[0].expires_at,
          status: intents[0].status,
          senderName: intents[0].sender_name ?? null,
          senderOrgName: intents[0].sender_org_name ?? null,
          recipientName: intents[0].recipient_name ?? null,
          recipientOrgName: intents[0].recipient_org_name ?? null,
        }
      : null,
  };
}

/* ------------------------------------------------------------------ */
/* Seri pembacaan kondisi (grafik berbasis profil — REKOMENDASI §4.1)  */
/* ------------------------------------------------------------------ */

export interface ReadingSeriesRule {
  code: string;
  unit: string;
  required: boolean;
  minPPM: number | null;
  maxPPM: number | null;
  toleranceSeconds: number | null;
  severity: string;
}

export interface ReadingSeriesPoint {
  readAt: string;
  deviceHealth: string;
  scenario: string | null;
  values: Array<{ code: string; unit: string; valuePPM: string | null }>;
}

export interface ReadingSeriesResult {
  batchId: string;
  periodHours: number;
  staleAfterSeconds: number;
  rules: ReadingSeriesRule[];
  readings: ReadingSeriesPoint[];
  readingCount: number;
  oldestReadingAt: string | null;
  /** Pembacaan melewati batas stale profil (dasar label "jeda data"). */
  hasStaleGap: boolean;
}

const MAX_PERIOD_HOURS = 24 * 30;

/**
 * Seri pembacaan dalam periode untuk grafik kondisi. Otorisasi mengikuti
 * getBatchDetail (IDOR guard org). Batas ambang berasal dari snapshot
 * profil batch, konsisten dengan mesin evaluasi (condition-policy).
 */
export async function listBatchReadingSeries(
  db: DbAdapter,
  session: Session,
  batchId: string,
  periodHoursInput = 24,
): Promise<ReadingSeriesResult | null> {
  const periodHours = Number.isFinite(periodHoursInput)
    ? Math.min(Math.max(Math.floor(periodHoursInput), 1), MAX_PERIOD_HOURS)
    : 24;

  const batchRows = await db.query<{
    id: string;
    org_id: string;
    custodian_org_id: string | null;
    profile_snapshot: BatchDetail["profileSnapshot"];
  }>(
    `select id, org_id, custodian_org_id, profile_snapshot
     from batches where id = $1`,
    [batchId],
  );
  const b = batchRows[0];
  if (!b) return null;
  if (
    !session.memberships.some(
      (m) => m.orgId === b.org_id || (b.custodian_org_id && m.orgId === b.custodian_org_id),
    )
  )
    return null;

  const snapshot = profileSnapshotView(b.profile_snapshot);

  const readingRows = await db.query<{
    id: string;
    read_at: string;
    device_health: string;
    scenario: string | null;
  }>(
    `select id, read_at, device_health, scenario
     from condition_readings
     where batch_id = $1 and read_at >= now() - ($2::int * interval '1 hour')
     order by read_at desc
     limit 500`,
    [batchId, periodHours],
  );
  const readingIds = readingRows.map((r) => r.id);
  const measurements =
    readingIds.length > 0
      ? await db.query<{
          reading_id: string;
          parameter_code: string;
          unit: string;
          value_ppm: string | null;
        }>(
          `select m.reading_id, m.parameter_code, d.unit, m.value_ppm
           from condition_measurements m
           join monitoring_parameter_definitions d on d.code = m.parameter_code
           where m.reading_id = any($1::uuid[])`,
          [readingIds],
        )
      : [];

  // kronologis (terlama → terbaru) untuk grafik
  const ordered = readingRows.slice().reverse();
  const readings: ReadingSeriesPoint[] = ordered.map((r) => ({
    readAt: r.read_at,
    deviceHealth: r.device_health,
    scenario: r.scenario,
    values: measurements
      .filter((m) => m.reading_id === r.id)
      .map((m) => ({ code: m.parameter_code, unit: m.unit, valuePPM: m.value_ppm })),
  }));

  const staleAfterSeconds = snapshot?.staleAfterSeconds ?? 0;
  const staleLimitMs = staleAfterSeconds * 1000;
  const hasStaleGap = readings.some((r, i) => {
    if (i === 0) return false;
    const prev = new Date(readings[i - 1].readAt).getTime();
    const cur = new Date(r.readAt).getTime();
    if (staleLimitMs <= 0) return false;
    return cur - prev > staleLimitMs;
  });

  return {
    batchId,
    periodHours,
    staleAfterSeconds,
    rules: snapshot?.rules ?? [],
    readings,
    readingCount: readings.length,
    oldestReadingAt: readings.length > 0 ? readings[0].readAt : null,
    hasStaleGap,
  };
}

/* ------------------------------------------------------------------ */
/* Ringkasan kesehatan sumber data (REKOMENDASI §4.5)                  */
/* ------------------------------------------------------------------ */

export interface DataHealthSummary {
  batchId: string;
  source: "SIMULATOR";
  lastReadingAt: string | null;
  lastReadingAgeSeconds: number | null;
  staleAfterSeconds: number | null;
  lastReadingStale: boolean;
  deviceHealth: "ONLINE" | "STALE" | "OFFLINE" | null;
  requiredParameters: string[];
  missingRequiredParameters: string[];
  measuredParameterCodes: string[];
  lastEvaluationAt: string | null;
  dataQualityStatus: string;
  dataQualityExplanation: string;
}

/**
 * Turunan dari pembacaan terakhir + snapshot profil (konsisten dengan
 * evaluateCondition). Status otoritatif tetap data_quality_status pada
 * tabel batches yang dihitung server saat ingest.
 */
export async function getBatchDataHealthSummary(
  db: DbAdapter,
  session: Session,
  batchId: string,
  now: Date = new Date(),
): Promise<DataHealthSummary | null> {
  const detail = await getBatchDetail(db, session, batchId);
  if (!detail) return null;

  const rules = detail.profileSnapshot?.rules ?? [];
  const requiredParameters = rules.filter((r) => r.required).map((r) => r.code);
  const reading = detail.latestReading;
  const measuredParameterCodes = reading
    ? reading.values.filter((v) => v.valuePPM !== null).map((v) => v.code)
    : [];
  const staleAfterSeconds = detail.profileSnapshot?.staleAfterSeconds ?? null;
  const availability = assessDataAvailability(
    {
      readAt: reading ? new Date(reading.readAt) : null,
      staleAfterSeconds,
      deviceHealth: reading?.deviceHealth ?? null,
      requiredCodes: requiredParameters,
      measuredCodes: measuredParameterCodes,
    },
    now,
  );
  const missingRequiredParameters = availability.missing;
  const lastReadingAgeSeconds =
    availability.ageSeconds === null ? null : Math.round(availability.ageSeconds);
  const lastReadingStale = availability.stale;

  const reasons: string[] = [];
  if (!reading) {
    reasons.push("Belum ada pembacaan dari SIMULATOR untuk batch ini.");
  } else {
    if (reading.deviceHealth === "OFFLINE")
      reasons.push("Perangkat simulator berada di luar jaringan (OFFLINE).");
    else if (reading.deviceHealth === "STALE")
      reasons.push("Perangkat simulator tertunda (STALE).");
    if (lastReadingStale) {
      reasons.push(
        `Pembacaan terakhir berusia lebih dari batas stale profil (${Math.round(
          (staleAfterSeconds ?? 0) / 60,
        )} menit).`,
      );
    }
    if (missingRequiredParameters.length > 0) {
      reasons.push(
        `Parameter wajib belum tercatat: ${missingRequiredParameters
          .map((c) => parameterLabelOf(c))
          .join(", ")}.`,
      );
    }
  }

  return {
    batchId: detail.id,
    source: "SIMULATOR",
    lastReadingAt: reading?.readAt ?? null,
    lastReadingAgeSeconds,
    staleAfterSeconds,
    lastReadingStale,
    deviceHealth:
      reading?.deviceHealth === "OFFLINE"
        ? "OFFLINE"
        : lastReadingStale
          ? "STALE"
          : ((reading?.deviceHealth as DataHealthSummary["deviceHealth"]) ?? null),
    requiredParameters,
    missingRequiredParameters,
    measuredParameterCodes,
    lastEvaluationAt: detail.latestEvaluation?.evaluatedAt ?? null,
    dataQualityStatus: reasons.length > 0 ? "DATA_UNAVAILABLE" : detail.dataQualityStatus,
    dataQualityExplanation:
      reasons.length > 0 || detail.dataQualityStatus === "DATA_UNAVAILABLE"
        ? reasons.length > 0
          ? reasons.join(" ")
          : "Data kondisi tidak tersedia sesuai evaluasi server."
        : "Semua parameter wajib tercapai dalam batas freshness profil.",
  };
}

function parameterLabelOf(code: string): string {
  const labels: Record<string, string> = {
    TEMPERATURE: "suhu",
    HUMIDITY: "kelembapan",
    SHOCK_LEVEL: "guncangan",
    DOOR_OPEN_DURATION: "durasi pintu terbuka",
  };
  return labels[code] ?? code;
}

/* ------------------------------------------------------------------ */
/* Timeline kejadian terpadu (REKOMENDASI §4.2)                        */
/* ------------------------------------------------------------------ */

export type TimelineEventKind =
  | "BATCH_REGISTERED"
  | "HANDOFF_INITIATED"
  | "HANDOFF_CONFIRMED"
  | "HANDOFF_CANCELLED"
  | "HANDOFF_EXPIRED"
  | "CONDITION_CHANGED"
  | "DATA_QUALITY_CHANGED"
  | "CHAIN_CONFIRMATION";

export interface TimelineChainEvidence {
  id: string;
  eventType: string;
  txHash: string | null;
  syncStatus: string;
  /** Waktu kejadian dicatat (event time). */
  recordedAt: string;
  /** Waktu konfirmasi on-chain (receipt) bila tersedia. */
  receiptConfirmedAt: string | null;
}

export interface TimelineEvent {
  id: string;
  kind: TimelineEventKind;
  occurredAt: string;
  title: string;
  description?: string;
  actor?: string | null;
  fromStage?: number | null;
  toStage?: number | null;
  conditionStatus?: string | null;
  dataQualityStatus?: string | null;
  reasons?: string[];
  alerts?: string[];
  chainEvidence?: TimelineChainEvidence | null;
}

export interface BatchTimelineResult {
  batchId: string;
  periodHours: number | null;
  events: TimelineEvent[];
}

const KIND_ORDER: Record<TimelineEventKind, number> = {
  BATCH_REGISTERED: 0,
  HANDOFF_INITIATED: 1,
  HANDOFF_CANCELLED: 1,
  HANDOFF_CONFIRMED: 1,
  HANDOFF_EXPIRED: 1,
  CONDITION_CHANGED: 1,
  DATA_QUALITY_CHANGED: 1,
  CHAIN_CONFIRMATION: 2,
};

const STAGE_LABELS = ["Pabrik", "Distributor", "Retailer"];

/**
 * Timeline internal: pendaftaran batch, siklus hidup serah-terima
 * (diajukan/dikonfirmasi/dibatalkan/kedaluwarsa), perubahan kondisi
 * & kualitas data, serta konfirmasi catatan blockchain. Pembacaan
 * rutin tetap tersedia sebagai data terperinci (bukan timeline utama).
 */
export async function getBatchTimeline(
  db: DbAdapter,
  session: Session,
  batchId: string,
  periodHoursInput: number | null = null,
): Promise<BatchTimelineResult | null> {
  const batchRows = await db.query<{
    id: string;
    org_id: string;
    custodian_org_id: string | null;
    created_at: string;
    batch_code: string;
  }>(
    `select id, org_id, custodian_org_id, created_at, batch_code
     from batches where id = $1`,
    [batchId],
  );
  const batch = batchRows[0];
  if (!batch) return null;
  if (
    !session.memberships.some(
      (m) =>
        m.orgId === batch.org_id || (batch.custodian_org_id && m.orgId === batch.custodian_org_id),
    )
  )
    return null;

  const periodHours =
    periodHoursInput !== null && Number.isFinite(periodHoursInput) && periodHoursInput > 0
      ? Math.min(Math.floor(periodHoursInput), 24 * 30)
      : null;

  const events: Array<TimelineEvent & { _order: number }> = [];

  // 1. Pendaftaran batch
  events.push({
    id: "batch-registered",
    kind: "BATCH_REGISTERED",
    occurredAt: batch.created_at,
    title: "Batch didaftarkan",
    description: `Batch ${batch.batch_code} terdaftar dan mulai dipantau (profil monitoring disimpan sebagai snapshot).`,
    _order: 0,
  });

  // 2. Siklus hidup serah-terima
  const intents = await db.query<{
    id: string;
    from_stage: number;
    to_stage: number;
    status: string;
    initiated_at: string;
    confirmed_at: string | null;
    cancelled_at: string | null;
    expires_at: string;
    sender_name: string | null;
    recipient_name: string | null;
  }>(
    `select i.id, i.from_stage, i.to_stage, i.status, i.initiated_at, i.confirmed_at,
            i.cancelled_at, i.expires_at,
            su.display_name as sender_name,
            ru.display_name as recipient_name
     from handoff_intents i
     left join app_users su on su.id = i.sender_user_id
     left join app_users ru on lower(ru.wallet_address) = lower(i.recipient_wallet)
     where i.batch_id = $1
       and ($2::boolean or i.initiated_at >= now() - ($3::int * interval '1 hour'))
     order by i.initiated_at asc`,
    [batchId, periodHours === null, periodHours ?? 0],
  );

  for (const i of intents) {
    const fromLabel = STAGE_LABELS[i.from_stage] ?? `Stage ${i.from_stage}`;
    const toLabel = STAGE_LABELS[i.to_stage] ?? `Stage ${i.to_stage}`;
    events.push({
      id: `handoff-init:${i.id}`,
      kind: "HANDOFF_INITIATED",
      occurredAt: i.initiated_at,
      title: `Serah-terima diajukan: ${fromLabel} → ${toLabel}`,
      description:
        i.status === "PENDING"
          ? "Pengajuan tercatat — menunggu konfirmasi penerima; tahap penguasaan batch belum berpindah."
          : "Pengajuan serah-terima tercatat.",
      actor: i.sender_name,
      fromStage: i.from_stage,
      toStage: i.to_stage,
      _order: 0,
    });
    if (i.status === "CONFIRMED" && i.confirmed_at) {
      events.push({
        id: `handoff-confirm:${i.id}`,
        kind: "HANDOFF_CONFIRMED",
        occurredAt: i.confirmed_at,
        title: `Serah-terima dikonfirmasi: ${fromLabel} → ${toLabel}`,
        description: `Tahap penguasaan batch berpindah ke ${toLabel} setelah konfirmasi kedua pihak.`,
        actor: i.recipient_name,
        fromStage: i.from_stage,
        toStage: i.to_stage,
        _order: 0,
      });
    }
    if (i.status === "CANCELLED" && i.cancelled_at) {
      events.push({
        id: `handoff-cancel:${i.id}`,
        kind: "HANDOFF_CANCELLED",
        occurredAt: i.cancelled_at,
        title: `Serah-terima dibatalkan: ${fromLabel} → ${toLabel}`,
        description: "Pengajuan dibatalkan; tahap penguasaan batch tidak berubah.",
        actor: i.sender_name,
        fromStage: i.from_stage,
        toStage: i.to_stage,
        _order: 0,
      });
    }
    if (i.status === "EXPIRED" && !i.confirmed_at && !i.cancelled_at) {
      events.push({
        id: `handoff-expire:${i.id}`,
        kind: "HANDOFF_EXPIRED",
        occurredAt: i.expires_at,
        title: `Pengajuan serah-terima kedaluwarsa: ${fromLabel} → ${toLabel}`,
        description: "Pengajuan melewati batas waktu dan tidak lagi menunggu penerimaan.",
        fromStage: i.from_stage,
        toStage: i.to_stage,
        _order: 0,
      });
    }
  }

  // 3. Perubahan kondisi & kualitas data (hanya perubahan status)
  const evals = await db.query<{
    id: string;
    condition_status: string;
    data_quality_status: string;
    reasons: unknown;
    operational_alerts: unknown;
    created_at: string;
  }>(
    `select id, condition_status, data_quality_status, reasons, operational_alerts, created_at
     from condition_evaluations
     where batch_id = $1
       and ($2::boolean or created_at >= now() - ($3::int * interval '1 hour'))
     order by created_at asc, id asc`,
    [batchId, periodHours === null, periodHours ?? 0],
  );

  function parseJsonArray(val: unknown): string[] {
    if (Array.isArray(val)) return val as string[];
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed as string[];
      } catch {}
    }
    return [];
  }

  let prevCondition: string | null = null;
  let prevQuality: string | null = null;
  let firstEval = true;
  for (const e of evals) {
    const reasons = parseJsonArray(e.reasons);
    const alerts = parseJsonArray(e.operational_alerts);
    const conditionChanged = e.condition_status !== prevCondition;
    const qualityChanged = e.data_quality_status !== prevQuality;
    if (conditionChanged || qualityChanged || firstEval) {
      const label = (s: string) =>
        s === "AT_RISK" ? "At risk" : s === "COMPLIANT" ? "Compliant" : "Data tidak tersedia";
      if (e.data_quality_status !== prevQuality || firstEval) {
        events.push({
          id: `data-quality:${e.id}`,
          kind: "DATA_QUALITY_CHANGED",
          occurredAt: e.created_at,
          title: `Kualitas data: ${e.data_quality_status === "AVAILABLE" ? "tersedia" : "tidak tersedia"}`,
          description:
            reasons
              .filter(
                (r) =>
                  r.startsWith("DATA_UNAVAILABLE") ||
                  r.includes("OFFLINE") ||
                  r.includes("STALE") ||
                  r.startsWith("REQUIRED_PARAM_MISSING"),
              )
              .join(", ") || undefined,
          conditionStatus: e.condition_status,
          dataQualityStatus: e.data_quality_status,
          reasons,
          alerts,
          _order: 0,
        });
      }
      if (e.condition_status !== prevCondition || firstEval) {
        events.push({
          id: `condition:${e.id}`,
          kind: "CONDITION_CHANGED",
          occurredAt: e.created_at,
          title: `Evaluasi kondisi: ${label(e.condition_status)}`,
          description: firstEval
            ? "Evaluasi kondisi pertama tercatat dari pembacaan SIMULATOR."
            : `Perubahan status kondisi menjadi ${label(e.condition_status)}.`,
          conditionStatus: e.condition_status,
          dataQualityStatus: e.data_quality_status,
          reasons,
          alerts,
          _order: 0,
        });
      }
      prevCondition = e.condition_status;
      prevQuality = e.data_quality_status;
      firstEval = false;
    }
  }

  // 4. Konfirmasi catatan blockchain (pending / gagal / confirmed)
  const refs = await db.query<{
    id: string;
    intent_id: string | null;
    event_type: string;
    chain_tx_hash: string | null;
    chain_sync_status: string;
    created_at: string;
    receipt_confirmed_at: string | null;
  }>(
    `select id, intent_id, event_type, chain_tx_hash, chain_sync_status, created_at, receipt_confirmed_at
     from transaction_references
     where batch_id = $1
       and ($2::boolean or created_at >= now() - ($3::int * interval '1 hour'))
     order by created_at asc`,
    [batchId, periodHours === null, periodHours ?? 0],
  );
  for (const r of refs) {
    const evidence: TimelineChainEvidence = {
      id: r.id,
      eventType: r.event_type,
      txHash: r.chain_tx_hash,
      syncStatus: r.chain_sync_status,
      recordedAt: r.created_at,
      receiptConfirmedAt: r.receipt_confirmed_at,
    };
    events.push({
      id: `chain:${r.id}`,
      kind: "CHAIN_CONFIRMATION",
      occurredAt: r.created_at,
      title: `Catatan blockchain: ${r.event_type}`,
      description:
        r.chain_sync_status === "CONFIRMED"
          ? "Transaksi tercatat dan receipt dikonfirmasi."
          : r.chain_sync_status === "PENDING"
            ? "Transaksi menunggu konfirmasi on-chain."
            : "Transaksi gagal dikonfirmasi — menunggu rekonsiliasi.",
      chainEvidence: evidence,
      _order: 0,
    });
    // lampirkan bukti ke kejadian domain terkait (hanya bila belum ada bukti)
    const attach =
      r.event_type === "HANDOFF_INITIATED"
        ? "handoff-init"
        : r.event_type === "HANDOFF_CONFIRMED"
          ? "handoff-confirm"
          : r.event_type === "HANDOFF_CANCELLED"
            ? "handoff-cancel"
            : r.event_type === "BATCH_REGISTERED"
              ? "batch-registered"
              : null;
    if (attach && r.intent_id) {
      const related = events.find((e) => e.id === `${attach}:${r.intent_id}`);
      if (related && !related.chainEvidence) related.chainEvidence = evidence;
    }
  }

  // 5. Urut stabil: waktu kejadian naik, lalu prioritas jenis, lalu id
  events.sort((a, b) => {
    const ta = new Date(a.occurredAt).getTime();
    const tb = new Date(b.occurredAt).getTime();
    if (ta !== tb) return ta - tb;
    const ka = KIND_ORDER[a.kind];
    const kb = KIND_ORDER[b.kind];
    if (ka !== kb) return ka - kb;
    return a.id.localeCompare(b.id);
  });

  const ordered: TimelineEvent[] = [];
  for (const e of events.slice().reverse()) {
    ordered.push({
      id: e.id,
      kind: e.kind,
      occurredAt: e.occurredAt,
      title: e.title,
      description: e.description,
      actor: e.actor,
      fromStage: e.fromStage,
      toStage: e.toStage,
      conditionStatus: e.conditionStatus,
      dataQualityStatus: e.dataQualityStatus,
      reasons: e.reasons,
      alerts: e.alerts,
      chainEvidence: e.chainEvidence,
    });
  }

  return { batchId, periodHours, events: ordered };
}

/* ------------------------------------------------------------------ */
/* Serah-terima list                                                   */
/* ------------------------------------------------------------------ */

export interface HandoffListItem {
  intentId: string;
  batchId: string;
  batchCode: string;
  fromStage: number;
  toStage: number;
  senderOrgName: string;
  recipientOrgName: string;
  senderUserName: string | null;
  recipientUserName: string | null;
  chainTxHash: string | null;
  status: string;
  initiatedAt: string;
  confirmedAt: string | null;
  expiresAt: string;
  isRecipient: boolean;
  isSender: boolean;
  canConfirm: boolean;
  canCancel: boolean;
}

export async function listHandoffs(db: DbAdapter, session: Session): Promise<HandoffListItem[]> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) return [];
  const roles = session.memberships.map((m) => m.role);
  const myWallet = (session.user.walletAddress ?? "").toLowerCase();

  const rows = await db.query<{
    id: string;
    batch_id: string;
    batch_code: string;
    from_stage: number;
    to_stage: number;
    sender_org: string;
    recipient_org: string;
    sender_org_id: string;
    recipient_org_id: string;
    sender_user_name: string | null;
    recipient_user_name: string | null;
    chain_tx_hash: string | null;
    status: string;
    initiated_at: string;
    confirmed_at: string | null;
    expires_at: string;
    sender_wallet: string;
    recipient_wallet: string;
  }>(
    `select i.id, i.batch_id, b.batch_code, i.from_stage, i.to_stage,
            so.name as sender_org, ro.name as recipient_org,
            so.id as sender_org_id, i.recipient_org_id,
            su.display_name as sender_user_name,
            coalesce(
              (select cu.display_name from transaction_references tr join app_users cu on cu.id = tr.submitted_by where tr.intent_id = i.id and tr.event_type = 'HANDOFF_CONFIRMED' limit 1),
              ru.display_name
            ) as recipient_user_name,
            (
              select tr.chain_tx_hash
              from transaction_references tr
              where tr.intent_id = i.id and tr.chain_tx_hash is not null
              order by tr.created_at desc limit 1
            ) as chain_tx_hash,
            i.status, i.initiated_at, i.confirmed_at, i.expires_at,
            i.sender_wallet, i.recipient_wallet
     from handoff_intents i
     join batches b on b.id = i.batch_id
     left join orgs so on so.id = case when i.from_stage = 0 then b.org_id else (
       select previous.recipient_org_id from handoff_intents previous
       where previous.batch_id = i.batch_id and previous.status = 'CONFIRMED'
         and previous.to_stage = i.from_stage and previous.confirmed_at <= i.initiated_at
       order by previous.confirmed_at desc, previous.id desc limit 1
     ) end
     join orgs ro on ro.id = i.recipient_org_id
     left join app_users su on su.id = i.sender_user_id
     left join app_users ru on lower(ru.wallet_address) = lower(i.recipient_wallet)
     where b.org_id = any($1::uuid[]) or i.recipient_org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[])
     order by i.initiated_at desc limit 100`,
    [orgIds],
  );

  return rows.map((r) => {
    const expired = r.status === "PENDING" && new Date(r.expires_at).getTime() <= Date.now();
    const isPending = r.status === "PENDING" && !expired;
    const isRecipientOrg = orgIds.includes(r.recipient_org_id);
    const isSenderOrg = orgIds.includes(r.sender_org_id);
    const hasRecipientRole =
      (r.to_stage === 1 && roles.includes("DISTRIBUTOR_ADMIN")) ||
      (r.to_stage === 2 && roles.includes("RETAILER_ADMIN"));
    const hasSenderRole =
      (r.from_stage === 0 &&
        (roles.includes("PRODUCER_ADMIN") || roles.includes("FACTORY_STAFF"))) ||
      (r.from_stage === 1 && roles.includes("DISTRIBUTOR_ADMIN"));

    const canConfirm =
      isPending &&
      (isRecipientOrg || r.recipient_wallet.toLowerCase() === myWallet) &&
      hasRecipientRole;
    const canCancel =
      isPending && (isSenderOrg || r.sender_wallet.toLowerCase() === myWallet) && hasSenderRole;

    return {
      intentId: r.id,
      batchId: r.batch_id,
      batchCode: r.batch_code,
      fromStage: r.from_stage,
      toStage: r.to_stage,
      senderOrgName: r.sender_org ?? "Organisasi pengirim tidak tercatat",
      recipientOrgName: r.recipient_org,
      senderUserName: r.sender_user_name ?? null,
      recipientUserName: r.recipient_user_name ?? null,
      chainTxHash: r.chain_tx_hash ?? null,
      status: expired ? "EXPIRED" : r.status,
      initiatedAt: r.initiated_at,
      confirmedAt: r.confirmed_at,
      expiresAt: r.expires_at,
      isRecipient: canConfirm,
      isSender: canCancel,
      canConfirm,
      canCancel,
    };
  });
}

/** Batch yang bisa diinisiasi handoff (kustodian org = user org, stage < 2). */
export async function listHandoffableBatches(
  db: DbAdapter,
  session: Session,
): Promise<Array<{ id: string; batchCode: string; custodyStage: number }>> {
  const wallet = session.user.walletAddress;
  if (!wallet) return [];
  const orgIds = session.memberships.map((m) => m.orgId);
  const rows = await db.query<{ id: string; batch_code: string; custody_stage: number }>(
    `select b.id, b.batch_code, b.custody_stage
     from batches b
     where (b.custodian_wallet = $1 or b.custodian_org_id = any($2::uuid[]) or (b.custody_stage = 0 and b.org_id = any($2::uuid[])))
       and b.custody_stage < 2 and b.paused = false
       and not exists (select 1 from handoff_intents i
            where i.batch_id = b.id and i.status = 'PENDING')`,
    [wallet, orgIds],
  );
  return rows.map((r) => ({
    id: r.id,
    batchCode: r.batch_code,
    custodyStage: r.custody_stage,
  }));
}

/** Batch dengan intent PENDING untuk user (konfirmasi penerima). */
export async function listPendingConfirmations(
  db: DbAdapter,
  session: Session,
): Promise<Array<{ batchId: string; batchCode: string; intentId: string; expiresAt: string }>> {
  const wallet = session.user.walletAddress;
  if (!wallet) return [];
  const rows = await db.query<{
    batch_id: string;
    batch_code: string;
    intent_id: string;
    expires_at: string;
  }>(
    `select i.batch_id, b.batch_code, i.id as intent_id, i.expires_at
     from handoff_intents i join batches b on b.id = i.batch_id
     where i.recipient_wallet = $1 and i.status = 'PENDING' and i.expires_at > now()`,
    [wallet],
  );
  return rows.map((r) => ({
    batchId: r.batch_id,
    batchCode: r.batch_code,
    intentId: r.intent_id,
    expiresAt: r.expires_at,
  }));
}

export interface RecipientContact {
  userId: string;
  name: string;
  email: string;
  role: string;
  walletAddress: string;
}

export interface RecipientOrgOption {
  id: string;
  name: string;
  defaultWallet: string;
  contacts: RecipientContact[];
}

/** Org tujuan untuk handoff dari stage tertentu beserta daftar kontak berwenang. */
export async function listRecipientOrgOptions(
  db: DbAdapter,
  fromStage: number,
): Promise<RecipientOrgOption[]> {
  // stage 0 → distributor; stage 1 → retailer
  const kind = fromStage === 0 ? "DISTRIBUTOR" : "RETAILER";
  const rows = await db.query<{
    org_id: string;
    org_name: string;
    user_id: string | null;
    display_name: string | null;
    email: string | null;
    wallet_address: string | null;
    role: string | null;
  }>(
    `select o.id as org_id, o.name as org_name,
            u.id as user_id, u.display_name, u.email, u.wallet_address, m.role
     from orgs o
     left join memberships m on m.org_id = o.id
     left join app_users u on u.id = m.user_id and u.status = 'ACTIVE'
     where o.kind = $1
     order by o.name, u.display_name`,
    [kind],
  );

  const orgMap = new Map<string, RecipientOrgOption>();
  for (const r of rows) {
    let org = orgMap.get(r.org_id);
    if (!org) {
      org = {
        id: r.org_id,
        name: r.org_name,
        defaultWallet: "",
        contacts: [],
      };
      orgMap.set(r.org_id, org);
    }
    if (r.user_id && r.wallet_address) {
      const contact: RecipientContact = {
        userId: r.user_id,
        name: r.display_name || r.email || "Petugas Terotorisasi",
        email: r.email || "",
        role: r.role || "",
        walletAddress: r.wallet_address,
      };
      org.contacts.push(contact);
      if (!org.defaultWallet) {
        org.defaultWallet = r.wallet_address;
      }
    }
  }

  return Array.from(orgMap.values());
}

/* ------------------------------------------------------------------ */
/* Titik distribusi                                                    */
/* ------------------------------------------------------------------ */

export interface DistributionPointItem {
  id: string;
  orgId: string;
  orgName: string;
  publicName: string;
  isActive: boolean;
  internalNotes: string | null;
  schedules: Array<{ id: string; weekday: number; start: string; end: string }>;
  assignedUserNames: string[];
  activeAccessCodesCount: number;
}

const weekdayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export function weekdayLabel(weekday: number): string {
  return weekdayNames[weekday] ?? String(weekday);
}

export async function listDistributionPoints(
  db: DbAdapter,
  session: Session,
): Promise<DistributionPointItem[]> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) return [];
  const rows = await db.query<{
    id: string;
    org_id: string;
    org_name: string;
    public_name: string;
    is_active: boolean;
    internal_notes: string | null;
  }>(
    `select p.id, p.org_id, o.name as org_name, p.public_name, p.is_active, p.internal_notes
     from distribution_points p join orgs o on o.id = p.org_id
     where p.org_id = any($1::uuid[]) order by p.public_name`,
    [orgIds],
  );
  const points = rows.map((r) => ({
    id: r.id,
    orgId: r.org_id,
    orgName: r.org_name,
    publicName: r.public_name,
    isActive: r.is_active,
    internalNotes: r.internal_notes,
    schedules: [] as DistributionPointItem["schedules"],
    assignedUserNames: [] as string[],
    activeAccessCodesCount: 0,
  }));
  if (points.length === 0) return points;

  const pointIds = points.map((p) => p.id);
  const schedules = await db.query<{
    id: string;
    point_id: string;
    weekday: number;
    start_time: string;
    end_time: string;
  }>(
    `select id, point_id, weekday, start_time::text as start_time, end_time::text as end_time
     from distribution_point_schedules where point_id = any($1::uuid[]) order by weekday, start_time`,
    [pointIds],
  );
  for (const s of schedules) {
    const p = points.find((x) => x.id === s.point_id);
    if (p)
      p.schedules.push({
        id: s.id,
        weekday: s.weekday,
        start: s.start_time.slice(0, 5),
        end: s.end_time.slice(0, 5),
      });
  }

  const assignments = await db.query<{ point_id: string; display_name: string }>(
    `select a.point_id, u.display_name from point_assignments a
     join app_users u on u.id = a.user_id where a.point_id = any($1::uuid[])`,
    [pointIds],
  );
  for (const a of assignments) {
    const p = points.find((x) => x.id === a.point_id);
    if (p) p.assignedUserNames.push(a.display_name);
  }

  const accessCounts = await db.query<{ point_id: string; cnt: number }>(
    `select point_id, count(*)::int as cnt from access_codes
     where point_id = any($1::uuid[]) and valid_until > now()
     group by point_id`,
    [pointIds],
  );
  for (const ac of accessCounts) {
    const p = points.find((x) => x.id === ac.point_id);
    if (p) p.activeAccessCodesCount = ac.cnt;
  }

  return points;
}

/* ------------------------------------------------------------------ */
/* Laporan                                                             */
/* ------------------------------------------------------------------ */

export interface ReportMetrics {
  monitoredBatches: number;
  complianceRate: number;
  verificationOutcomes: Array<{ outcome: string; count: number }>;
  trend: Array<{ day: string; compliant: number; atRisk: number }>;
  evidence: Array<{
    id: string;
    batchCode: string;
    eventType: string;
    eventTime: string;
    txHash: string | null;
    syncStatus: string;
  }>;
}

export async function getReportMetrics(
  db: DbAdapter,
  session: Session,
  days = 14,
  batchId: string | null = null,
): Promise<ReportMetrics> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) {
    return {
      monitoredBatches: 0,
      complianceRate: 0,
      verificationOutcomes: [],
      trend: [],
      evidence: [],
    };
  }

  // Filter batch hanya berlaku bila batch ada dalam cakupan organisasi.
  if (batchId) {
    const accessible = await db.query<{ id: string }>(
      `select id from batches where id = $1
        and (org_id = any($2::uuid[]) or custodian_org_id = any($2::uuid[]))`,
      [batchId, orgIds],
    );
    if (accessible.length === 0) batchId = null;
  }

  const totals = await db.query<{ monitored: number; compliant: number }>(
    `select count(*)::int as monitored,
       count(*) filter (where condition_status = 'COMPLIANT')::int as compliant
     from batches
     where (org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[]))
       and ($2::uuid is null or id = $2::uuid)`,
    [orgIds, batchId],
  );
  const t = totals[0];

  const outcomes = await db.query<{ outcome: string; count: number }>(
    `select result as outcome, count(*)::int as count
     from access_attempts a join batches b on b.id = a.batch_id
     where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
       and ($2::uuid is null or a.batch_id = $2::uuid)
       and a.attempted_at >= now() - ($3::int * interval '1 day')
     group by result order by count desc`,
    [orgIds, batchId, days],
  );

  const trend = await db.query<{ day: string; compliant: number; at_risk: number }>(
    `select to_char(d.day, 'YYYY-MM-DD') as day,
       count(e.id) filter (where e.condition_status = 'COMPLIANT')::int as compliant,
       count(e.id) filter (where e.condition_status = 'AT_RISK')::int as at_risk
     from generate_series(current_date - (($3::int - 1) * interval '1 day'), current_date, interval '1 day') as d(day)
     left join condition_evaluations e
       on date_trunc('day', e.created_at) = d.day
       and e.batch_id in (select id from batches where org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[]))
       and ($2::uuid is null or e.batch_id = $2::uuid)
     group by d.day order by d.day`,
    [orgIds, batchId, days],
  );

  const evidence = await db.query<{
    id: string;
    batch_code: string;
    event_type: string;
    created_at: string;
    chain_tx_hash: string | null;
    chain_sync_status: string;
  }>(
    `select r.id, b.batch_code, r.event_type, r.created_at, r.chain_tx_hash, r.chain_sync_status
     from transaction_references r
     left join batches b on b.id = r.batch_id
     where r.batch_id in (select id from batches where org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[]))
       and ($2::uuid is null or r.batch_id = $2::uuid)
       and r.created_at >= now() - ($3::int * interval '1 day')
     order by r.created_at desc limit 50`,
    [orgIds, batchId, days],
  );

  return {
    monitoredBatches: t.monitored,
    complianceRate: t.monitored > 0 ? Math.round((t.compliant / t.monitored) * 100) : 0,
    verificationOutcomes: outcomes,
    trend: trend.map((r) => ({ day: r.day, compliant: r.compliant, atRisk: r.at_risk })),
    evidence: evidence.map((r) => ({
      id: r.id,
      batchCode: r.batch_code,
      eventType: r.event_type,
      eventTime: r.created_at,
      txHash: r.chain_tx_hash,
      syncStatus: r.chain_sync_status,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Ekspor laporan (REKOMENDASI §4.4)                                   */
/* ------------------------------------------------------------------ */

export type ReportExportType = "batch" | "evaluasi" | "audit";

export interface ReportExportOptions {
  type: ReportExportType;
  days: number;
  batchId?: string | null;
  mode?: string | null;
  distribution?: string | null;
  condition?: string | null;
  dataQuality?: string | null;
  q?: string | null;
}

export interface ReportExportDataset {
  columns: string[];
  rows: Array<Array<string | number | null>>;
  appliedFilters: { periodDays: number; batchId: string | null };
}

/** Dataset CSV untuk ekspor laporan — otorisasi org identik dengan layar asalnya. */
export async function getReportExportDataset(
  db: DbAdapter,
  session: Session,
  options: ReportExportOptions,
): Promise<ReportExportDataset | null> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) return null;

  const days = Math.min(Math.max(Math.floor(options.days) || 14, 1), 90);
  const batchId = options.batchId ?? null;

  // Validasi akses batch bila filter batch diberikan (tanpa kebocoran lintas org).
  if (batchId) {
    const accessible = await db.query<{ id: string }>(
      `select id from batches where id = $1
        and (org_id = any($2::uuid[]) or custodian_org_id = any($2::uuid[]))`,
      [batchId, orgIds],
    );
    if (accessible.length === 0) return null;
  }

  if (options.type === "batch") {
    const rows = await db.query<{
      batch_code: string;
      public_id: string;
      category_name: string;
      handling_mode: string;
      distribution_status: string;
      condition_status: string;
      data_quality_status: string;
      custody_stage: number;
      chain_sync_status: string;
      created_at: string;
      updated_at: string;
      last_reading_at: string | null;
      last_evaluation_at: string | null;
    }>(
      `select b.batch_code, b.public_id, c.name as category_name, c.handling_mode,
              b.distribution_status, b.condition_status, b.data_quality_status,
              b.custody_stage, b.chain_sync_status, b.created_at, b.updated_at,
              (select max(r.read_at) from condition_readings r where r.batch_id = b.id) as last_reading_at,
              (select max(e.created_at) from condition_evaluations e where e.batch_id = b.id) as last_evaluation_at
       from batches b join product_categories c on c.id = b.category_id
       where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
         and ($2::uuid is null or b.id = $2::uuid)
         and ($3::handling_mode is null or c.handling_mode = $3::handling_mode)
         and ($4::text is null or b.distribution_status = $4::text)
         and ($5::text is null or b.condition_status = $5::text)
         and ($6::text is null or b.data_quality_status = $6::text)
         and ($7::text is null or b.batch_code ilike '%' || $7::text || '%'
              or b.public_id ilike '%' || $7::text || '%'
              or c.name ilike '%' || $7::text || '%')
         and b.created_at >= now() - ($8::int * interval '1 day')
       order by b.created_at desc
       limit 1000`,
      [
        orgIds,
        batchId,
        options.mode ?? null,
        options.distribution ?? null,
        options.condition ?? null,
        options.dataQuality ?? null,
        options.q ?? null,
        days,
      ],
    );
    return {
      columns: [
        "batch_code",
        "public_id",
        "kategori",
        "mode_penanganan",
        "status_distribusi",
        "status_kondisi",
        "kualitas_data",
        "tahap_kustodi",
        "status_sinkronisasi_chain",
        "didaftarkan_at",
        "diperbarui_at",
        "pembacaan_terakhir_at",
        "evaluasi_terakhir_at",
      ],
      rows: rows.map((r) => [
        r.batch_code,
        r.public_id,
        r.category_name,
        r.handling_mode,
        r.distribution_status,
        r.condition_status,
        r.data_quality_status,
        r.custody_stage,
        r.chain_sync_status,
        r.created_at,
        r.updated_at,
        r.last_reading_at,
        r.last_evaluation_at,
      ]),
      appliedFilters: { periodDays: days, batchId },
    };
  }

  if (options.type === "evaluasi") {
    const rows = await db.query<{
      batch_code: string;
      condition_status: string;
      data_quality_status: string;
      reasons: string;
      operational_alerts: string;
      created_at: string;
    }>(
      `select b.batch_code, e.condition_status, e.data_quality_status,
              e.reasons::text as reasons, e.operational_alerts::text as operational_alerts,
              e.created_at
       from condition_evaluations e join batches b on b.id = e.batch_id
       where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
         and ($2::uuid is null or e.batch_id = $2::uuid)
         and e.created_at >= now() - ($3::int * interval '1 day')
       order by e.created_at desc
       limit 5000`,
      [orgIds, batchId, days],
    );
    return {
      columns: [
        "batch_code",
        "status_kondisi",
        "kualitas_data",
        "alasan_evaluasi",
        "peringatan_operasional",
        "dievaluasi_at",
      ],
      rows: rows.map((r) => [
        r.batch_code,
        r.condition_status,
        r.data_quality_status,
        r.reasons,
        r.operational_alerts,
        r.created_at,
      ]),
      appliedFilters: { periodDays: days, batchId },
    };
  }

  // audit
  const rows = await db.query<{
    batch_code: string | null;
    event_type: string;
    chain_tx_hash: string | null;
    chain_sync_status: string;
    created_at: string;
    receipt_confirmed_at: string | null;
  }>(
    `select b.batch_code, r.event_type, r.chain_tx_hash, r.chain_sync_status,
            r.created_at, r.receipt_confirmed_at
     from transaction_references r
     left join batches b on b.id = r.batch_id
     where r.batch_id in (select id from batches where org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[]))
       and ($2::uuid is null or r.batch_id = $2::uuid)
       and r.created_at >= now() - ($3::int * interval '1 day')
     order by r.created_at desc
     limit 5000`,
    [orgIds, batchId, days],
  );
  return {
    columns: [
      "batch_code",
      "tipe_peristiwa",
      "hash_transaksi",
      "status_sinkronisasi",
      "dicatat_at",
      "dikonfirmasi_at",
    ],
    rows: rows.map((r) => [
      r.batch_code,
      r.event_type,
      r.chain_tx_hash,
      r.chain_sync_status,
      r.created_at,
      r.receipt_confirmed_at,
    ]),
    appliedFilters: { periodDays: days, batchId },
  };
}

/** Opsi batch untuk filter laporan (ringan). */
export async function listBatchOptions(
  db: DbAdapter,
  session: Session,
): Promise<Array<{ id: string; batchCode: string }>> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) return [];
  const rows = await db.query<{ id: string; batch_code: string }>(
    `select id, batch_code from batches
     where org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[])
     order by created_at desc limit 100`,
    [orgIds],
  );
  return rows.map((r) => ({ id: r.id, batchCode: r.batch_code }));
}

/* ------------------------------------------------------------------ */
/* Pengaturan                                                          */
/* ------------------------------------------------------------------ */

export interface CategoryProfileView {
  orgId: string;
  categoryId: string;
  categoryName: string;
  handlingMode: "COLD_CHAIN" | "NON_COLD_CHAIN";
  profiles: Array<{
    profileId: string;
    version: number;
    isLocked: boolean;
    staleAfterSeconds: number;
    rules: Array<{
      code: string;
      unit: string;
      required: boolean;
      minPPM: string | null;
      maxPPM: string | null;
      toleranceSeconds: number | null;
      severity: string;
    }>;
  }>;
}

export async function listCategoryProfiles(
  db: DbAdapter,
  session: Session,
): Promise<CategoryProfileView[]> {
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) return [];

  const cats = await db.query<{
    org_id: string;
    id: string;
    name: string;
    handling_mode: string;
  }>(
    `select distinct c.id, c.org_id, c.name, c.handling_mode from product_categories c
     where c.org_id = any($1::uuid[])
        or exists (select 1 from batches b where b.category_id = c.id and (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[])))
     order by c.name`,
    [orgIds],
  );

  const profiles = await db.query<{
    id: string;
    category_id: string;
    version: number;
    is_locked: boolean;
    stale_after_seconds: number;
  }>(
    `select p.id, p.category_id, p.version, p.is_locked, p.stale_after_seconds
     from monitoring_profiles p join product_categories c on c.id = p.category_id
     where c.org_id = any($1::uuid[])
        or exists (select 1 from batches b where b.category_id = c.id and (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[])))
     order by c.name, p.version desc`,
    [orgIds],
  );

  const rules = await db.query<{
    profile_id: string;
    parameter_code: string;
    unit: string;
    required: boolean;
    min_value_ppm: string | null;
    max_value_ppm: string | null;
    tolerance_seconds: number | null;
    severity: string;
  }>(
    `select r.profile_id, r.parameter_code, d.unit, r.required,
            r.min_value_ppm, r.max_value_ppm, r.tolerance_seconds, r.severity
     from profile_parameter_rules r
     join monitoring_parameter_definitions d on d.code = r.parameter_code
     join monitoring_profiles p on p.id = r.profile_id
     join product_categories c on c.id = p.category_id
     where c.org_id = any($1::uuid[])
        or exists (select 1 from batches b where b.category_id = c.id and (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[])))`,
    [orgIds],
  );

  return cats.map((c) => ({
    orgId: c.org_id,
    categoryId: c.id,
    categoryName: c.name,
    handlingMode: c.handling_mode as "COLD_CHAIN" | "NON_COLD_CHAIN",
    profiles: profiles
      .filter((p) => p.category_id === c.id)
      .map((p) => ({
        profileId: p.id,
        version: p.version,
        isLocked: p.is_locked,
        staleAfterSeconds: p.stale_after_seconds,
        rules: rules
          .filter((r) => r.profile_id === p.id)
          .map((r) => ({
            code: r.parameter_code,
            unit: r.unit,
            required: r.required,
            minPPM: r.min_value_ppm,
            maxPPM: r.max_value_ppm,
            toleranceSeconds: r.tolerance_seconds,
            severity: r.severity,
          })),
      })),
  }));
}

/** Opsi kategori+profil untuk form daftar batch (registerBatch). */
export async function listCategoryOptions(
  db: DbAdapter,
  session: Session,
): Promise<
  Array<{
    categoryId: string;
    categoryName: string;
    handlingMode: "COLD_CHAIN" | "NON_COLD_CHAIN";
    profiles: Array<{ profileId: string; version: number }>;
  }>
> {
  const cats = await listCategoryProfiles(db, session);
  return cats.map((c) => ({
    categoryId: c.categoryId,
    categoryName: c.categoryName,
    handlingMode: c.handlingMode,
    profiles: c.profiles.map((p) => ({ profileId: p.profileId, version: p.version })),
  }));
}

/** Titik yang ditugaskan ke user (untuk form verifikasi). */
export async function listMyAssignedPoints(
  db: DbAdapter,
  session: Session,
): Promise<Array<{ id: string; publicName: string; orgName: string }>> {
  const rows = await db.query<{ id: string; public_name: string; org_name: string }>(
    `select p.id, p.public_name, o.name as org_name
     from point_assignments a
     join distribution_points p on p.id = a.point_id
     join orgs o on o.id = p.org_id
     where a.user_id = $1 and p.is_active = true
       and exists (select 1 from memberships m where m.user_id = a.user_id and m.org_id = p.org_id and m.role != 'CONTRACT_ADMIN')
     order by p.public_name`,
    [session.user.id],
  );
  return rows.map((r) => ({
    id: r.id,
    publicName: r.public_name,
    orgName: r.org_name,
  }));
}

export interface RecentAccessAttempt {
  id: string;
  batchCode: string | null;
  publicIdUsed: string;
  pointName: string | null;
  result: "SAH" | "TIDAK_SAH" | "ANOMALI";
  detail: string;
  attemptedAt: string;
}

/** Riwayat percobaan verifikasi akses terbaru dalam cakupan organisasi/petugas. */
export async function listRecentAccessAttempts(
  db: DbAdapter,
  session: Session,
  limit = 15,
): Promise<RecentAccessAttempt[]> {
  const orgIds = session.memberships.map((m) => m.orgId);
  const rows = await db.query<{
    id: string;
    batch_code: string | null;
    public_id_used: string;
    point_name: string | null;
    result: "SAH" | "TIDAK_SAH" | "ANOMALI";
    detail_offchain: string;
    attempted_at: string;
  }>(
    `select a.id, b.batch_code, a.public_id_used, p.public_name as point_name,
            a.result, a.detail_offchain, a.attempted_at
     from access_attempts a
     left join batches b on b.id = a.batch_id
     left join distribution_points p on p.id = a.point_id
     where a.actor_user_id = $1::uuid
        or (b.id is not null and (b.org_id = any($2::uuid[]) or b.custodian_org_id = any($2::uuid[])))
     order by a.attempted_at desc
     limit $3`,
    [session.user.id, orgIds, Math.min(Math.max(limit, 1), 50)],
  );
  return rows.map((r) => ({
    id: r.id,
    batchCode: r.batch_code,
    publicIdUsed: r.public_id_used,
    pointName: r.point_name,
    result: r.result,
    detail: r.detail_offchain,
    attemptedAt: r.attempted_at,
  }));
}
