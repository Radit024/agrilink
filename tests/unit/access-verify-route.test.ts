import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  readSession: vi.fn(),
  bearerSession: vi.fn(),
  verify: vi.fn(),
  db: { query: vi.fn() },
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "signed-cookie" }) }),
}));
vi.mock("@/server/auth/app-session", () => ({
  APP_SESSION_COOKIE: "agrilink_session",
  readAppSession: mocks.readSession,
}));
vi.mock("@/server/auth/session", () => ({ requireSession: mocks.bearerSession }));
vi.mock("@/server/auth/directory", () => ({ appUserDirectory: {} }));
vi.mock("@/server/db/adapter", () => ({ getDbAdapter: async () => mocks.db }));
vi.mock("@/server/actions/access", () => ({ verifyAccess: mocks.verify }));

import { POST } from "@/app/api/access/verify/route";

describe("verification HTTP authentication boundary", () => {
  const session = { user: { id: "user" }, memberships: [] };
  const input = { publicId: "AG23-7QXB-KF4M-9R2T", code: "invalid-code", locationId: "point" };
  const request = (authorization?: string) =>
    new Request("http://localhost/api/access/verify", {
      method: "POST",
      headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) },
      body: JSON.stringify(input),
    });
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verify.mockResolvedValue({ result: "TIDAK_SAH", reason: "Verifikasi tidak berhasil." });
  });
  it("uses the verified browser session and retains domain validation", async () => {
    mocks.readSession.mockResolvedValue(session);
    expect((await POST(request())).status).toBe(200);
    expect(mocks.readSession).toHaveBeenCalledWith("signed-cookie");
    expect(mocks.verify).toHaveBeenCalledWith(input, mocks.db, session, "unknown");
  });
  it("rejects missing, expired, or tampered cookies before verification", async () => {
    mocks.readSession.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(401);
    expect(mocks.verify).not.toHaveBeenCalled();
  });
  it("preserves bearer API clients", async () => {
    mocks.bearerSession.mockResolvedValue(session);
    expect((await POST(request("Bearer token"))).status).toBe(200);
    expect(mocks.bearerSession).toHaveBeenCalledWith("Bearer token", {});
    expect(mocks.readSession).not.toHaveBeenCalled();
  });
  it("does not fall back to cookie when an explicit bearer credential is invalid", async () => {
    mocks.bearerSession.mockRejectedValue(new Error("invalid token"));
    mocks.readSession.mockResolvedValue(session);
    expect((await POST(request("Bearer bad"))).status).toBe(401);
    expect(mocks.readSession).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
  });
});
