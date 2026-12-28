import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { APP_SESSION_COOKIE, readAppSession } from "@/server/auth/app-session";
import { getDbAdapter } from "@/server/db/adapter";
import {
  getBatchDataHealthSummary,
  getBatchDetail,
  getBatchTimeline,
  listBatchReadingSeries,
  listHandoffableBatches,
} from "@/server/queries/internal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buttonVariants } from "@/components/ui/button";
import {
  ChainSyncStatusBadge,
  ConditionStatusBadge,
  DataQualityStatusBadge,
  DistributionStatusBadge,
  SourceBadge,
} from "@/components/status/status-badges";
import { TraceId } from "@/components/status/trace-id";
import {
  HandoffTimeline,
  formatDateTime,
  formatPPMDisplay,
} from "@/components/shared/handoff-timeline";
import { StatePanel } from "@/components/shared/state-panel";
import { ComplianceCard, parameterLabel } from "@/components/shared/compliance-card";
import { BatchEventTimeline } from "@/components/shared/batch-event-timeline";
import {
  ProfileConditionCharts,
  ProfileConditionSummary,
} from "@/components/shared/profile-condition-chart";
import { ReadingPeriodSelector } from "@/components/shared/reading-period-selector";
import { normalizePeriodHours } from "@/lib/period";
import { SharePublicLinkButton } from "@/components/shared/share-public-link-button";
import { DataHealthCard } from "@/components/shared/data-health-card";
import { QrDownloadButton, PrintPackagingLabelButton } from "@/components/batch/qr-download-button";
import { SubmitEvidenceButton } from "@/components/chain/submit-evidence-button";
import { listChainEvidence } from "@/server/chain/submit";
import { InitiateHandoffDialog } from "@/components/handoff/handoff-dialogs";

export const metadata: Metadata = { title: "Detail Batch" };
export const dynamic = "force-dynamic";

