import "server-only";
import type { DbAdapter } from "../actions/invitations";
import type { Session } from "../auth/session";
import {
  ALERT_STATUS_VALUES,
  type AlertCategory,
  type AlertFollowupStatus,
} from "../actions/alert-followups";

export type { AlertCategory, AlertFollowupStatus };

/**
 * Pusat peringatan lintas batch (REKOMENDASI-FITUR §4.3): mengelompokkan
 * hasil evaluasi (condition_evaluations) per batch + tanda tangan
 * peringatan agar satu gangguan tidak menjadi banyak tugas identik.
 * Status penanganan (BARU/DITINJAU/SELESAI) berasal dari tabel
 * alert_followups — terpisah dari hasil evaluasi kondisi batch.
 */

export type AlertUrgency = "KRITIS" | "SERIUS" | "INFO";

export const ALERT_URGENCY_VALUES: AlertUrgency[] = ["KRITIS", "SERIUS", "INFO"];

export interface AlertHistoryEntry {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  note: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface AlertCenterItem {
  id: string;
  batchId: string;
  batchCode: string;
  category: AlertCategory;
  alertKey: string;
  parameterCode: string;
  urgency: AlertUrgency;
  title: string;
  reasons: string[];
  alerts: string[];
  firstAt: string;
  lastAt: string;
  isOpen: boolean;
  latestConditionStatus: string | null;
  latestDataQualityStatus: string | null;
  status: AlertFollowupStatus | null;
  latestNote: string | null;
  handledByName: string | null;
  updatedAt: string | null;
  history: AlertHistoryEntry[];
}

export interface AlertCenterFilters {
  batchId?: string | null;
  category?: AlertCategory | null;
  urgency?: AlertUrgency | null;
  status?: AlertFollowupStatus | null;
  periodDays?: number;
}

export interface AlertCenterResult {
  items: AlertCenterItem[];
  counts: { total: number; baru: number; ditinjau: number; selesai: number; open: number };
  periodDays: number;
}

const URGENCY_BY_CATEGORY: Record<AlertCategory, AlertUrgency> = {
  AT_RISK: "KRITIS",
  DATA_UNAVAILABLE: "SERIUS",
  OPERATIONAL: "INFO",
};

const PARAM_CODES = ["TEMPERATURE", "HUMIDITY", "SHOCK_LEVEL", "DOOR_OPEN_DURATION"] as const;

function normalizeKey(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 240) || "PERINGATAN";
}

function extractParameterCode(key: string): string {
  for (const code of PARAM_CODES) {
    if (key.includes(code)) return code;
  }
  return "";
}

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

