"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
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
import { uiCreateDistributionPoint } from "@/server/actions/ui-actions";

export function AddDistributionPointDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [publicName, setPublicName] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!publicName.trim()) {
      setError("Nama titik distribusi wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      const res = await uiCreateDistributionPoint({
        publicName: publicName.trim(),
        internalNotes: internalNotes.trim() || undefined,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setOpen(false);
      setPublicName("");
      setInternalNotes("");
      toast.success("Titik distribusi baru berhasil ditambahkan.");
      router.refresh();
    } catch {
      setError("Gagal menambahkan titik distribusi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        size="sm"
        className="h-10 gap-1.5 rounded-full px-4 text-xs font-medium"
      >
        <Plus aria-hidden className="size-4" />
        Tambah Titik
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Tambah Titik Distribusi</DialogTitle>
            <DialogDescription>
              Titik distribusi merepresentasikan lokasi penyimpanan atau pos inspeksi selama
              perjalanan batch.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            {error ? (
              <p role="alert" className="text-xs font-medium text-danger">
                {error}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="point-public-name" className="text-xs font-medium text-ink">
                Nama Titik Distribusi (wajib)
              </Label>
              <Input
                id="point-public-name"
                value={publicName}
                onChange={(e) => setPublicName(e.target.value)}
                placeholder="Contoh: Gudang Distribusi Cikarang"
                className="h-11"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="point-internal-notes" className="text-xs font-medium text-ink">
                Catatan Internal (opsional)
              </Label>
              <Input
                id="point-internal-notes"
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Contoh: Hub transit rantai dingin area Jawa Barat"
                className="h-11"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="h-10 text-xs"
              >
                Batal
              </Button>
              <Button type="submit" disabled={loading} className="h-10 text-xs">
                {loading ? "Menyimpan..." : "Simpan Titik"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export const AddSupplierDialog = AddDistributionPointDialog;
