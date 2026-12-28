/**
 * Pembangun CSV (REKOMENDASI-FITUR §4.4): aman terhadap formula
 * spreadsheet (=, +, -, @, tab, CR di awal sel) dan karakter khusus
 * (koma, kutip, newline) tanpa mengubah makna nilai.
 */

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "string" ? value : String(value);
  // Mencegah eksekusi formula spreadsheet dari masukan pengguna (CSV injection).
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function csvRow(cells: Array<unknown>): string {
  return cells.map(csvCell).join(",");
}

/** Gabungkan baris metadata (komentar #) + header + baris data. */
export function buildCsv(
  metadataLines: string[],
  columns: string[],
  rows: Array<Array<string | number | null>>,
): string {
  const lines: string[] = [];
  for (const line of metadataLines) {
    lines.push(`# ${line}`);
  }
  lines.push("");
  lines.push(csvRow(columns));
  for (const row of rows) {
    lines.push(csvRow(row));
  }
  return `${lines.join("\r\n")}\r\n`;
}
