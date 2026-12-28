"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { revokeOrganizationMembership } from "./organization-memberships";
import { auditLog, newCorrelationId } from "../audit/log";
import { getDbAdapter } from "@/server/db/adapter";
import { createManagedInvitation } from "./invitations";

export interface ActionResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function inviteOrganizationUser(
  input: unknown,
): Promise<ActionResult<{ token: string; expiresAt: string }>> {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  const parsed = z
    .object({
      email: z.string().email(),
      orgId: z.guid(),
      role: z.enum(["PRODUCER_ADMIN", "FACTORY_STAFF", "DISTRIBUTOR_ADMIN", "RETAILER_ADMIN"]),
    })
    .safeParse(input);
  if (!parsed.success)
    return { ok: false, error: "Periksa email, organisasi, dan peran undangan." };
  try {
    const result = await createManagedInvitation(
      { ...parsed.data, ttlHours: 48 },
      await getDbAdapter(),
      session,
    );
    return {
      ok: true,
      data: { token: result.rawToken, expiresAt: result.expiresAt.toISOString() },
    };
  } catch {
    return {
      ok: false,
      error: "Undangan gagal dibuat. Pastikan peran sesuai organisasi yang Anda kelola.",
    };
  }
}

export async function removeUserMembership(input: unknown): Promise<ActionResult> {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return { ok: false, error: "Sesi berakhir. Silakan masuk kembali." };
  const parsed = z.object({ membershipId: z.guid(), userId: z.guid() }).safeParse(input);
  if (!parsed.success || parsed.data.userId === session.user.id)
    return { ok: false, error: "Keanggotaan sendiri tidak dapat dihapus di sini." };
  try {
    const db = await getDbAdapter();
    const removed = await revokeOrganizationMembership(parsed.data, db, session);
    if (!removed)
      return { ok: false, error: "Keanggotaan tidak ditemukan atau tidak dapat Anda kelola." };
    revalidatePath("/mainapp/superadmin/roles");
    await auditLog(
      db,
      newCorrelationId(),
      "ORGANIZATION_REVOKE_MEMBERSHIP",
      parsed.data,
      session.user.did,
    );
    return { ok: true };
  } catch {
    return { ok: false, error: "Layanan tidak tersedia. Coba kembali." };
  }
}
