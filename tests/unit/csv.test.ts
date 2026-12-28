import { describe, it, expect } from "vitest";
import { buildCsv, csvRow } from "@/lib/csv";

/**
 * Ekspor CSV (REKOMENDASI-FITUR §4.4): karakter khusus aman dan
 * formula spreadsheet dieksekusi.
 */
describe("csv builder", () => {
  it("membungkus sel dengan koma/kutip/newline tanpa mengubah makna", () => {
    expect(csvRow(["abc", "a,b", 'q"uote', "line\nbreak", 12, null])).toBe(
      'abc,"a,b","q""uote","line\nbreak",12,',
    );
  });

  it("mencegah eksekusi formula spreadsheet dari masukan pengguna", () => {
    expect(csvRow(["=SUM(A1:A2)"])).toBe("'=SUM(A1:A2)");
    expect(csvRow(["+1+1"])).toBe("'+1+1");
    expect(csvRow(["-2+3"])).toBe("'-2+3");
    expect(csvRow(["@import"])).toBe("'@import");
    expect(csvRow(["\tformula"])).toBe("'\tformula");
    expect(csvRow(["\rCMD"])).toBe("'\rCMD");
  });

  it("menerbitkan metadata #, baris kosong, header, lalu data dengan CRLF", () => {
    const csv = buildCsv(
      ["Judul laporan", "Zona: Asia/Jakarta"],
      ["batch_code", "status"],
      [
        ["BATCH-001", "COMPLIANT"],
        ["BATCH-002", "AT_RISK"],
      ],
    );
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("# Judul laporan");
    expect(lines[1]).toBe("# Zona: Asia/Jakarta");
    expect(lines[2]).toBe("");
    expect(lines[3]).toBe("batch_code,status");
    expect(lines[4]).toBe("BATCH-001,COMPLIANT");
    expect(lines[5]).toBe("BATCH-002,AT_RISK");
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});
