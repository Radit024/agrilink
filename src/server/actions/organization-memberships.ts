import { z } from "zod";
import type { Session } from "../auth/session";
import type { DbAdapter } from "./invitations";
import { managedOrganizationIds } from "../auth/organization-admin";

export async function revokeOrganizationMembership(
  input: unknown,
  db: DbAdapter,
  session: Session,
) {
  const data = z.object({ membershipId: z.guid(), userId: z.guid() }).parse(input);
  if (data.userId === session.user.id) return false;
  const result = await db.query<{ id: string }>(
    `with removed as (
       delete from memberships where id = $1 and user_id = $2 and org_id = any($3::uuid[])
         and role != 'CONTRACT_ADMIN' returning id, user_id, org_id
     ), assignments as (
       delete from point_assignments a using distribution_points p, removed r
       where a.point_id = p.id and p.org_id = r.org_id and a.user_id = r.user_id
         and not exists (select 1 from memberships m where m.user_id = r.user_id
           and m.org_id = r.org_id and m.id != r.id and m.role != 'CONTRACT_ADMIN')
     ) select id from removed`,
    [data.membershipId, data.userId, managedOrganizationIds(session)],
  );
  return result.length > 0;
}
