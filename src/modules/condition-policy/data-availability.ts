export function assessDataAvailability(
  input: {
    readAt: Date | null;
    staleAfterSeconds: number | null;
    deviceHealth: string | null;
    requiredCodes: readonly string[];
    measuredCodes: readonly string[];
  },
  now = new Date(),
) {
  const ageSeconds = input.readAt
    ? Math.max(0, (now.getTime() - input.readAt.getTime()) / 1000)
    : null;
  const stale =
    ageSeconds !== null &&
    (input.staleAfterSeconds === null ||
      !Number.isFinite(ageSeconds) ||
      ageSeconds > input.staleAfterSeconds);
  const missing = input.requiredCodes.filter((code) => !input.measuredCodes.includes(code));
  const reasons: string[] = [];
  if (!input.readAt) reasons.push("READING_MISSING");
  if (input.deviceHealth === "OFFLINE") reasons.push("DEVICE_OFFLINE");
  else if (input.deviceHealth === "STALE") reasons.push("DEVICE_STALE");
  else if (stale) reasons.push("READING_STALE");
  reasons.push(...missing.map((code) => `REQUIRED_PARAM_MISSING:${code}`));
  return {
    ageSeconds,
    stale,
    missing,
    reasons,
    dataQualityStatus: reasons.length ? ("DATA_UNAVAILABLE" as const) : ("AVAILABLE" as const),
  };
}
