import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { eventText, logText, logTextList, statusText } from "@/lib/log-text";
import { classifyAccess } from "@/modules/access-verification";

describe("teks log untuk orang awam", () => {
  it("menerjemahkan setiap hasil verifikasi akses", () => {
    const flags = [true, false];
    for (const batchExists of flags)
      for (const codeHashMatches of flags)
        for (const withinSchedule of flags)
          for (const locationMatches of flags)
            for (const batchNotPaused of flags) {
              const { internalDetail } = classifyAccess({
                batchExists,
                codeHashMatches,
                withinSchedule,
                locationMatches,
                batchNotPaused,
              });
              expect(logText(internalDetail)).not.toBe(internalDetail);
              expect(logText(internalDetail)).not.toMatch(/[A-Z]{2,}|_/);
            }
    expect(logText("CODE_HASH_MISMATCH")).toBe("Kode akses salah atau tidak berlaku");
  });

  it("punya kalimat untuk setiap kode yang dibuat modul kondisi", () => {
    const source = ["index.ts", "data-availability.ts"]
      .map((f) => readFileSync(`src/modules/condition-policy/${f}`, "utf8"))
      .join("\n");
    const codes = [...source.matchAll(/(?:reasons|alerts)\.(?:push|unshift)\("([A-Z_]+)"\)/g)].map(
      (m) => m[1],
    );
    expect(codes.length).toBeGreaterThan(8);
    for (const code of codes) expect(logText(code)).toMatch(/^[A-Z][^_]+ [^_]+$/);
    // bukan sekadar hasil cadangan dari nama kodenya
    for (const code of codes)
      expect(logText(code).toLowerCase()).not.toBe(code.toLowerCase().replaceAll("_", " "));
  });

  it("menerjemahkan kode yang membawa nama parameter", () => {
    expect(logText("REQUIRED_PARAM_MISSING:TEMPERATURE")).toBe("Data suhu belum tercatat");
    expect(logText("WARNING_HUMIDITY")).toBe("Kelembapan di luar batas");
  });

  it("mempertahankan kalimat lama dan merapikan kode tak dikenal", () => {
    expect(logText("AT_RISK: Suhu 8.4°C melebihi batas")).toBe("Suhu 8.4°C melebihi batas");
    expect(logText("Kode otorisasi salah")).toBe("Kode otorisasi salah");
    expect(logText("KODE_BARU_LAIN")).toBe("Kode baru lain");
    expect(logTextList(["DOOR_OPEN", "TEMP_SPIKE"])).toBe(
      "Pintu penyimpanan terbuka; Suhu naik mendadak",
    );
  });

  it("menerjemahkan peristiwa dan status", () => {
    expect(eventText("VALID_ACCESS")).toBe("Verifikasi Akses Sah");
    expect(statusText("NOT_EVALUATED")).toBe("Belum dievaluasi");
  });
});
