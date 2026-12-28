"use client";

import { toLocalDateTimeInput } from "@/lib/local-datetime";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, CheckCircle2, KeyRound, Plus, Settings, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { uiAddSchedule, uiDeleteSchedule, uiCreateAccessCode } from "@/server/actions/ui-actions";
import type { DistributionPointItem } from "@/server/queries/internal";

const weekdayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function weekdayLabel(weekday: number): string {
  return weekdayNames[weekday] ?? String(weekday);
}

interface BatchOption {
  id: string;
  batchCode: string;
}

interface ManagePointDialogProps {
  point: DistributionPointItem;
  batches: BatchOption[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const nativeSelectClass =
  "h-11 w-full rounded-[12px] border-[1.5px] border-input bg-card px-3 text-sm text-ink outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25";

export function ManagePointDialog({
  point,
  batches,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: ManagePointDialogProps) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? (controlledOnOpenChange ?? (() => {})) : setInternalOpen;
  const [activeTab, setActiveTab] = useState("jadwal");

  const [weekday, setWeekday] = useState("1");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("17:00");
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const [selectedBatchId, setSelectedBatchId] = useState(batches[0]?.id || "");
  const [rawCode, setRawCode] = useState("");
  const [validFrom, setValidFrom] = useState(() => toLocalDateTimeInput(new Date()));
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 24);
    return toLocalDateTimeInput(d);
  });
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSuccess, setCodeSuccess] = useState<string | null>(null);

  async function handleAddSchedule(e: React.FormEvent) {
    e.preventDefault();
    setScheduleError(null);
    setScheduleLoading(true);
    try {
      const res = await uiAddSchedule({
        pointId: point.id,
        weekday: parseInt(weekday, 10),
        startTime,
        endTime,
      });
      if (!res.ok) {
        setScheduleError(res.error);
        return;
      }
      router.refresh();
    } catch {
      setScheduleError("Gagal menambahkan jadwal operasional.");
    } finally {
      setScheduleLoading(false);
    }
  }

  async function handleDeleteSchedule(scheduleId: string) {
    setScheduleError(null);
    setScheduleLoading(true);
    try {
      const res = await uiDeleteSchedule(scheduleId);
      if (!res.ok) {
        setScheduleError(res.error);
        return;
      }
      router.refresh();
    } catch {
      setScheduleError("Gagal menghapus jadwal.");
    } finally {
      setScheduleLoading(false);
    }
  }

  async function handleCreateCode(e: React.FormEvent) {
    e.preventDefault();
    setCodeError(null);
    setCodeSuccess(null);
    if (!selectedBatchId) {
      setCodeError("Pilih batch terlebih dahulu.");
      return;
    }
    if (!rawCode || rawCode.length < 6) {
      setCodeError("Kode otorisasi minimal 6 karakter.");
      return;
    }

    setCodeLoading(true);
    try {
      const res = await uiCreateAccessCode({
        batchId: selectedBatchId,
        pointId: point.id,
        rawCode,
        validFrom: new Date(validFrom).toISOString(),
        validUntil: new Date(validUntil).toISOString(),
      });
      if (!res.ok) {
        setCodeError(res.error);
        return;
      }
      setCodeSuccess(`Kode otorisasi untuk ${point.publicName} berhasil dibuat dan diamankan.`);
      setRawCode("");
      router.refresh();
    } catch {
      setCodeError("Gagal membuat kode otorisasi.");
    } finally {
      setCodeLoading(false);
    }
  }

  return (
    <>
      {!isControlled ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          className="h-9 gap-1.5 rounded-full px-3.5 text-xs"
        >
          <Settings aria-hidden className="size-3.5" />
          Kelola
        </Button>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Kelola {point.publicName}</DialogTitle>
            <DialogDescription>
              {point.orgName} · {point.assignedUserNames.length} petugas ditugaskan
            </DialogDescription>
          </DialogHeader>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-2">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="jadwal" className="gap-1.5 text-xs">
                <Calendar aria-hidden className="size-3.5" />
                Jadwal Operasional
              </TabsTrigger>
              <TabsTrigger value="kode" className="gap-1.5 text-xs">
                <KeyRound aria-hidden className="size-3.5" />
                Kode Otorisasi
              </TabsTrigger>
            </TabsList>

            <TabsContent value="jadwal" className="space-y-4 pt-3">
              <p className="text-xs leading-5 text-ink-muted">
                Jadwal membatasi waktu verifikasi akses dalam zona waktu WIB. Verifikasi di luar
                jadwal akan dicatat sebagai anomali.
              </p>

              {scheduleError ? (
                <p role="alert" className="text-xs font-medium text-danger">
                  {scheduleError}
                </p>
              ) : null}

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-ink">Jadwal Aktif</h4>
                {point.schedules.length > 0 ? (
                  <div className="divide-y divide-border rounded-[12px] border border-border bg-card">
                    {point.schedules.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <span className="w-16 font-medium text-ink">{weekdayLabel(s.weekday)}</span>
                        <span className="font-mono text-ink-muted tnum">
                          {s.start} - {s.end} WIB
                        </span>
                        <button
                          type="button"
                          disabled={scheduleLoading}
                          onClick={() => handleDeleteSchedule(s.id)}
                          className="flex size-10 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger cursor-pointer"
                          aria-label="Hapus jadwal"
                          title="Hapus jadwal"
                        >
                          <Trash2 aria-hidden className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">
                    Belum ada jadwal operasional terdaftar untuk titik ini.
                  </p>
                )}
              </div>

              <form
                onSubmit={handleAddSchedule}
                className="space-y-3 rounded-[14px] border border-border bg-surface-muted p-4"
              >
                <h4 className="text-xs font-semibold text-ink">Tambah Slot Jadwal</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="point-weekday" className="text-xs text-ink-muted">
                      Hari
                    </Label>
                    <select
                      id="point-weekday"
                      value={weekday}
                      onChange={(e) => setWeekday(e.target.value)}
                      className={nativeSelectClass}
                    >
                      <option value="1">Senin</option>
                      <option value="2">Selasa</option>
                      <option value="3">Rabu</option>
                      <option value="4">Kamis</option>
                      <option value="5">Jumat</option>
                      <option value="6">Sabtu</option>
                      <option value="0">Minggu</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="point-startTime" className="text-xs text-ink-muted">
                      Jam Mulai
                    </Label>
                    <Input
                      id="point-startTime"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="h-11 bg-card"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="point-endTime" className="text-xs text-ink-muted">
                      Jam Selesai
                    </Label>
                    <Input
                      id="point-endTime"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="h-11 bg-card"
                      required
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={scheduleLoading}
                    className="h-10 text-xs"
                  >
                    <Plus aria-hidden className="size-3.5" />
                    Tambah Jadwal
                  </Button>
                </div>
              </form>
            </TabsContent>

            <TabsContent value="kode" className="space-y-4 pt-3">
              <p className="text-xs leading-5 text-ink-muted">
                Kode otorisasi diamankan dengan hashing di server dan tidak pernah ditulis ke
                blockchain. Bagikan kode langsung kepada petugas berwenang.
              </p>

              {codeError ? (
                <p role="alert" className="text-xs font-medium text-danger">
                  {codeError}
                </p>
              ) : null}

              {codeSuccess ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-compliant">
                  <CheckCircle2 aria-hidden className="size-4 shrink-0" />
                  <span>{codeSuccess}</span>
                </p>
              ) : null}

              <form onSubmit={handleCreateCode} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="point-selectedBatchId" className="text-xs font-medium text-ink">
                    Batch Tujuan (wajib)
                  </Label>
                  {batches.length > 0 ? (
                    <select
                      id="point-selectedBatchId"
                      value={selectedBatchId}
                      onChange={(e) => setSelectedBatchId(e.target.value)}
                      className={`${nativeSelectClass} font-mono`}
                      required
                    >
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.batchCode}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-xs text-ink-muted">
                      Belum ada batch aktif yang terdaftar di organisasi ini.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="point-rawCode" className="text-xs font-medium text-ink">
                    Kode Otorisasi (wajib)
                  </Label>
                  <Input
                    id="point-rawCode"
                    value={rawCode}
                    onChange={(e) => setRawCode(e.target.value)}
                    placeholder="Contoh: PIN-94821 atau PASSOK-2026"
                    className="h-11 font-mono"
                    required
                    minLength={6}
                  />
                  <p className="text-[11px] text-ink-muted">
                    Minimal 6 karakter. Berikan kode ini kepada petugas di titik distribusi ini.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="point-validFrom" className="text-xs font-medium text-ink">
                      Berlaku Dari
                    </Label>
                    <Input
                      id="point-validFrom"
                      type="datetime-local"
                      value={validFrom}
                      onChange={(e) => setValidFrom(e.target.value)}
                      className="h-11"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="point-validUntil" className="text-xs font-medium text-ink">
                      Berlaku Hingga
                    </Label>
                    <Input
                      id="point-validUntil"
                      type="datetime-local"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="h-11"
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    type="submit"
                    disabled={codeLoading || batches.length === 0}
                    className="h-10 gap-1.5 text-xs"
                  >
                    <KeyRound aria-hidden className="size-3.5" />
                    {codeLoading ? "Memproses..." : "Buat Kode Otorisasi"}
                  </Button>
                </div>
              </form>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </>
  );
}
