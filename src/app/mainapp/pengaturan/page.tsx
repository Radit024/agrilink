import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ShieldAlert } from "lucide-react";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { managedOrganizationIds } from "@/server/auth/organization-admin";
import { getDbAdapter } from "@/server/db/adapter";
import { listCategoryProfiles } from "@/server/queries/internal";
import { listAllOrganizations, listAllUsersWithRoles } from "@/server/queries/user-roles";
import { OrganizationSetup } from "@/components/settings/organization-setup";

export const metadata: Metadata = { title: "Pengaturan" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDbAdapter();
  const orgIds = managedOrganizationIds(session);
  const canManageRoles = orgIds.length > 0;

  const [categories, organizations, { users }, points, assignments] = await Promise.all([
    listCategoryProfiles(db, session),
    listAllOrganizations(db, session),
    listAllUsersWithRoles(db, session),
    db.query<{ id: string; org_id: string; public_name: string }>(
      `select id, org_id, public_name from distribution_points where org_id = any($1::uuid[]) and is_active = true order by public_name`,
      [orgIds],
    ),
    db.query<{ user_id: string; point_id: string }>(
      `select a.user_id, a.point_id from point_assignments a join distribution_points p on p.id = a.point_id where p.org_id = any($1::uuid[])`,
      [orgIds],
    ),
  ]);

  return (
    <div className="space-y-6 pb-8">
      {/* Sub-navigation Tabs (FigCraft Pengaturan Umum | Manajemen Peran) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Navigasi pengaturan"
          className="inline-flex items-center gap-1 rounded-[12px] bg-surface-muted p-1"
        >
          <Link
            href="/mainapp/pengaturan"
            aria-current="page"
            className="min-h-9 inline-flex items-center rounded-[8px] border border-border bg-card px-3.5 text-xs font-medium text-ink"
          >
            Pengaturan Umum
          </Link>
          {canManageRoles ? (
            <Link
              href="/mainapp/superadmin/roles"
              className="min-h-9 inline-flex items-center rounded-[8px] border border-transparent px-3.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
            >
              Manajemen Peran
            </Link>
          ) : null}
        </nav>
      </div>

      <OrganizationSetup
        organizations={organizations}
        categories={categories}
        producerOrgIds={session.memberships
          .filter((m) => m.role === "PRODUCER_ADMIN")
          .map((m) => m.orgId)}
        users={users}
        points={points}
        assignments={assignments}
      />

      {/* Kontrol Darurat Kontrak (FigCraft Danger Hairline Card) */}
      <section className="rounded-[20px] border border-danger/35 bg-card p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-ink">Kontrol Darurat Kontrak</h2>
            <p className="text-xs leading-5 text-ink-muted">
              Kontrol jeda kontrak pintar dikelola terpisah dari operasional harian dan belum dibuka
              langsung melalui aplikasi web ini. Administrasi kontrak tidak memberikan hak mengelola
              pengguna lintas organisasi.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
