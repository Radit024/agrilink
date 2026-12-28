"use client";

import { useEffect, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Keyboard,
  Loader2,
  QrCode,
  ShieldX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { accessHint } from "@/components/status/status-badges";
import { publicIdFromInput } from "@/lib/qr-input";
import { cn } from "@/lib/utils";

interface AssignedPoint {
  id: string;
  publicName: string;
  orgName: string;
}

type VerificationResult = {
  result: "SAH" | "TIDAK_SAH" | "ANOMALI";
  reason: string;
};

export function AccessVerificationForm({
  points,
  initialPublicId,
}: {
  points: AssignedPoint[];
  initialPublicId?: string;
}) {
  const router = useRouter();
  const [publicId, setPublicId] = useState(initialPublicId ?? "");
  const [code, setCode] = useState("");
  const [pointId, setPointId] = useState(points[0]?.id ?? "");
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const normalizedId = publicIdFromInput(publicId);

  const selectedPoint = points.find((p) => p.id === pointId);

  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    let starting = true;
    let scanner: Html5Qrcode | undefined;
    async function dispose() {
      try {
        if (scanner?.isScanning) await scanner.stop();
        scanner?.clear();
      } catch {
        /* Kamera sudah berhenti. */
      }
    }
    async function start() {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        scanner = new Html5Qrcode("qr-reader-region", { verbose: false });
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decoded) => {
            const id = publicIdFromInput(decoded);
            if (id && !cancelled) {
              setPublicId(id);
              setScanning(false);
            }
          },
          () => {},
        );
        starting = false;
        if (cancelled) await dispose();
      } catch {
        starting = false;
        await dispose();
        if (!cancelled) {
          setScanError("Kamera tidak dapat dibuka. Tempel tautan QR atau ketik ID batch di bawah.");
          setScanning(false);
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      if (!starting) void dispose();
    };
  }, [scanning]);

  async function submit() {
    if (submitting.current || !normalizedId || code.length < 6 || !pointId) return;
    submitting.current = true;
    setPending(true);
    setScanning(false);
    setError(null);
    setSessionExpired(false);
    try {
      const res = await fetch("/api/access/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publicId: normalizedId, code, locationId: pointId }),
      });
      if (res.status === 401) {
        setSessionExpired(true);
        setError("Sesi berakhir. Masuk kembali untuk melanjutkan.");
        return;
      }
      if (!res.ok) {
        setError(
          res.status === 429
            ? "Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi."
            : "Verifikasi belum dapat diproses. Coba lagi.",
        );
        return;
      }
      const data = (await res.json()) as VerificationResult;
      if (
        !["SAH", "TIDAK_SAH", "ANOMALI"].includes(data.result) ||
        typeof data.reason !== "string"
      ) {
        throw new Error("Invalid verification response");
      }
      setResult(data);
      setPublicId(normalizedId);
      setCode("");
      router.refresh();
    } catch {
      setError("Verifikasi belum dapat diproses. Coba lagi.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  /* FigCraft Result Card (Akses Sah / Anomali / Tidak Sah) */
  if (result) {
    const isSah = result.result === "SAH";
    const isAnomali = result.result === "ANOMALI";
    const ResultIcon = isSah ? CheckCircle2 : isAnomali ? AlertTriangle : ShieldX;
    const iconBg = isSah
      ? "bg-compliant-soft text-compliant"
      : isAnomali
        ? "bg-warning-soft text-warning"
        : "bg-danger-soft text-danger";
    const title = isSah ? "Akses Sah" : isAnomali ? "Akses Anomali" : "Akses Tidak Sah";

    return (
      <section className="space-y-5 rounded-[20px] border border-border bg-card p-6 text-center">
        <div role="status" aria-label="Hasil verifikasi" className="flex flex-col items-center">
          <span className={cn("flex size-16 items-center justify-center rounded-full", iconBg)}>
            <ResultIcon aria-hidden className="size-8" />
          </span>
          <h2 className="mt-4 text-xl font-semibold text-ink">{title}</h2>
          <p className="mt-1.5 max-w-sm text-sm text-ink-muted">{result.reason}</p>
        </div>

        <dl className="divide-y divide-border rounded-[14px] border border-border bg-surface-muted px-4 py-1 text-left text-xs">
          <div className="flex items-center justify-between gap-2 py-2.5">
            <dt className="text-ink-muted">ID Publik Batch</dt>
            <dd className="font-mono font-semibold text-ink">{publicId}</dd>
          </div>
          {selectedPoint ? (
            <div className="flex items-center justify-between gap-2 py-2.5">
              <dt className="text-ink-muted">Titik Distribusi</dt>
              <dd className="font-medium text-ink">{selectedPoint.publicName}</dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2 py-2.5">
            <dt className="text-ink-muted">Pencatatan</dt>
            <dd className="text-right font-medium text-ink">{accessHint(result.result)}</dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <Button
            className="h-11 flex-1"
            onClick={() => {
              setResult(null);
              setError(null);
            }}
          >
            Masukkan Kode Lagi
          </Button>
          <Button
            className="h-11 flex-1"
            variant="outline"
            onClick={() => {
              setPublicId("");
              setCode("");
              setResult(null);
              setError(null);
              setScanError(null);
            }}
          >
            <Keyboard aria-hidden className="size-4" />
            Verifikasi Batch Lain
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-5 rounded-[20px] border border-border bg-card p-5 sm:p-6"
      aria-busy={pending}
    >
      <div>
        <h2 className="text-base font-semibold text-ink">Pindai &amp; Verifikasi</h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Pindai QR pada kemasan atau masukkan ID batch secara manual beserta kode otorisasi.
        </p>
      </div>

      {/* Dark Scanner Viewfinder Well (FigCraft Kamera QR) */}
      <div className="overflow-hidden rounded-[14px] border border-border bg-[#161618] p-4 text-center text-[#E0E0E0]">
        {scanning ? (
          <div className="space-y-3">
            <p className="text-xs text-[#A0A0A0]">Arahkan kamera ke kode QR pada label batch.</p>
            <div
              id="qr-reader-region"
              className="mx-auto max-w-[260px] overflow-hidden rounded-[10px]"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setScanning(false)}
              className="h-10 border-[#333336] bg-[#272727] text-[#E0E0E0] hover:bg-[#383838]"
            >
              <X aria-hidden className="size-4" />
              Tutup Kamera
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center py-4">
            <span className="flex size-12 items-center justify-center rounded-[12px] border border-[#333336] bg-[#1E1E1E] text-[#4DA3FF]">
              <QrCode aria-hidden className="size-6" />
            </span>
            <p className="mt-3 text-xs text-[#A0A0A0]">
              Gunakan kamera perangkat untuk membaca QR publik batch
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => {
                setScanError(null);
                setScanning(true);
              }}
              className="mt-3 h-10 border-[#333336] bg-[#272727] text-[#E0E0E0] hover:bg-[#383838]"
            >
              <Camera aria-hidden className="size-4" />
              Buka Kamera QR
            </Button>
          </div>
        )}
      </div>

      {scanError ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {scanError}
        </p>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="verify-public-id" className="text-xs font-medium text-ink">
          ID Batch atau Tautan QR (wajib)
        </Label>
        <Input
          id="verify-public-id"
          value={publicId}
          required
          disabled={pending}
          onChange={(event) => setPublicId(event.target.value)}
          onBlur={() => {
            if (normalizedId) setPublicId(normalizedId);
          }}
          placeholder="Tempel tautan QR atau ketik ID batch"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="h-12 font-mono text-sm"
          aria-describedby="verify-id-hint"
          aria-invalid={!!publicId && !normalizedId}
        />
        <p id="verify-id-hint" className="text-xs text-ink-muted">
          Tautan halaman publik atau ID 16 karakter; tanda strip diisi otomatis.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="verify-code" className="text-xs font-medium text-ink">
          Kode Otorisasi (wajib)
        </Label>
        <Input
          id="verify-code"
          type="password"
          value={code}
          required
          minLength={6}
          maxLength={128}
          disabled={pending}
          onChange={(event) => setCode(event.target.value)}
          placeholder="Masukkan kode dari administrator titik"
          autoComplete="off"
          className="h-12"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="verify-point" className="text-xs font-medium text-ink">
          Titik Distribusi (wajib)
        </Label>
        {points.length === 1 ? (
          <p
            id="verify-point"
            className="rounded-[12px] border border-border bg-surface-muted px-3.5 py-3 text-sm font-medium text-ink"
          >
            {points[0].publicName} ({points[0].orgName})
          </p>
        ) : points.length <= 3 ? (
          <div
            id="verify-point"
            role="radiogroup"
            aria-label="Pilih titik distribusi"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {points.map((point) => {
              const active = pointId === point.id;
              return (
                <button
                  key={point.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={pending}
                  onClick={() => setPointId(point.id)}
                  className={cn(
                    "min-h-11 rounded-[12px] border px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                    active
                      ? "border-brand bg-brand-soft text-brand font-semibold"
                      : "border-border bg-card text-ink hover:bg-surface-muted",
                  )}
                >
                  <span className="block truncate">{point.publicName}</span>
                  <span className="block truncate text-[11px] opacity-75">{point.orgName}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <Select
            value={pointId}
            onValueChange={(value) => setPointId(value ?? "")}
            disabled={pending}
          >
            <SelectTrigger
              id="verify-point"
              className="h-12 w-full rounded-[12px] border-[1.5px] border-input bg-card text-sm"
            >
              <SelectValue placeholder="Pilih titik distribusi">
                {selectedPoint?.publicName}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {points.map((point) => (
                <SelectItem key={point.id} value={point.id}>
                  {point.publicName} ({point.orgName})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}{" "}
          {sessionExpired ? (
            <Link href="/masuk" className="underline">
              Masuk kembali
            </Link>
          ) : null}
        </p>
      ) : null}

      <div className="space-y-2.5 pt-1">
        <Button
          type="submit"
          className="h-12 w-full text-sm font-medium"
          disabled={pending || !normalizedId || code.length < 6 || !pointId}
        >
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
          {pending ? "Memverifikasi..." : "Verifikasi Akses"}
        </Button>
        <p className="text-center text-[11px] text-ink-muted">
          Pencatatan akses digital, bukan kunci fisik kemasan.
        </p>
      </div>
    </form>
  );
}
