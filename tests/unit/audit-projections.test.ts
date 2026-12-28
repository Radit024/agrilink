import { describe, expect, it } from "vitest";
import { profileSnapshotView } from "@/modules/monitoring-profile/snapshot-view";
import { assessDataAvailability } from "@/modules/condition-policy/data-availability";
import { toLocalDateTimeInput } from "@/lib/local-datetime";

describe("persisted profile compatibility", () => {
  it("normalizes canonical bounds and legacy DTO bounds without changing zero", () => {
    const view = profileSnapshotView(
      JSON.stringify({
        handlingMode: "COLD_CHAIN",
        version: 2,
        staleAfterSeconds: 900,
        rules: [
          { code: "TEMPERATURE", unit: "°C", required: true, min: "0", max: "6000000" },
          { code: "HUMIDITY", unit: "%RH", minPPM: 1000000, maxPPM: 9000000 },
        ],
      }),
    );
    expect(view?.rules.map((r) => [r.minPPM, r.maxPPM])).toEqual([
      [0, 6000000],
      [1000000, 9000000],
    ]);
    expect(profileSnapshotView("invalid")).toBeNull();
  });
});

describe("live data availability versus historical evaluation", () => {
  const now = new Date("2026-10-26T00:00:00Z");
  const base = {
    readAt: new Date(now.getTime() - 900000),
    staleAfterSeconds: 900,
    deviceHealth: "ONLINE",
    requiredCodes: ["TEMPERATURE"],
    measuredCodes: ["TEMPERATURE"],
  };
  it("keeps the exact freshness boundary available then marks old data unavailable", () => {
    expect(assessDataAvailability(base, now).dataQualityStatus).toBe("AVAILABLE");
    expect(assessDataAvailability(base, new Date(now.getTime() + 1)).reasons).toContain(
      "READING_STALE",
    );
  });
  it("does not treat missing reading, offline or missing required values as available", () => {
    expect(assessDataAvailability({ ...base, readAt: null }, now).dataQualityStatus).toBe(
      "DATA_UNAVAILABLE",
    );
    expect(assessDataAvailability({ ...base, deviceHealth: "OFFLINE" }, now).reasons).toContain(
      "DEVICE_OFFLINE",
    );
    expect(assessDataAvailability({ ...base, measuredCodes: [] }, now).reasons).toContain(
      "REQUIRED_PARAM_MISSING:TEMPERATURE",
    );
  });
  it("keeps datetime-local aligned with the local device clock", () => {
    const date = new Date(2026, 9, 26, 8, 35);
    expect(toLocalDateTimeInput(date)).toBe("2026-10-26T08:35");
  });
});
