import type { Metadata } from "next";
import { cookies } from "next/headers";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import { listMyAssignedPoints, listRecentAccessAttempts } from "@/server/queries/internal";
import { AccessVerificationForm } from "@/components/verify/access-verification-form";
import { StatePanel } from "@/components/shared/state-panel";
import { AccessResultBadge } from "@/components/status/status-badges";
import { formatDateTime } from "@/components/shared/handoff-timeline";
import { logText } from "@/lib/log-text";

export const metadata: Metadata = { title: "Verifikasi QR" };
export const dynamic = "force-dynamic";

export default async function VerificationPage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string }>;
}) {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDbAdapter();
  const [{ batch }, points, attempts] = await Promise.all([
    searchParams,
    listMyAssignedPoints(db, session),
    listRecentAccessAttempts(db, session, 15),
  ]);

  if (points.length === 0) {
    return (
      <div className="pb-8">
        <StatePanel
          state="no-access"
          title="Belum ada titik distribusi yang ditugaskan kepada Anda"
          description="Hubungi administrator organisasi untuk menugaskan Anda ke titik distribusi sebelum melakukan verifikasi akses."
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 pb-8 xl:grid-cols-12">
      {/* Left: Form Verifikasi (5 cols) */}
      <div className="xl:col-span-5">
        <AccessVerificationForm points={points} initialPublicId={batch} />
      </div>

      {/* Right: Riwayat Verifikasi (7 cols) */}
      <section className="rounded-[20px] border border-border bg-card p-5 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Riwayat Verifikasi</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              15 percobaan verifikasi akses terbaru pada titik distribusi
            </p>
          </div>
          <span className="text-xs text-ink-muted tnum">{attempts.length} catatan</span>
        </div>

        {attempts.length === 0 ? (
          <div className="rounded-[14px] border border-border bg-surface-muted px-4 py-12 text-center">
            <p className="text-sm font-medium text-ink">Belum ada riwayat verifikasi</p>
            <p className="mt-1 text-xs text-ink-muted">
              Hasil verifikasi akses sah, anomali, maupun tidak sah akan tercatat di tabel ini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-surface-muted text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  <th className="rounded-l-[10px] py-2.5 pl-3 pr-2">Waktu</th>
                  <th className="px-2 py-2.5">Batch</th>
                  <th className="px-2 py-2.5">Titik</th>
                  <th className="rounded-r-[10px] py-2.5 pl-2 pr-3 text-right">Hasil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {attempts.map((a) => (
                  <tr key={a.id} className="transition-colors hover:bg-row-highlight">
                    <td className="whitespace-nowrap py-3 pl-3 pr-2 text-xs text-ink-muted tnum">
                      {formatDateTime(a.attemptedAt)}
                    </td>
                    <td className="px-2 py-3">
                      <p className="font-mono text-xs font-medium text-ink">
                        {a.batchCode ?? a.publicIdUsed}
                      </p>
                      <p className="mt-0.5 max-w-[220px] text-[11px] leading-4 text-ink-muted">
                        {logText(a.detail)}
                      </p>
                    </td>
                    <td className="max-w-[120px] truncate px-2 py-3 text-xs text-ink-muted">
                      {a.pointName ?? "Tidak tercatat"}
                    </td>
                    <td className="whitespace-nowrap py-3 pl-2 pr-3 text-right">
                      <AccessResultBadge value={a.result} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
