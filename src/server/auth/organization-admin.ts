import type { Session, Membership } from "./session";

export const ORGANIZATION_ADMIN_ROLES = [
  "PRODUCER_ADMIN",
  "DISTRIBUTOR_ADMIN",
  "RETAILER_ADMIN",
] as const;

export function managedOrganizationIds(session: Session): string[] {
  return [
    ...new Set(
      session.memberships
        .filter((m) => ORGANIZATION_ADMIN_ROLES.some((role) => role === m.role))
        .map((m) => m.orgId),
    ),
  ];
}

/** Contract controls do not grant authority over organization memberships. */
export function canInviteRole(session: Session, orgId: string, role: Membership["role"]): boolean {
  return session.memberships.some(
    (m) =>
      m.orgId === orgId &&
      ((m.role === "PRODUCER_ADMIN" && (role === "PRODUCER_ADMIN" || role === "FACTORY_STAFF")) ||
        (m.role === "DISTRIBUTOR_ADMIN" && role === "DISTRIBUTOR_ADMIN") ||
        (m.role === "RETAILER_ADMIN" && role === "RETAILER_ADMIN")),
  );
}
