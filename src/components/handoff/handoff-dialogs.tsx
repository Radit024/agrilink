"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, CheckCircle2, Loader2, ShieldCheck, X } from "lucide-react";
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
import { uiInitiateHandoff, uiConfirmHandoff, uiCancelHandoff } from "@/server/actions/ui-actions";

export interface HandoffableBatch {
  id: string;
  batchCode: string;
  custodyStage: number;
}

export interface RecipientContactItem {
  userId: string;
  name: string;
  email: string;
  role: string;
  walletAddress: string;
}

export interface RecipientOrgItem {
  id: string;
  name: string;
  defaultWallet: string;
  contacts: RecipientContactItem[];
}

/** Dialog Ajukan Serah Terima (pengirim menginisiasi kiriman ke mitra). */
export function InitiateHandoffDialog({ batches }: { batches: HandoffableBatch[] }) {
  const router = useRouter();
  const sendEvidence = useChainEvidence();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [batchId, setBatchId] = useState("");
  const [recipientWallet, setRecipientWallet] = useState("");
  const [recipientOrgId, setRecipientOrgId] = useState("");
  const [selectedContactId, setSelectedContactId] = useState("");

  const [orgOptions, setOrgOptions] = useState<RecipientOrgItem[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);
  const recipientRequest = useRef<AbortController | null>(null);
  useEffect(() => () => recipientRequest.current?.abort(), []);
  const selectedOrg = useMemo(
    () => orgOptions.find((o) => o.id === recipientOrgId),
    [orgOptions, recipientOrgId],
  );

  async function pickBatch(id: string) {
    recipientRequest.current?.abort();
    const controller = new AbortController();
    recipientRequest.current = controller;
    setBatchId(id);
    setRecipientOrgId("");
    setSelectedContactId("");
    setRecipientWallet("");
    setOrgOptions([]);
    setOrgError(null);
    if (!id) {
      setLoadingOrgs(false);
      return;
    }
    setLoadingOrgs(true);
    try {
      const res = await fetch(`/api/handoff/recipient-orgs?fromStage=${selectedStage(id)}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error("Recipient load failed");
      const data = (await res.json()) as { orgs: RecipientOrgItem[] };
      if (controller.signal.aborted) return;
      setOrgOptions(data.orgs || []);
    } catch {
      if (!controller.signal.aborted) setOrgError("Daftar penerima belum dapat dimuat. Coba lagi.");
    } finally {
      if (!controller.signal.aborted) setLoadingOrgs(false);
    }
  }

  function selectedStage(id: string): number {
    return batches.find((b) => b.id === id)?.custodyStage ?? 0;
  }

  function handleSelectOrg(orgId: string) {
    setRecipientOrgId(orgId);
    const org = orgOptions.find((o) => o.id === orgId);
    if (org && org.contacts && org.contacts.length > 0) {
      const firstContact = org.contacts[0];
      setSelectedContactId(firstContact.userId);
      setRecipientWallet(firstContact.walletAddress);
    } else if (org && org.defaultWallet) {
      setSelectedContactId("");
      setRecipientWallet(org.defaultWallet);
    } else {
      setSelectedContactId("");
      setRecipientWallet("");
    }
  }

  function handleSelectContact(userId: string) {
    setSelectedContactId(userId);
    const contact = selectedOrg?.contacts.find((c) => c.userId === userId);
    if (contact) {
      setRecipientWallet(contact.walletAddress);
    }
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await uiInitiateHandoff({
        batchId,
        recipientWallet: recipientWallet.trim(),
        recipientOrgId,
        expiresInHours: 48,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      toast.success("Serah terima diajukan. Menunggu konfirmasi penerima.");
      setBatchId("");
      setRecipientWallet("");
      setRecipientOrgId("");
      setSelectedContactId("");
      router.refresh();
      void sendEvidence(result.data.transactionReferenceId);
    });
  }

  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          setError(null);
          if (batches.length === 1) void pickBatch(batches[0].id);
        }}
        disabled={batches.length === 0}
        title={batches.length === 0 ? "Tidak ada batch yang dapat diajukan" : undefined}
        size="sm"
        className="h-10 rounded-full px-4 text-xs font-medium gap-1.5"
      >
        <ArrowRightLeft aria-hidden className="size-3.5" />
        Ajukan Serah Terima
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Ajukan Serah Terima</DialogTitle>
            <DialogDescription>
              Pilih batch dan mitra penerima. Kustodi baru berpindah setelah penerima mengonfirmasi.
              Pengajuan berlaku 48 jam.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="handoff-batch" className="text-xs font-medium text-ink">
                Batch (wajib)
              </Label>
              {batches.length === 1 ? (
                <p className="rounded-[12px] border border-border bg-surface-muted px-3.5 py-2.5 font-mono text-sm font-medium text-ink">
                  {batches[0].batchCode}
                </p>
              ) : (
                <Select
                  value={batchId}
                  onValueChange={(v) => void pickBatch(v ?? "")}
                  disabled={pending}
                >
                  <SelectTrigger
                    id="handoff-batch"
                    aria-required
                    className="h-11 rounded-[12px] border-[1.5px] border-input bg-card text-sm"
                  >
                    <SelectValue placeholder="Pilih batch yang siap dikirim">
                      {batches.find((batch) => batch.id === batchId)?.batchCode}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {batches.map((b) => (
                      <SelectItem key={b.id} value={b.id} className="text-xs">
                        {b.batchCode} ({b.custodyStage === 0 ? "Pabrik" : "Distributor"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="handoff-org" className="text-xs font-medium text-ink">
                Organisasi Penerima (wajib)
              </Label>
              <Select
                value={recipientOrgId}
                onValueChange={(v) => handleSelectOrg(v ?? "")}
                disabled={!batchId || loadingOrgs || pending}
              >
                <SelectTrigger
                  id="handoff-org"
                  aria-required
                  className="h-11 rounded-[12px] border-[1.5px] border-input bg-card text-sm"
                >
                  <SelectValue
                    placeholder={
                      batchId ? "Pilih organisasi penerima" : "Pilih batch terlebih dahulu"
                    }
                  >
                    {selectedOrg?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {orgOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id} className="text-xs">
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {loadingOrgs ? (
                <p role="status" className="text-xs text-ink-muted">
                  Memuat organisasi penerima...
                </p>
              ) : null}
              {orgError ? (
                <div role="alert" className="space-y-1.5 text-xs text-danger">
                  <p>{orgError}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void pickBatch(batchId)}
                    className="h-9"
                  >
                    Muat Ulang Penerima
                  </Button>
                </div>
              ) : null}
              {batchId && !loadingOrgs && !orgError && orgOptions.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Belum ada organisasi penerima. Hubungi administrator untuk menyiapkan mitra.
                </p>
              ) : null}
            </div>

            {selectedOrg && selectedOrg.contacts.length > 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="handoff-contact" className="text-xs font-medium text-ink">
                  Petugas Penerima Ditunjuk
                </Label>
                <Select
                  value={selectedContactId}
                  onValueChange={(v) => handleSelectContact(v ?? "")}
                  disabled={pending}
                >
                  <SelectTrigger
                    id="handoff-contact"
                    className="h-11 rounded-[12px] border-[1.5px] border-input bg-card text-sm"
                  >
                    <SelectValue placeholder="Pilih kontak perwakilan">
                      {
                        selectedOrg.contacts.find((contact) => contact.userId === selectedContactId)
                          ?.name
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {selectedOrg.contacts.map((c) => (
                      <SelectItem key={c.userId} value={c.userId} className="text-xs">
                        {c.name} ({c.role || "Staf"} · {c.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {selectedOrg ? (
              <div className="space-y-1.5 border-t border-border pt-3 text-xs text-ink-muted">
                <p className="flex items-center gap-1.5 font-medium text-compliant">
                  <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
                  <span>Tujuan pengiriman: {selectedOrg.name}</span>
                </p>
                {selectedOrg.contacts.length === 1 ? (
                  <p>
                    Petugas dituju:{" "}
                    <span className="font-medium text-ink">{selectedOrg.contacts[0].name}</span> (
                    {selectedOrg.contacts[0].email})
                  </p>
                ) : null}
                <details className="cursor-pointer pt-1">
                  <summary className="text-[11px] hover:text-ink">
                    Lihat alamat dompet penerima
                  </summary>
                  <p className="mt-1.5 rounded-[10px] border border-border bg-surface-muted p-2 font-mono text-[11px] text-ink break-all">
                    {recipientWallet || "Otomatis ditetapkan saat konfirmasi"}
                  </p>
                </details>
              </div>
            ) : null}

            {selectedOrg && selectedOrg.contacts.length === 0 && !selectedOrg.defaultWallet ? (
              <div className="space-y-1.5">
                <Label htmlFor="handoff-wallet" className="text-xs font-medium text-ink">
                  Alamat Dompet Penerima
                </Label>
                <Input
                  id="handoff-wallet"
                  value={recipientWallet}
                  disabled={pending}
                  onChange={(e) => setRecipientWallet(e.target.value)}
                  placeholder="0x..."
                  className="h-11 font-mono text-xs"
                  aria-required
                />
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="flex items-start gap-2 text-xs font-medium text-danger">
                <X aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                <span>{error}</span>
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
              className="h-10 text-xs"
            >
              Batal
            </Button>
            <Button
              onClick={submit}
              disabled={
                pending || loadingOrgs || !batchId || !recipientOrgId || !recipientWallet.trim()
              }
              className="h-10 text-xs"
            >
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
              Ajukan Pengiriman
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Tombol konfirmasi penerima. */
export function ConfirmHandoffButton({
  batchId,
  batchCode,
}: {
  batchId: string;
  batchCode: string;
}) {
  const router = useRouter();
  const sendEvidence = useChainEvidence();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await uiConfirmHandoff(batchId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      toast.success(`Penerimaan batch ${batchCode} dikonfirmasi.`);
      router.refresh();
      void sendEvidence(result.data.transactionReferenceId);
    });
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-9 rounded-full border-brand/40 px-3.5 text-xs font-medium text-brand hover:bg-brand-soft"
      >
        <ShieldCheck aria-hidden className="size-3.5" />
        Konfirmasi Terima
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Konfirmasi Penerimaan Batch</DialogTitle>
            <DialogDescription>
              Konfirmasikan penerimaan batch{" "}
              <span className="font-mono font-semibold text-ink">{batchCode}</span> di organisasi
              Anda.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 rounded-[12px] border border-border bg-surface-muted p-3.5 text-xs text-ink-muted">
            <p className="font-medium text-ink">Dampak konfirmasi:</p>
            <ul className="list-disc space-y-1 pl-4 leading-5">
              <li>Kustodi batch tercatat berpindah ke organisasi Anda.</li>
              <li>
                Pencatatan audit diajukan ke jaringan blockchain. Tindakan ini tidak menyatakan
                kondisi fisik produk.
              </li>
            </ul>
          </div>
          {error ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
              className="h-10 text-xs"
            >
              Batal
            </Button>
            <Button onClick={confirm} disabled={pending} className="h-10 text-xs">
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
              Konfirmasi Terima
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Tombol batalkan kiriman pending (pengirim). */
export function CancelHandoffButton({ batchId }: { batchId: string }) {
  const router = useRouter();
  const sendEvidence = useChainEvidence();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function cancel() {
    startTransition(async () => {
      const result = await uiCancelHandoff(batchId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      toast.success("Pengajuan serah terima dibatalkan.");
      router.refresh();
      void sendEvidence(result.data.transactionReferenceId);
    });
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <Button
        variant="outline"
        size="sm"
        onClick={cancel}
        disabled={pending}
        className="h-9 rounded-full border-danger/40 px-3.5 text-xs font-medium text-danger hover:bg-danger-soft"
      >
        {pending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
        Batalkan
      </Button>
      {error ? (
        <p role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
