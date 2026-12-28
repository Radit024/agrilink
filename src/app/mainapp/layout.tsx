import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import { InternalShell, type ShellAlertPreview } from "@/components/shell/internal-shell";

const ROLE_LABELS: Record<string, string> = {
  PRODUCER_ADMIN: "Admin Produsen",
  DISTRIBUTOR_ADMIN: "Admin Distributor",
  RETAILER_ADMIN: "Admin Retailer",
  FACTORY_STAFF: "Petugas Pabrik",
  CONTRACT_ADMIN: "Admin Kontrak",
};

/**
 * Shell internal (FigCraft Prototype Agrilink):
 * - Desktop: 240px collapsible sidebar (#F5F5F7 / #1E1E1E) + clean topbar + Notification & Profile popovers
 * - Mobile: compact topbar + 5-tab bottom navigation + "Lainnya" Bottom Sheet with Theme Switcher
 * - Guard sesi: tanpa cookie sesi valid -> /masuk
 */
export default async function InternalLayout({ children }: { children: ReactNode }) {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) redirect("/masuk");

  const isDemo = session.user.did.startsWith("did:privy:seed:");
  const primaryMembership = session.memberships[0];
  const currentRole = primaryMembership?.role;
  const roleLabel = currentRole ? (ROLE_LABELS[currentRole] ?? currentRole) : "Petugas";
  const orgIds = session.memberships.map((m) => m.orgId);

  let orgName = "";
  let pendingHandoffsCount = 0;
  let activeAlertsCount = 0;
  let alertPreviews: ShellAlertPreview[] = [];

  if (orgIds.length > 0) {
    try {
      const db = await getDbAdapter();
      const [orgRows, handoffCountRows, alertRows] = await Promise.all([
        primaryMembership
          ? db.query<{ name: string }>(`select name from orgs where id = $1 limit 1`, [
              primaryMembership.orgId,
            ])
          : Promise.resolve([]),
        db.query<{ n: number }>(
          `select count(*)::int as n from handoff_intents i
           join batches b on b.id = i.batch_id
           where i.status = 'PENDING' and i.expires_at > now()
             and (i.recipient_org_id = any($1::uuid[]) or b.org_id = any($1::uuid[]) or b.custodian_org_id = any($1::uuid[]))`,
          [orgIds],
        ),
        db.query<{
          id: string;
          batch_id: string;
          batch_code: string;
          condition_status: string;
          data_quality_status: string;
        }>(
          `select id, id as batch_id, batch_code, condition_status, data_quality_status
           from batches
           where (org_id = any($1::uuid[]) or custodian_org_id = any($1::uuid[]))
             and (condition_status = 'AT_RISK' or data_quality_status = 'DATA_UNAVAILABLE')
           order by updated_at desc
           limit 5`,
          [orgIds],
        ),
      ]);

      orgName = orgRows[0]?.name ?? "";
      pendingHandoffsCount = handoffCountRows[0]?.n ?? 0;
      activeAlertsCount = alertRows.length;
      alertPreviews = alertRows.slice(0, 3).map((row) => ({
        id: row.id,
        batchId: row.batch_id,
        batchCode: row.batch_code,
        title:
          row.condition_status === "AT_RISK"
            ? "Kondisi Perlu Perhatian"
            : "Data Kondisi Tidak Tersedia",
        summary:
          row.condition_status === "AT_RISK"
            ? "Evaluasi terbaru berada di luar ambang profil standar. Tinjau detail batch."
            : "Pembacaan terbaru melewati batas waktu profil. Periksa sumber data simulator.",
        severity: row.condition_status === "AT_RISK" ? "warning" : "danger",
      }));
    } catch {
      // Tetap render shell meski ringkasan badge gagal dimuat
    }
  }

  return (
    <InternalShell
      displayName={session.user.displayName}
      email={session.user.email}
      roleLabel={roleLabel}
      orgName={orgName}
      isDemo={isDemo}
      currentRole={currentRole}
      pendingHandoffsCount={pendingHandoffsCount}
      activeAlertsCount={activeAlertsCount}
      alertPreviews={alertPreviews}
    >
      {children}
    </InternalShell>
  );
}
