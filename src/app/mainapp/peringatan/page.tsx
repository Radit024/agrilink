import type { Metadata } from "next";
import { cookies } from "next/headers";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import {
  listAlertCenter,
  type AlertCategory,
  type AlertUrgency,
  ALERT_URGENCY_VALUES,
} from "@/server/queries/alerts";
import { listBatchOptions } from "@/server/queries/internal";
import type { AlertFollowupStatus } from "@/server/actions/alert-followups";
import { AlertCenterClient } from "./alert-center-client";

export const metadata: Metadata = { title: "Peringatan" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function PeringatanPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const params = await searchParams;

  const get = (k: string) => {
    const v = params[k];
    return typeof v === "string" && v ? v : null;
  };

  const periodParam = Number(get("periode") ?? 14);
  const periodDays = [0, 7, 14, 30].includes(periodParam) ? periodParam : 14;
  const category = get("kategori") as AlertCategory | null;
  const urgency = get("urgensi") as AlertUrgency | null;
  const status = get("status") as AlertFollowupStatus | null;

  const db = await getDbAdapter();
  const [result, batchOptions] = await Promise.all([
    listAlertCenter(db, session, {
      batchId: get("batch"),
      category:
        category && ["AT_RISK", "DATA_UNAVAILABLE", "OPERATIONAL"].includes(category)
          ? category
          : null,
      urgency: urgency && ALERT_URGENCY_VALUES.includes(urgency) ? urgency : null,
      status: status && ["BARU", "DITINJAU", "SELESAI"].includes(status) ? status : null,
      periodDays,
    }),
    listBatchOptions(db, session),
  ]);

  return (
    <div className="pb-8">
      <AlertCenterClient
        items={result.items}
        counts={result.counts}
        batchOptions={batchOptions}
        periodDays={result.periodDays}
        filters={{
          batchId: get("batch"),
          category,
          urgency,
          status,
        }}
      />
    </div>
  );
}
