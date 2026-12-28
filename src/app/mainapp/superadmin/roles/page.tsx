import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import { listAllOrganizations, listAllUsersWithRoles } from "@/server/queries/user-roles";
import { RoleManagementClient } from "@/components/superadmin/role-management-client";
import { managedOrganizationIds } from "@/server/auth/organization-admin";

export const metadata: Metadata = {
  title: "Manajemen Peran",
};

export const dynamic = "force-dynamic";

export default async function SuperadminRolesPage() {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) redirect("/masuk");

  const isAuthorized = managedOrganizationIds(session).length > 0;
  if (!isAuthorized) {
    redirect("/mainapp/dashboard");
  }

  const db = await getDbAdapter();
  const [organizations, { users }] = await Promise.all([
    listAllOrganizations(db, session),
    listAllUsersWithRoles(db, session),
  ]);

  return (
    <div className="space-y-6 pb-8">
      {/* Shared Sub-navigation Tabs */}
      <nav
        aria-label="Navigasi pengaturan"
        className="inline-flex items-center gap-1 rounded-[12px] bg-surface-muted p-1"
      >
        <Link
          href="/mainapp/pengaturan"
          className="min-h-9 inline-flex items-center rounded-[8px] border border-transparent px-3.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
        >
          Pengaturan Umum
        </Link>
        <Link
          href="/mainapp/superadmin/roles"
          aria-current="page"
          className="min-h-9 inline-flex items-center rounded-[8px] border border-border bg-card px-3.5 text-xs font-medium text-ink"
        >
          Manajemen Peran
        </Link>
      </nav>

      <RoleManagementClient
        initialUsers={users}
        organizations={organizations}
        currentUserId={session.user.id}
      />
    </div>
  );
}
