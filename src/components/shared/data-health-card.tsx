import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { SourceBadge } from "@/components/status/status-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DataHealthSummary } from "@/server/queries/internal";
import { formatDateTime } from "@/components/shared/handoff-timeline";
import { cn } from "@/lib/utils";

/**
 * Ringkasan kesehatan sumber data (REKOMENDASI-FITUR §4.5):
 * usia pembacaan terakhir, batas stale profil, kesehatan perangkat
 * simulator, kelengkapan parameter wajib, dan waktu evaluasi terakhir.
 * Penilaian otoritatif tetap pada evaluasi server — kartu ini hanya
 * penyajian. Tidak ada janji sensor fisik terhubung.
 */

export function DataHealthCard({
  health,
  className,
}: {
  health: DataHealthSummary;
  className?: string;
}) {
  const stale = health.lastReadingStale;
  const missing = health.missingRequiredParameters.length > 0;

  return (
    <Card className={cn("rounded-[20px] border border-border bg-card p-5 gap-0", className)}>
      <CardHeader className="p-0 pb-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold text-ink">Kesehatan Sumber Data</CardTitle>
          <SourceBadge />
        </div>
        <p className="mt-1 text-xs leading-4 text-ink-muted font-normal">
          Ringkasan kesegaran data simulator, bukan indikator kondisi fisik produk.
        </p>
      </CardHeader>

      <CardContent className="p-0">
        <dl className="mt-4 divide-y divide-border">
          <HealthRow
            label="Pembacaan terakhir"
            value={
              health.lastReadingAt ? (
                <>
                  {formatDateTime(health.lastReadingAt)}{" "}
                  <span className="font-normal text-ink-muted">
                    ({health.lastReadingAgeSeconds ?? 0} detik lalu)
                  </span>
                </>
              ) : (
                "Belum ada pembacaan"
              )
            }
          />
          <HealthRow
            label="Batas stale profil"
            value={
              health.staleAfterSeconds !== null
                ? `${Math.round(health.staleAfterSeconds / 60)} menit`
                : "–"
            }
          />
          <HealthRow
            label="Kesehatan perangkat"
            value={
              health.deviceHealth === null ? (
                "–"
              ) : health.deviceHealth === "ONLINE" ? (
                <span className="text-compliant">Daring</span>
              ) : health.deviceHealth === "STALE" ? (
                <span className="text-warning">Tertunda (STALE)</span>
              ) : (
                <span className="text-danger">Di luar jaringan (OFFLINE)</span>
              )
            }
          />
          <HealthRow
            label="Parameter wajib tercatat"
            value={
              health.requiredParameters.length === 0
                ? "Tidak ada parameter wajib pada profil"
                : missing
                  ? `Kurang ${health.missingRequiredParameters.length} dari ${health.requiredParameters.length}`
                  : `Lengkap (${health.requiredParameters.length})`
            }
          />
          <HealthRow
            label="Evaluasi terakhir"
            value={
              health.lastEvaluationAt ? formatDateTime(health.lastEvaluationAt) : "Belum dievaluasi"
            }
          />
        </dl>

        <p
          className={cn(
            "mt-3 flex items-start gap-2 border-t border-border pt-3 text-xs leading-4 font-medium",
            health.dataQualityStatus === "DATA_UNAVAILABLE" ? "text-warning" : "text-compliant",
          )}
        >
          {health.dataQualityStatus === "DATA_UNAVAILABLE" ? (
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          ) : (
            <CheckCircle2 aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          )}
          <span>{health.dataQualityExplanation}</span>
        </p>

        <p className="mt-2 text-[11px] leading-4 text-ink-muted">
          {stale || missing
            ? "Data kedaluwarsa atau parameter wajib yang hilang ditampilkan konsisten dengan hasil evaluasi server."
            : "Umur data bersifat tampilan saat halaman dibuka; status tetap dinilai ulang oleh server pada setiap pembacaan baru."}
        </p>
      </CardContent>
    </Card>
  );
}

function HealthRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-2 py-2.5">
      <dt className="flex items-center gap-1.5 text-sm font-medium text-ink">{label}</dt>
      <dd className="text-right text-sm font-medium text-ink">{value}</dd>
    </div>
  );
}
