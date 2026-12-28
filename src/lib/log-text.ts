/**
 * Penerjemah kode sistem ke kalimat awam. Kode asli tetap tersimpan di basis
 * data untuk audit dan logika; fungsi di sini hanya dipakai saat menampilkan.
 */

const PARAMETER_TEXT: Record<string, string> = {
  TEMPERATURE: "Suhu",
  HUMIDITY: "Kelembapan",
  SHOCK_LEVEL: "Guncangan",
  DOOR_OPEN_DURATION: "Lama pintu terbuka",
};

const LOG_TEXT: Record<string, string> = {
  // verifikasi akses
  ALL_MATCH: "Kode, jadwal, dan lokasi sesuai",
  BATCH_NOT_FOUND: "Batch tidak ditemukan",
  CODE_HASH_MISMATCH: "Kode akses salah atau tidak berlaku",
  BATCH_PAUSED: "Pencatatan batch sedang ditunda",
  SCHEDULE_MISMATCH: "Kode benar, tetapi di luar jadwal akses",
  LOCATION_MISMATCH: "Kode benar, tetapi lokasinya tidak sesuai",
  SCHEDULE_AND_LOCATION_MISMATCH: "Kode benar, tetapi jadwal dan lokasinya tidak sesuai",

  // alasan evaluasi kondisi
  WITHIN_RANGE: "Semua nilai berada dalam batas aman",
  AT_BOUNDARY: "Nilai tepat di batas yang masih diizinkan",
  WITHIN_TOLERANCE: "Sempat melewati batas, lalu kembali normal sebelum waktu toleransi habis",
  STILL_IN_TOLERANCE: "Nilai melewati batas, tetapi masih dalam waktu toleransi",
  OUT_OF_RANGE: "Kondisi melewati batas yang diizinkan",
  AT_RISK: "Kondisi perlu perhatian",

  // ketersediaan data
  DATA_UNAVAILABLE: "Data kondisi tidak tersedia",
  READING_MISSING: "Belum ada data pembacaan",
  READING_STALE: "Data terakhir sudah terlalu lama",
  DEVICE_OFFLINE: "Perangkat tidak terhubung",
  DEVICE_STALE: "Data dari perangkat terlambat masuk",

  // peringatan operasional
  DOOR_OPEN: "Pintu penyimpanan terbuka",
  DOOR_OPEN_WARNING: "Pintu penyimpanan terbuka terlalu lama",
  COOLING_FAULT: "Pendingin mengalami gangguan",
  TEMP_SPIKE: "Suhu naik mendadak",
};

const EVENT_TEXT: Record<string, string> = {
  BATCH_REGISTERED: "Pendaftaran Batch",
  HANDOFF_INITIATED: "Pengajuan Serah Terima",
  HANDOFF_CONFIRMED: "Penerimaan Serah Terima",
  HANDOFF_CANCELLED: "Pembatalan Serah Terima",
  CONDITION_EVALUATED: "Evaluasi Kondisi",
  VALID_ACCESS: "Verifikasi Akses Sah",
  // nama lama yang masih ada pada data demo
  BATCH_REGISTER: "Pendaftaran Batch",
  HANDOFF_CONFIRM: "Penerimaan Serah Terima",
  ACCESS_SAH: "Verifikasi Akses Sah",
  ANCHOR_DIGEST: "Ringkasan Audit Harian",
};

const STATUS_TEXT: Record<string, string> = {
  DIDAFTARKAN: "Didaftarkan",
  DALAM_DISTRIBUSI: "Dalam distribusi",
  SELESAI: "Diterima retailer",
  NOT_EVALUATED: "Belum dievaluasi",
  COMPLIANT: "Sesuai standar",
  AT_RISK: "Perlu perhatian",
  AVAILABLE: "Data tersedia",
  DATA_UNAVAILABLE: "Data tidak tersedia",
  PENDING: "Menunggu konfirmasi",
  CONFIRMED: "Tercatat",
  FAILED: "Gagal",
  COLD_CHAIN: "Rantai dingin",
  NON_COLD_CHAIN: "Non-rantai dingin",
};

/** Kode yang belum punya terjemahan tetap dibaca sebagai kata, bukan SNAKE_CASE. */
function readable(raw: string): string {
  if (!/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/.test(raw)) return raw;
  const words = raw.toLowerCase().replaceAll("_", " ");
  return words[0].toUpperCase() + words.slice(1);
}

function parameterText(code: string): string {
  return PARAMETER_TEXT[code] ?? readable(code);
}

/** Alasan akses, alasan evaluasi, atau peringatan operasional. */
export function logText(raw: string): string {
  const value = raw.trim();
  if (Object.hasOwn(LOG_TEXT, value)) return LOG_TEXT[value];

  const missing = value.match(/^REQUIRED_PARAM_MISSING:\s*(\w+)$/);
  if (missing) return `Data ${parameterText(missing[1]).toLowerCase()} belum tercatat`;

  const outside = value.match(
    /^(?:WARNING|CONTEXT|EXCURSION)_(TEMPERATURE|HUMIDITY|SHOCK_LEVEL|DOOR_OPEN_DURATION)$/,
  );
  if (outside) return `${parameterText(outside[1])} di luar batas`;

  // Catatan lama: "AT_RISK: penjelasan" sudah memuat kalimatnya sendiri.
  const prefixed = value.match(/^[A-Z][A-Z_]+:\s+(.+)$/s);
  if (prefixed) return prefixed[1];

  return readable(value);
}

export function logTextList(raw: readonly string[]): string {
  return raw.map(logText).join("; ");
}

export function eventText(raw: string): string {
  return EVENT_TEXT[raw] ?? readable(raw);
}

export function statusText(raw: string): string {
  return STATUS_TEXT[raw] ?? readable(raw);
}
