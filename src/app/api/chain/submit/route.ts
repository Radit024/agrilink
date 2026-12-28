import { NextResponse } from "next/server";
import { z } from "zod";
import { getDbAdapter } from "@/server/db/adapter";
import { requireRequestSession } from "@/server/auth/request-session";
import { prepareChainCall, recordChainTransaction } from "@/server/chain/submit";

export const runtime = "nodejs";
const inputSchema = z.object({
  transactionReferenceId: z.guid(),
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

export async function GET(request: Request) {
  try {
    const session = await requireRequestSession(request);
    const id = new URL(request.url).searchParams.get("referenceId") ?? "";
    return NextResponse.json(await prepareChainCall(await getDbAdapter(), session, id));
  } catch {
    return NextResponse.json({ error: "Transaksi tidak dapat disiapkan." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRequestSession(request);
    const input = inputSchema.parse(await request.json());
    return NextResponse.json(
      await recordChainTransaction(
        await getDbAdapter(),
        session,
        input.transactionReferenceId,
        input.txHash,
      ),
    );
  } catch {
    return NextResponse.json({ error: "Transaksi tidak dapat diverifikasi." }, { status: 400 });
  }
}
