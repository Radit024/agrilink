"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, RefreshCw, Check, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useChainEvidence } from "@/components/chain/use-chain-evidence";
import { uiRegisterBatch } from "@/server/actions/ui-actions";
import { cn } from "@/lib/utils";

export interface CategoryOption {
  categoryId: string;
  categoryName: string;
  handlingMode: "COLD_CHAIN" | "NON_COLD_CHAIN";
  profiles: Array<{ profileId: string; version: number }>;
}

/**
 * Overlay: Daftarkan Batch Baru (FigCraft Spec)
 * - Auto-generate kode batch dengan opsi buat ulang
 * - Auto-select profil standar terbaru untuk kategori terpilih
 * - 48px inputs dengan border kontras >= 3:1 dan zero pill pastel
 */
export function RegisterBatchDialog({
  categories,
  custodianWallet,
  triggerVariant = "default",
  triggerLabel = "Daftarkan Batch",
  triggerClassName,
  showIcon = true,
}: {
  categories: CategoryOption[];
  custodianWallet: string | null;
  triggerVariant?: "default" | "outline";
  triggerLabel?: string;
  triggerClassName?: string;
  showIcon?: boolean;
}) {
  const router = useRouter();
  const sendEvidence = useChainEvidence();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string>("");
  const [profileId, setProfileId] = useState<string>("");
  const [batchCode, setBatchCode] = useState("");

  const selectedCategory = useMemo(
    () => categories.find((c) => c.categoryId === categoryId),
    [categories, categoryId],
  );

  function generateAutoBatchCode() {
    const randomSuffix = crypto.randomUUID().slice(0, 6).toUpperCase();
    const year = new Date().getFullYear();
    setBatchCode(`BCH-${year}-${randomSuffix}`);
  }

  function handleCategoryChange(catId: string) {
    setCategoryId(catId);
    const cat = categories.find((c) => c.categoryId === catId);
    if (cat && cat.profiles.length > 0) {
      setProfileId(
        cat.profiles.reduce((latest, p) => (p.version > latest.version ? p : latest)).profileId,
      );
    } else {
      setProfileId("");
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || !categoryId || !profileId || batchCode.trim().length < 3) return;
    setError(null);
    startTransition(async () => {
      const result = await uiRegisterBatch({
        categoryId,
        profileId,
        batchCode: batchCode.trim().toUpperCase(),
        custodianWallet: custodianWallet ?? "",
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setCategoryId("");
      setProfileId("");
      setBatchCode("");
      router.push(`/mainapp/batch/${result.data.batchId}`);
      void sendEvidence(result.data.transactionReferenceId);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        onClick={() => {
          if (!batchCode) generateAutoBatchCode();
          if (categories.length >= 1 && !categoryId) {
            handleCategoryChange(categories[0].categoryId);
          }
          setError(null);
          setOpen(true);
        }}
        className={cn("h-10 sm:h-10", triggerClassName)}
      >
        {showIcon && <Plus aria-hidden="true" className="size-4" />}
        <span>{triggerLabel}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Daftarkan Batch Baru</DialogTitle>
            <DialogDescription>
              Semua kolom wajib diisi untuk menerbitkan identitas dan QR pelacakan batch.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submit} className="space-y-5">
            {/* Profil Standar / Kategori */}
            <div className="space-y-2">
              <Label htmlFor="batch-category" className="text-[13px] font-medium text-ink">
                Profil Standar Penyimpanan
              </Label>
              <Select
                value={categoryId}
                onValueChange={(v) => handleCategoryChange(v ?? "")}
                disabled={categories.length === 0 || pending}
              >
                <SelectTrigger
                  id="batch-category"
                  className="h-12 w-full rounded-[12px] border-[1.5px] border-input bg-card px-3.5 text-sm text-ink"
                >
                  <SelectValue
                    placeholder={
                      categories.length === 0
                        ? "Belum ada kategori produk"
                        : "Pilih kategori dan profil standar"
                    }
                  >
                    {selectedCategory
                      ? `${selectedCategory.categoryName} · ${selectedCategory.handlingMode === "COLD_CHAIN" ? "Rantai Dingin" : "Non-Rantai Dingin"}`
                      : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {categories.length === 0 ? (
                    <div className="px-3 py-3 text-center text-xs text-ink-muted">
                      Belum ada kategori produk untuk organisasi ini
                    </div>
                  ) : (
                    categories.map((c) => (
                      <SelectItem key={c.categoryId} value={c.categoryId} className="text-sm">
                        {c.categoryName} ·{" "}
                        {c.handlingMode === "COLD_CHAIN" ? "Rantai Dingin" : "Non-Rantai Dingin"}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {categories.length === 0 && (
                <p className="text-xs text-warning">
                  Buat kategori dan profil pemantauan terlebih dahulu di menu Pengaturan.
                </p>
              )}
            </div>

            {/* Kode Identitas Batch */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="batch-code" className="text-[13px] font-medium text-ink">
                  Kode Identitas Batch
                </Label>
                <button
                  type="button"
                  onClick={generateAutoBatchCode}
                  disabled={pending}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  <RefreshCw aria-hidden="true" className="size-3" />
                  Buat kode otomatis
                </button>
              </div>
              <Input
                id="batch-code"
                value={batchCode}
                disabled={pending}
                onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                placeholder="Contoh: BCH-2026-015"
                className="h-12 font-mono text-sm"
                required
              />
              <p className="text-xs text-ink-muted">
                Tidak dapat diubah setelah disimpan. Gunakan format unik per batch produksi.
              </p>
            </div>

            {/* Ringkasan Profil Terpilih (tenang tanpa kotak pastel mencolok) */}
            {selectedCategory && selectedCategory.profiles.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-compliant">
                    <Check aria-hidden="true" className="size-3.5" />
                    Profil aktif disnapshot ke batch
                  </span>
                  <span className="text-ink-muted">
                    {selectedCategory.handlingMode === "COLD_CHAIN"
                      ? "Rantai dingin"
                      : "Non-rantai dingin"}
                  </span>
                </div>

                {selectedCategory.profiles.length > 1 && (
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor="batch-profile-version" className="text-xs text-ink-muted">
                      Versi profil pemantauan
                    </Label>
                    <Select
                      value={profileId}
                      onValueChange={(v) => setProfileId(v ?? "")}
                      disabled={pending}
                    >
                      <SelectTrigger
                        id="batch-profile-version"
                        className="h-11 w-full rounded-[12px] border-[1.5px] border-input bg-card px-3 text-xs text-ink"
                      >
                        <SelectValue placeholder="Pilih versi">
                          {selectedCategory.profiles.find((p) => p.profileId === profileId)
                            ? `Versi ${selectedCategory.profiles.find((p) => p.profileId === profileId)!.version}`
                            : undefined}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        {selectedCategory.profiles.map((p) => (
                          <SelectItem key={p.profileId} value={p.profileId} className="text-xs">
                            Versi {p.version}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {selectedCategory?.profiles.length === 0 && (
              <p role="status" className="text-xs text-warning">
                Kategori ini belum memiliki profil pemantauan. Tambahkan profil di menu Pengaturan
                sebelum mendaftarkan batch.
              </p>
            )}

            {error && (
              <p role="alert" className="flex items-start gap-2 text-xs text-danger">
                <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </p>
            )}

            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="lg"
                disabled={pending || !categoryId || !profileId || batchCode.trim().length < 3}
              >
                {pending ? "Menyimpan..." : "Buat Batch & QR"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