export async function listAlertCenter(
  db: DbAdapter,
  session: Session,
  filters: AlertCenterFilters = {},
): Promise<AlertCenterResult> {
  const periodDays =
    filters.periodDays === 0
      ? 0
      : Math.min(Math.max(Math.floor(filters.periodDays ?? 14) || 14, 1), 90);
  const orgIds = session.memberships.map((m) => m.orgId);
  if (orgIds.length === 0) {
    return {
      items: [],
      counts: { total: 0, baru: 0, ditinjau: 0, selesai: 0, open: 0 },
      periodDays,
    };
  }

  // Filter batch hanya berlaku bila batch dalam cakupan organisasi.
  const batchId = filters.batchId ?? null;
  if (batchId) {
    const accessible = await db.query<{ id: string }>(
      `select id from batches where id = $1
        and (org_id = any($2::uuid[]) or custodian_org_id = any($2::uuid[]))`,
      [batchId, orgIds],
    );
    if (accessible.length === 0) {
      return {
        items: [],
        counts: { total: 0, baru: 0, ditinjau: 0, selesai: 0, open: 0 },
        periodDays,
      };
    }
  }

  const evalRows = await db.query<{
    id: string;
    batch_id: string;
    batch_code: string;
    condition_status: string;
    data_quality_status: string;
    reasons: unknown;
    operational_alerts: unknown;
    created_at: string;
  }>(
    `select * from (select e.id, e.batch_id, b.batch_code, e.condition_status, e.data_quality_status,
            e.reasons, e.operational_alerts, e.created_at
     from condition_evaluations e
     join batches b on b.id = e.batch_id
     where (b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))
       and ($2::uuid is null or e.batch_id = $2::uuid)
       and ($3::int = 0 or e.created_at >= now() - ($3::int * interval '1 day'))
     order by e.created_at desc, e.id desc
     limit 2000) recent order by created_at asc, id asc`,
    [orgIds, batchId, periodDays],
  );

  interface Group {
    batchId: string;
    batchCode: string;
    category: AlertCategory;
    alertKey: string;
    parameterCode: string;
    firstAt: string;
    lastAt: string;
    lastEvalId: string;
    reasons: string[];
    alerts: string[];
    latestConditionStatus: string | null;
    latestDataQualityStatus: string | null;
    signatureActive: boolean;
  }

  const groups = new Map<string, Group>();
  const latestEvalByBatch = new Map<
    string,
    { id: string; created_at: string; reasons: string[]; alerts: string[] }
  >();

  for (const e of evalRows) {
    const reasons = parseJsonArray(e.reasons);
    const alerts = parseJsonArray(e.operational_alerts);
    latestEvalByBatch.set(e.batch_id, { id: e.id, created_at: e.created_at, reasons, alerts });

    const push = (category: AlertCategory, key: string, display: string[]) => {
      const alertKey = normalizeKey(key);
      const gk = `${e.batch_id}|${category}|${alertKey}`;
      const existing = groups.get(gk);
      if (existing) {
        existing.lastAt = e.created_at;
        existing.lastEvalId = e.id;
        existing.reasons = reasons.length > 0 ? reasons : existing.reasons;
        existing.alerts = alerts.length > 0 ? alerts : existing.alerts;
        existing.latestConditionStatus = e.condition_status;
        existing.latestDataQualityStatus = e.data_quality_status;
      } else {
        groups.set(gk, {
          batchId: e.batch_id,
          batchCode: e.batch_code,
          category,
          alertKey,
          parameterCode: extractParameterCode(alertKey),
          firstAt: e.created_at,
          lastAt: e.created_at,
          lastEvalId: e.id,
          reasons: display.length > 0 ? display : reasons,
          alerts,
          latestConditionStatus: e.condition_status,
          latestDataQualityStatus: e.data_quality_status,
          signatureActive: true,
        });
      }
    };

    if (e.condition_status === "AT_RISK") {
      const key = reasons[0] ?? "AT_RISK";
      push("AT_RISK", key, reasons.slice(0, 1).length > 0 ? reasons : [key]);
    }
    if (e.data_quality_status === "DATA_UNAVAILABLE") {
      const key = reasons[0] ?? "DATA_UNAVAILABLE";
      push("DATA_UNAVAILABLE", key, reasons);
    }
    for (const a of alerts) {
      push("OPERATIONAL", a, []);
    }
  }

  // Status tanda tangan pada evaluasi terakhir batch: menentukan
  // apakah peringatan masih berlanjut menurut data (bukan status petugas).
  for (const g of groups.values()) {
    const latest = latestEvalByBatch.get(g.batchId);
    g.signatureActive = latest?.id === g.lastEvalId;
  }

  // Gabungkan status penanganan
  const groupList = Array.from(groups.values());
  const batchIds = Array.from(new Set(groupList.map((g) => g.batchId)));
  const followupMap = new Map<
    string,
    {
      id: string;
      status: AlertFollowupStatus;
      latestNote: string | null;
      handledByName: string | null;
      updatedAt: string;
    }
  >();
  if (batchIds.length > 0) {
    const followups = await db.query<{
      id: string;
      batch_id: string;
      category: string;
      alert_key: string;
      status: AlertFollowupStatus;
      latest_note: string | null;
      handled_by_name: string | null;
      updated_at: string;
    }>(
      `select f.id, f.batch_id, f.category, f.alert_key, f.status, f.latest_note,
              u.display_name as handled_by_name, f.updated_at
       from alert_followups f
       left join app_users u on u.id = f.handled_by_app_user
       where f.batch_id = any($1::uuid[])`,
      [batchIds],
    );
    for (const f of followups) {
      followupMap.set(`${f.batch_id}|${f.category}|${f.alert_key}`, {
        id: f.id,
        status: f.status,
        latestNote: f.latest_note,
        handledByName: f.handled_by_name,
        updatedAt: f.updated_at,
      });
    }
  }

  // Riwayat perubahan status untuk followup yang cocok
  const historyMap = new Map<string, AlertHistoryEntry[]>();
  const followupIds = Array.from(followupMap.values()).map((f) => f.id);
  if (followupIds.length > 0) {
    const historyRows = await db.query<{
      id: string;
      followup_id: string;
      from_status: string | null;
      to_status: string;
      note: string | null;
      actor_name: string | null;
      created_at: string;
    }>(
      `select h.id, h.followup_id, h.from_status, h.to_status, h.note,
              u.display_name as actor_name, h.created_at
       from alert_followup_history h
       left join app_users u on u.id = h.actor_user_id
       where h.followup_id = any($1::uuid[])
       order by h.created_at desc`,
      [followupIds],
    );
    for (const h of historyRows) {
      const list = historyMap.get(h.followup_id) ?? [];
      list.push({
        id: h.id,
        fromStatus: h.from_status,
        toStatus: h.to_status,
        note: h.note,
        actorName: h.actor_name,
        createdAt: h.created_at,
      });
      historyMap.set(h.followup_id, list);
    }
  }

  let items: AlertCenterItem[] = groupList.map((g) => {
    const f = followupMap.get(`${g.batchId}|${g.category}|${g.alertKey}`);
    return {
      id: f?.id ?? `detected:${g.batchId}:${g.category}:${g.alertKey}`,
      batchId: g.batchId,
      batchCode: g.batchCode,
      category: g.category,
      alertKey: g.alertKey,
      parameterCode: g.parameterCode,
      urgency: URGENCY_BY_CATEGORY[g.category],
      title: g.reasons[0] ?? g.alertKey,
      reasons: g.reasons,
      alerts: g.alerts,
      firstAt: g.firstAt,
      lastAt: g.lastAt,
      isOpen: g.signatureActive,
      latestConditionStatus: g.latestConditionStatus,
      latestDataQualityStatus: g.latestDataQualityStatus,
      status: f?.status ?? "BARU",
      latestNote: f?.latestNote ?? null,
      handledByName: f?.handledByName ?? null,
      updatedAt: f?.updatedAt ?? null,
      history: f ? (historyMap.get(f.id) ?? []) : [],
    };
  });

  // Filter tampilan
  if (filters.category) items = items.filter((i) => i.category === filters.category);
  if (filters.urgency) items = items.filter((i) => i.urgency === filters.urgency);
  if (filters.status) {
    const want = filters.status;
    items = items.filter((i) => (i.status ?? "BARU") === want);
  }

  // Urutan: berlanjut dulu, lalu urgensi, lalu kejadian terbaru
  const urgencyRank: Record<AlertUrgency, number> = { KRITIS: 0, SERIUS: 1, INFO: 2 };
  items.sort((a, b) => {
    if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
    const ua = urgencyRank[a.urgency];
    const ub = urgencyRank[b.urgency];
    if (ua !== ub) return ua - ub;
    return new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime();
  });

  const allItems = groupList.map((g) => {
    const f = followupMap.get(`${g.batchId}|${g.category}|${g.alertKey}`);
    return { status: (f?.status ?? "BARU") as AlertFollowupStatus, isOpen: g.signatureActive };
  });

  return {
    items,
    counts: {
      total: allItems.length,
      baru: allItems.filter((i) => i.status === "BARU").length,
      ditinjau: allItems.filter((i) => i.status === "DITINJAU").length,
      selesai: allItems.filter((i) => i.status === "SELESAI").length,
      open: allItems.filter((i) => i.isOpen).length,
    },
    periodDays,
  };
}

export { ALERT_STATUS_VALUES };
