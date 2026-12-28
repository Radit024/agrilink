import type { Metadata } from "next";
import { cookies } from "next/headers";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import { listHandoffs, listHandoffableBatches } from "@/server/queries/internal";
import { InitiateHandoffDialog } from "@/components/handoff/handoff-dialogs";
import { HandoffList } from "@/components/handoff/handoff-list";

export const metadata: Metadata = { title: "Serah Terima" };
export const dynamic = "force-dynamic";

export default async function HandoffPage() {
  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDbAdapter();

  const [intents, handoffable] = await Promise.all([
    listHandoffs(db, session),
    listHandoffableBatches(db, session),
  ]);

  return (
    <div className="pb-8">
      <HandoffList intents={intents} actionSlot={<InitiateHandoffDialog batches={handoffable} />} />
    </div>
  );
}
