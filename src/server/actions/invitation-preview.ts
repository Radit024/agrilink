"use server";
import { z } from "zod";
import { verify } from "@node-rs/argon2";
import { getDbAdapter } from "../db/adapter";
import { checkBucket } from "../rate-limit/postgres";
import { createHash } from "node:crypto";

export async function previewInvitation(input: unknown): Promise<boolean> {
  const parsed = z
    .object({ email: z.string().email().max(254), token: z.string().min(16).max(128) })
    .safeParse(input);
  if (!parsed.success) return false;
  try {
    const db = await getDbAdapter();
    const key = createHash("sha256").update(parsed.data.email.toLowerCase()).digest("hex");
    if (!(await checkBucket(db, `invite-preview:${key}`, 5)).allowed) return false;
    const invites = await db.query<{ invitation_token_hash: string }>(
      `select invitation_token_hash from invitations where lower(email) = lower($1) and accepted_at is null and revoked_at is null and expires_at > now() limit 20`,
      [parsed.data.email],
    );
    for (const invite of invites)
      if (await verify(invite.invitation_token_hash, parsed.data.token)) return true;
    return false;
  } catch {
    return false;
  }
}
