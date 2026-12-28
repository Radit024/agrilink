/** Parse input saja; server tetap memvalidasi ID, kode, sesi, dan penugasan titik. */
export function publicIdFromInput(input: string): string | null {
  let value = input.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const match = /^\/p\/([^/]+)\/?$/.exec(url.pathname);
      if (!match) return null;
      value = match[1];
    } catch {
      return null;
    }
  }
  const bare = value.toUpperCase().replace(/[\s-]/g, "");
  // Sama dengan format ID yang diterima endpoint; termasuk ID demo lama.
  if (!/^[A-Z0-9]{16}$/.test(bare)) return null;
  return bare.match(/.{4}/g)!.join("-");
}
