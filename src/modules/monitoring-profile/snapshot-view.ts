/** Read compatibility for persisted domain snapshots; never mutates historical data. */
export interface ProfileSnapshotView {
  handlingMode: string;
  version: number;
  staleAfterSeconds: number;
  rules: Array<{
    code: string;
    unit: string;
    required: boolean;
    minPPM: number | null;
    maxPPM: number | null;
    toleranceSeconds: number | null;
    severity: string;
  }>;
}

export function profileSnapshotView(input: unknown): ProfileSnapshotView | null {
  try {
    const value = typeof input === "string" ? JSON.parse(input) : input;
    if (!value || typeof value !== "object" || !Array.isArray(value.rules)) return null;
    const number = (v: unknown): number | null => {
      if (v === undefined || v === null || v === "") return null;
      const n = Number(v);
      return Number.isSafeInteger(n) ? n : null;
    };
    return {
      handlingMode: value.handlingMode,
      version: Number(value.version),
      staleAfterSeconds: Number(value.staleAfterSeconds),
      rules: value.rules.map((rule: Record<string, unknown>) => ({
        code: String(rule.code),
        unit: String(rule.unit),
        required: rule.required === true,
        minPPM: number(rule.minPPM ?? rule.min),
        maxPPM: number(rule.maxPPM ?? rule.max),
        toleranceSeconds: number(rule.toleranceSeconds),
        severity: String(rule.severity),
      })),
    };
  } catch {
    return null;
  }
}