type BatchParams = {
  params: Promise<{ batchId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const CHAIN_EVENT_LABELS: Record<string, string> = {
  BATCH_REGISTERED: "Pendaftaran Batch",
  HANDOFF_INITIATED: "Pengajuan Serah Terima",
  HANDOFF_CONFIRMED: "Penerimaan Serah Terima",
  HANDOFF_CANCELLED: "Pembatalan Serah Terima",
};

const TAB_VALUES = ["ringkasan", "kondisi", "kronologi", "serah-terima", "audit"] as const;

export default async function BatchDetailPage({ params, searchParams }: BatchParams) {
  const { batchId } = await params;
  const query = await searchParams;
  const periodeParam = query.periode;
  const periodHours = normalizePeriodHours(
    typeof periodeParam === "string" ? periodeParam : undefined,
  );
  const tabParam = query.tab;
  const initialTab =
    typeof tabParam === "string" && (TAB_VALUES as readonly string[]).includes(tabParam)
      ? tabParam
      : "ringkasan";
  const timelinePeriodParam = query["periode-kronologi"];
  const timelinePeriodHours =
    typeof timelinePeriodParam === "string" && timelinePeriodParam !== "all"
      ? Number(timelinePeriodParam)
      : null;

  const session = await readAppSession((await cookies()).get(APP_SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDbAdapter();

  const [batch, readingSeries, dataHealth, timeline, handoffable] = await Promise.all([
    getBatchDetail(db, session, batchId),
    listBatchReadingSeries(db, session, batchId, periodHours),
    getBatchDataHealthSummary(db, session, batchId),
    getBatchTimeline(db, session, batchId, timelinePeriodHours),
    listHandoffableBatches(db, session),
  ]);
  if (!batch) notFound();
  const chainEvidence = await listChainEvidence(db, session, batchId);

  const canInitiateHandoff = handoffable.some((item) => item.id === batchId);
  const primaryValuesSummary = batch.latestReading?.values
    .filter((v) => v.valuePPM !== null)
    .slice(0, 2)
    .map((v) => `${formatPPMDisplay(v.valuePPM)} ${v.unit}`)
    .join(" · ");

  const shortTx = batch.chainTxHash
    ? `${batch.chainTxHash.slice(0, 8)}...${batch.chainTxHash.slice(-4)}`
    : null;

  const explorerUrl = batch.chainTxHash
    ? `https://amoy.polygonscan.com/tx/${batch.chainTxHash}`
    : null;

  const auditEventCount = chainEvidence.length;

  return (
    <div className="space-y-6 pb-8">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/mainapp/batch"
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Daftar Batch
          </Link>
          <span className="font-mono text-lg font-semibold text-ink">{batch.batchCode}</span>
          {batch.paused ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-danger">
              <AlertTriangle aria-hidden className="size-3.5" />
              Pencatatan ditunda
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PrintPackagingLabelButton
            publicId={batch.publicId}
            batchCode={batch.batchCode}
            categoryName={batch.categoryName}
          />
          <QrDownloadButton publicId={batch.publicId} batchCode={batch.batchCode} />
          {canInitiateHandoff ? (
            <InitiateHandoffDialog batches={handoffable.filter((item) => item.id === batchId)} />
          ) : (
            <Link
              href={`/mainapp/verifikasi?batch=${encodeURIComponent(batch.publicId)}`}
              className={buttonVariants({ size: "sm", className: "h-10 px-4 text-xs" })}
            >
              Verifikasi Akses
            </Link>
          )}
        </div>
      </div>

      {/* 4-Column Status Strip (FigCraft Status Strip) */}
      <section
        aria-label="Ringkasan status batch"
        className="grid grid-cols-1 gap-4 rounded-[16px] border border-border bg-surface-muted p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">Distribusi</p>
          <div className="mt-1">
            <DistributionStatusBadge
              value={batch.distributionStatus as "DIDAFTARKAN" | "DALAM_DISTRIBUSI" | "SELESAI"}
            />
          </div>
          <p className="mt-1 text-xs text-ink-muted">Kustodi: {stageLabel(batch.custodyStage)}</p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-ink-muted">Kondisi</p>
          <div className="mt-1">
            <ConditionStatusBadge
              value={batch.conditionStatus as "NOT_EVALUATED" | "COMPLIANT" | "AT_RISK"}
            />
          </div>
          <p className="mt-1 truncate text-xs text-ink-muted tnum">
            {primaryValuesSummary ||
              (batch.dataQualityStatus === "DATA_UNAVAILABLE"
                ? "Data tertunda"
                : "Menunggu pembacaan")}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-ink-muted">Status Audit</p>
          <div className="mt-1">
            <ChainSyncStatusBadge status={batch.chainSyncStatus} />
          </div>
          <p className="mt-1 truncate font-mono text-xs text-ink-muted">
            {shortTx ? `tx ${shortTx} · Polygon Amoy` : "Polygon Amoy"}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-ink-muted">Profil Standar</p>
          <p className="mt-1 truncate text-sm font-semibold text-ink">{batch.categoryName}</p>
          <p className="mt-1 truncate text-xs text-ink-muted">
            {batch.handlingMode === "COLD_CHAIN" ? "Rantai Dingin" : "Non-Dingin"}
            {batch.profileSnapshot?.version ? ` · v${batch.profileSnapshot.version}` : ""}
            {batch.profileSnapshot?.staleAfterSeconds
              ? ` · Toleransi ${Math.round(batch.profileSnapshot.staleAfterSeconds / 60)} mnt`
              : ""}
          </p>
        </div>
      </section>

      {/* Main 2-Column Workspace (8 Cols Content + 4 Cols Right Rail) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Main Column */}
        <div className="space-y-6 xl:col-span-8">
          <Tabs defaultValue={initialTab}>
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="ringkasan">Ringkasan</TabsTrigger>
              <TabsTrigger value="kondisi">Kondisi</TabsTrigger>
              <TabsTrigger value="kronologi">Kronologi</TabsTrigger>
              <TabsTrigger value="serah-terima">Serah Terima</TabsTrigger>
              <TabsTrigger value="audit">Audit</TabsTrigger>
            </TabsList>

            {/* Tab: Ringkasan */}
            <TabsContent value="ringkasan" className="mt-5 space-y-6">
              {/* Grafik Kondisi Berbasis Profil (preview langsung di Ringkasan seperti FigCraft) */}
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-base">Riwayat Kondisi Tercatat</CardTitle>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Pembacaan parameter aktif dari snapshot profil (sumber simulator)
                    </p>
                  </div>
                  <ReadingPeriodSelector periodHours={periodHours} />
                </CardHeader>
                <CardContent className="space-y-4">
                  {readingSeries ? (
                    <>
                      <ProfileConditionCharts
                        series={{
                          batchId: readingSeries.batchId,
                          periodHours: readingSeries.periodHours,
                          staleAfterSeconds: readingSeries.staleAfterSeconds,
                          rules: readingSeries.rules,
                          readings: readingSeries.readings,
                        }}
                      />
                      {readingSeries.hasStaleGap ? (
                        <p className="flex items-start gap-2 text-xs leading-4 text-warning">
                          <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                          <span>
                            Terdapat jeda pembacaan melewati batas stale profil pada periode ini.
                            Data yang hilang tidak disambungkan.
                          </span>
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <StatePanel
                      state="empty"
                      title="Belum ada pembacaan tercatat"
                      description="Grafik akan tampil setelah data kondisi dari simulator masuk pada periode ini."
                    />
                  )}
                </CardContent>
              </Card>

              {/* Identitas & Profil + Evaluasi Terakhir */}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Identitas &amp; Profil Batch</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm">
                    <Row label="Kode Batch">
                      <span className="font-mono">{batch.batchCode}</span>
                    </Row>
                    <Row label="ID Publik">
                      <TraceId value={batch.publicId} label="ID publik" />
                    </Row>
                    <Row label="Kategori">{batch.categoryName}</Row>
                    <Row label="Mode Penanganan">
                      {batch.handlingMode === "COLD_CHAIN" ? "Rantai Dingin" : "Non-Dingin"}
                    </Row>
                    <Row label="Versi Profil">
                      {batch.profileSnapshot?.version ? `v${batch.profileSnapshot.version}` : "-"}
                    </Row>
                    <Row label="Didaftarkan">{formatDateTime(batch.createdAt)}</Row>
                  </CardContent>
                </Card>

                <ComplianceCard
                  rules={batch.profileSnapshot?.rules ?? []}
                  reading={batch.latestReading}
                  evaluation={batch.latestEvaluation}
                />
              </div>

              {/* Ringkasan Riwayat Aktivitas (FigCraft Riwayat Aktivitas) */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base">Riwayat Aktivitas Terbaru</CardTitle>
                  <Link
                    href={`/mainapp/batch/${batch.id}?tab=kronologi`}
                    className="text-xs font-medium text-brand hover:underline"
                  >
                    Lihat semua
                  </Link>
                </CardHeader>
                <CardContent>
                  {timeline && timeline.events.length > 0 ? (
                    <ul className="divide-y divide-border">
                      {timeline.events.slice(0, 5).map((ev) => (
                        <li
                          key={ev.id}
                          className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              aria-hidden
                              className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-ink">{ev.title}</p>
                              <p className="mt-0.5 text-xs text-ink-muted tnum">
                                {formatDateTime(ev.occurredAt)}
                                {ev.actor ? ` · ${ev.actor}` : ""}
                              </p>
                            </div>
                          </div>
                          {ev.chainEvidence ? (
                            <ChainSyncStatusBadge
                              status={ev.chainEvidence.syncStatus}
                              className="shrink-0"
                            />
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-4 text-center text-xs text-ink-muted">
                      Belum ada aktivitas tercatat pada periode ini.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab: Kondisi */}
            <TabsContent value="kondisi" className="mt-5 space-y-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <ComplianceCard
                  rules={batch.profileSnapshot?.rules ?? []}
                  reading={batch.latestReading}
                  evaluation={batch.latestEvaluation}
                />
                {batch.latestEvaluation ? (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Evaluasi Terakhir</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <Row label="Status Kondisi">
                        <ConditionStatusBadge
                          value={
                            batch.latestEvaluation.conditionStatus as
                              "NOT_EVALUATED" | "COMPLIANT" | "AT_RISK"
                          }
                        />
                      </Row>
                      <Row label="Kualitas Data">
                        <DataQualityStatusBadge
                          value={
                            batch.latestEvaluation.dataQualityStatus as
                              "AVAILABLE" | "DATA_UNAVAILABLE"
                          }
                        />
                      </Row>
                      <Row label="Waktu Evaluasi">
                        {formatDateTime(batch.latestEvaluation.evaluatedAt)}
                      </Row>
                      {batch.latestEvaluation.reasons.length > 0 ? (
                        <div>
                          <p className="text-xs font-medium text-ink-muted">Alasan Evaluasi</p>
                          <ul className="mt-1 list-inside list-disc text-xs leading-5 text-ink">
                            {batch.latestEvaluation.reasons.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {batch.latestEvaluation.alerts && batch.latestEvaluation.alerts.length > 0 ? (
                        <div className="border-t border-border pt-2.5">
                          <p className="text-xs font-medium text-warning">Peringatan Operasional</p>
                          <ul className="mt-1 list-inside list-disc text-xs leading-5 text-warning">
                            {batch.latestEvaluation.alerts.map((a, i) => (
                              <li key={i}>{a}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                ) : (
                  <StatePanel
                    state="empty"
                    title="Belum ada evaluasi tercatat"
                    description="Evaluasi muncul setelah data kondisi dari sumber simulator diproses."
                  />
                )}
              </div>

              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="text-sm">Grafik Kondisi Berbasis Profil</CardTitle>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Pembacaan parameter aktif profil batch dengan batas minimum dan maksimum dari
                      snapshot profil.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SourceBadge />
                    <ReadingPeriodSelector periodHours={periodHours} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {readingSeries ? (
                    <>
                      <ProfileConditionCharts
                        series={{
                          batchId: readingSeries.batchId,
                          periodHours: readingSeries.periodHours,
                          staleAfterSeconds: readingSeries.staleAfterSeconds,
                          rules: readingSeries.rules,
                          readings: readingSeries.readings,
                        }}
                      />
                      {readingSeries.readings.length > 0 ? (
                        <ProfileConditionSummary
                          series={{
                            batchId: readingSeries.batchId,
                            periodHours: readingSeries.periodHours,
                            staleAfterSeconds: readingSeries.staleAfterSeconds,
                            rules: readingSeries.rules,
                            readings: readingSeries.readings,
                          }}
                        />
                      ) : null}
                    </>
                  ) : (
                    <StatePanel
                      state="empty"
                      title="Data kondisi belum tersedia"
                      description="Grafik muncul setelah batch memiliki pembacaan pada periode yang dipilih."
                    />
                  )}
                </CardContent>
              </Card>

              {dataHealth ? <DataHealthCard health={dataHealth} /> : null}

              {/* Riwayat Evaluasi Kondisi */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Riwayat Evaluasi Kondisi</CardTitle>
                </CardHeader>
                <CardContent>
                  {batch.evaluationHistory && batch.evaluationHistory.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-ink">
                        <thead className="border-b border-border text-ink-muted">
                          <tr>
                            <th className="py-2.5 pr-4 font-medium">Waktu Evaluasi</th>
                            <th className="px-4 py-2.5 font-medium">Status Kondisi</th>
                            <th className="px-4 py-2.5 font-medium">Kualitas Data</th>
                            <th className="py-2.5 pl-4 font-medium">Alasan &amp; Peringatan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {batch.evaluationHistory.map((eh) => (
                            <tr key={eh.id} className="hover:bg-row-highlight">
                              <td className="whitespace-nowrap py-3 pr-4 font-mono tnum text-ink-muted">
                                {formatDateTime(eh.evaluatedAt)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <ConditionStatusBadge
                                  value={
                                    eh.conditionStatus as "NOT_EVALUATED" | "COMPLIANT" | "AT_RISK"
                                  }
                                />
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <DataQualityStatusBadge
                                  value={eh.dataQualityStatus as "AVAILABLE" | "DATA_UNAVAILABLE"}
                                />
                              </td>
                              <td className="py-3 pl-4 text-xs">
                                <div className="space-y-1">
                                  {eh.reasons.length > 0 ? (
                                    <p className="text-ink">{eh.reasons.join(", ")}</p>
                                  ) : (
                                    <span className="text-ink-muted">-</span>
                                  )}
                                  {eh.alerts.length > 0 ? (
                                    <p className="text-[11px] font-medium text-warning">
                                      {eh.alerts.join(", ")}
                                    </p>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="py-4 text-center text-xs text-ink-muted">
                      Belum ada riwayat evaluasi untuk batch ini.
                    </p>
                  )}
                </CardContent>
              </Card>

              {/* Riwayat Pembacaan Sensor */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">
                    Riwayat Pembacaan Telemetri (15 Terakhir)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {batch.recentReadings && batch.recentReadings.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-ink">
                        <thead className="border-b border-border text-ink-muted">
                          <tr>
                            <th className="py-2.5 pr-4 font-medium">Waktu Pembacaan</th>
                            <th className="px-4 py-2.5 font-medium">Kesehatan Alat</th>
                            <th className="px-4 py-2.5 font-medium">Skenario</th>
                            <th className="py-2.5 pl-4 font-medium">Parameter Terukur</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {batch.recentReadings.map((r) => (
                            <tr key={r.id} className="hover:bg-row-highlight">
                              <td className="whitespace-nowrap py-3 pr-4 font-mono tnum text-ink-muted">
                                {formatDateTime(r.readAt)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 font-medium ${
                                    r.deviceHealth === "ONLINE"
                                      ? "text-compliant"
                                      : r.deviceHealth === "OFFLINE"
                                        ? "text-danger"
                                        : "text-warning"
                                  }`}
                                >
                                  <span aria-hidden className="size-1.5 rounded-full bg-current" />
                                  {r.deviceHealth === "ONLINE"
                                    ? "Daring"
                                    : r.deviceHealth === "OFFLINE"
                                      ? "Luring"
                                      : "Tertunda"}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                                {r.scenario || "Normal"}
                              </td>
                              <td className="py-3 pl-4">
                                <div className="flex flex-wrap gap-x-3 gap-y-1">
                                  {r.values.map((v) => (
                                    <span key={v.code} className="inline-flex items-center gap-1">
                                      <span className="text-ink-muted">
                                        {parameterLabel(v.code)}:
                                      </span>
                                      <span className="font-mono font-medium text-ink tnum">
                                        {formatPPMDisplay(v.valuePPM)} {v.unit}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="py-4 text-center text-xs text-ink-muted">
                      Belum ada pembacaan sensor tercatat untuk batch ini.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab: Kronologi */}
            <TabsContent value="kronologi" className="mt-5">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Kronologi Kejadian Batch</CardTitle>
                  <p className="text-xs text-ink-muted">
                    Pendaftaran, siklus serah terima, perubahan kondisi, dan catatan blockchain
                    dalam satu urutan kronologis.
                  </p>
                </CardHeader>
                <CardContent>
                  {timeline ? (
                    <BatchEventTimeline
                      batchId={batch.id}
                      events={timeline.events}
                      period={typeof timelinePeriodParam === "string" ? timelinePeriodParam : "24"}
                    />
                  ) : (
                    <StatePanel
                      state="empty"
                      title="Belum ada kejadian tercatat"
                      description="Kejadian muncul setelah batch didaftarkan, serah terima diproses, atau evaluasi berjalan."
                    />
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab: Serah Terima */}
            <TabsContent value="serah-terima" className="mt-5">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Kronologi Kustodi</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <HandoffTimeline
                      custodyStage={batch.custodyStage}
                      events={batch.handoffs}
                      pendingToStage={batch.pendingIntent?.toStage ?? null}
                    />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Pengajuan Aktif</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm">
                    {batch.pendingIntent ? (
                      <div className="space-y-1.5">
                        <Row label="Status">
                          <span className="inline-flex items-center gap-1.5 text-warning">
                            <Clock aria-hidden className="size-3.5" />
                            Menunggu penerimaan
                          </span>
                        </Row>
                        <Row label="Menuju Tahap">
                          {batch.pendingIntent.toStage === 1 ? "Distributor" : "Retailer"}
                        </Row>
                        {batch.pendingIntent.senderName ? (
                          <Row label="Pengirim">
                            {batch.pendingIntent.senderName}
                            {batch.pendingIntent.senderOrgName
                              ? ` (${batch.pendingIntent.senderOrgName})`
                              : ""}
                          </Row>
                        ) : null}
                        {batch.pendingIntent.recipientName ? (
                          <Row label="Penerima">
                            {batch.pendingIntent.recipientName}
                            {batch.pendingIntent.recipientOrgName
                              ? ` (${batch.pendingIntent.recipientOrgName})`
                              : ""}
                          </Row>
                        ) : null}
                        <Row label="Batas Waktu">
                          {formatDateTime(batch.pendingIntent.expiresAt)}
                        </Row>
                        <div className="pt-2">
                          <Link
                            href="/mainapp/serah-terima"
                            className="text-xs font-medium text-brand hover:underline"
                          >
                            Kelola di halaman Serah Terima ›
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <p className="text-ink-muted">
                        Tidak ada pengajuan serah terima yang menunggu penerimaan. Kelola dari
                        halaman{" "}
                        <Link
                          href="/mainapp/serah-terima"
                          className="font-medium text-brand hover:underline"
                        >
                          Serah Terima
                        </Link>
                        .
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* Tab: Audit */}
            <TabsContent value="audit" className="mt-5">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-sm">Jejak Audit On-Chain</CardTitle>
                  <SourceBadge />
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-ink-muted">
                    Bukti setiap peristiwa pada jaringan Polygon Amoy. Catatan aplikasi tetap
                    tersimpan selama bukti menunggu konfirmasi.
                  </p>
                  {chainEvidence.length === 0 ? (
                    <p className="py-3 text-sm text-ink-muted">Belum ada bukti blockchain.</p>
                  ) : (
                    <ul className="divide-y divide-border text-sm">
                      {chainEvidence.map((item) => (
                        <li key={item.id} className="space-y-2 py-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="space-y-1">
                              <span className="font-medium text-ink">
                                {CHAIN_EVENT_LABELS[item.eventType] ?? item.eventType}
                              </span>
                              <p className="text-xs text-ink-muted tnum">
                                {formatDateTime(item.createdAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <ChainSyncStatusBadge value={item.syncStatus} />
                              {item.canSubmit ? (
                                <SubmitEvidenceButton
                                  transactionReferenceId={item.id}
                                  sent={item.syncStatus === "PENDING" && !!item.txHash}
                                />
                              ) : null}
                            </div>
                          </div>
                          {item.txHash ? (
                            <TraceId value={item.txHash} isTx={true} label="Hash transaksi" />
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Rail (FigCraft: QR Publik, Tahapan Rute, Bukti Audit) */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Card 1: QR Publik */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">QR Publik</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center">
              <div className="flex size-44 items-center justify-center rounded-[16px] border border-border bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/batch/${batch.publicId}/qr`}
                  alt={`Kode QR publik untuk batch ${batch.batchCode}`}
                  className="size-full object-contain"
                />
              </div>
              <p className="mt-3 font-mono text-xs font-medium text-brand">/p/{batch.publicId}</p>
              <div className="mt-4 grid w-full grid-cols-2 gap-2">
                <SharePublicLinkButton publicId={batch.publicId} batchCode={batch.batchCode} />
                <Link
                  href={`/p/${batch.publicId}`}
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                    className: "h-10 rounded-full text-xs font-medium",
                  })}
                >
                  Pratinjau Publik
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Tahapan Rute */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tahapan Rute</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-0">
                {[0, 1, 2].map((stageIdx) => {
                  const confirmed = batch.handoffs.find((h) => h.toStage === stageIdx);
                  const isDone =
                    stageIdx === 0 || Boolean(confirmed) || batch.custodyStage > stageIdx;
                  const isCurrent = batch.custodyStage === stageIdx;
                  const isPendingTarget = batch.pendingIntent?.toStage === stageIdx;
                  const dotClass = isDone
                    ? "bg-compliant"
                    : isCurrent
                      ? "bg-brand"
                      : isPendingTarget
                        ? "bg-warning"
                        : "bg-ink-tertiary";
                  const statusText = isDone
                    ? "Selesai"
                    : isPendingTarget
                      ? "Menunggu"
                      : isCurrent
                        ? "Aktif"
                        : "Belum Tercatat";
                  const statusTone = isDone
                    ? "text-compliant"
                    : isPendingTarget
                      ? "text-warning"
                      : isCurrent
                        ? "text-brand"
                        : "text-ink-muted";

                  return (
                    <li
                      key={stageIdx}
                      className="relative flex items-start justify-between gap-3 pb-5 last:pb-0"
                    >
                      {stageIdx < 2 ? (
                        <span
                          aria-hidden
                          className="absolute left-[5px] top-4 h-[calc(100%-0.75rem)] w-px bg-border"
                        />
                      ) : null}
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          aria-hidden
                          className={`relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full ${dotClass}`}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink">{stageLabel(stageIdx)}</p>
                          <p className="mt-0.5 text-xs text-ink-muted tnum">
                            {stageIdx === 0
                              ? formatDateTime(batch.createdAt)
                              : confirmed
                                ? `${formatDateTime(confirmed.confirmedAt)}${confirmed.pointName ? ` · ${confirmed.pointName}` : ""}`
                                : isPendingTarget
                                  ? "Pengajuan serah terima aktif"
                                  : "Belum ada serah terima"}
                          </p>
                        </div>
                      </div>
                      <span className={`shrink-0 text-xs font-medium ${statusTone}`}>
                        {statusText}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {/* Card 3: Bukti Audit */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-base">Bukti Audit</CardTitle>
              <ChainSyncStatusBadge status={batch.chainSyncStatus} />
            </CardHeader>
            <CardContent className="space-y-4">
              {batch.chainTxHash ? (
                <div className="rounded-[12px] border border-border bg-surface-muted px-3 py-2.5">
                  <TraceId
                    value={batch.chainTxHash}
                    isTx={true}
                    label="Hash transaksi audit"
                    className="w-full justify-between"
                  />
                </div>
              ) : (
                <p className="rounded-[12px] border border-border bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">
                  Hash transaksi belum tersedia. Catatan sedang menunggu konfirmasi jaringan.
                </p>
              )}

              <div className="grid grid-cols-3 gap-2 border-y border-border py-3 text-xs">
                <div>
                  <p className="text-ink-muted">Jaringan</p>
                  <p className="mt-0.5 font-semibold text-ink">Polygon Amoy</p>
                </div>
                <div>
                  <p className="text-ink-muted">Kustodi</p>
                  <p className="mt-0.5 font-semibold text-ink">{stageLabel(batch.custodyStage)}</p>
                </div>
                <div>
                  <p className="text-ink-muted">Event</p>
                  <p className="mt-0.5 font-semibold text-ink tnum">{auditEventCount} Tercatat</p>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-ink-muted">
                <span className="inline-flex items-center gap-1 text-compliant">
                  <CheckCircle2 aria-hidden className="size-3.5" />
                  Daftar
                </span>
                <span
                  className={
                    batch.handoffs.length > 0 ? "inline-flex items-center gap-1 text-compliant" : ""
                  }
                >
                  Serah Terima ({batch.handoffs.length})
                </span>
                <span className="inline-flex items-center gap-1 text-brand">
                  <ShieldCheck aria-hidden className="size-3.5" />
                  {batch.chainSyncStatus === "CONFIRMED" ? "Tercatat" : "Proses"}
                </span>
              </div>

              {explorerUrl ? (
                <a
                  href={explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({
                    variant: "outline",
                    className: "w-full h-10 rounded-full text-xs font-medium",
                  })}
                >
                  Buka Explorer
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Tautan explorer aktif setelah transaksi terkonfirmasi on-chain"
                  className={buttonVariants({
                    variant: "outline",
                    className: "w-full h-10 rounded-full text-xs font-medium opacity-50",
                  })}
                >
                  Menunggu Konfirmasi Explorer
                </button>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 last:border-0">
      <span className="text-xs text-ink-muted">{label}</span>
      <span className="text-xs font-medium text-ink">{children}</span>
    </div>
  );
}

function stageLabel(stage: number): string {
  return stage === 0 ? "Pabrik" : stage === 1 ? "Distributor" : "Retailer";
}
