import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifyAccess } from "@/server/actions/access";
import { requireSession } from "@/server/auth/session";
import { appUserDirectory } from "@/server/auth/directory";
import { getDbAdapter } from "@/server/db/adapter";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";

export const runtime = "nodejs";

/** POST /api/access/verify — verifikasi kode petugas (autentikasi Privy wajib). */
export async function POST(req: Request) {
  let session;
  try {
    const authorization = req.headers.get("authorization");
    session = authorization
      ? await requireSession(authorization, appUserDirectory)
      : await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  } catch {
    session = null;
  }
  if (!session) {
    return NextResponse.json(
      { result: "TIDAK_SAH", reason: "Sesi berakhir. Masuk kembali untuk melanjutkan." },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => null);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const db = await getDbAdapter();
  const result = await verifyAccess(body, db, session, ip);
  return NextResponse.json(result);
}
