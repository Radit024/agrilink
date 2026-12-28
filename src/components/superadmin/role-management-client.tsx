"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Minus, UserPlus } from "lucide-react";
import type { UserRoleItem, OrganizationOption } from "@/server/queries/user-roles";
import { inviteOrganizationUser, removeUserMembership } from "@/server/actions/superadmin-roles";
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
  DialogTrigger,
} from "@/components/ui/dialog";

const ROLE_LABELS: Record<string, string> = {
  PRODUCER_ADMIN: "Admin Produsen",
  FACTORY_STAFF: "Staf Pabrik",
  DISTRIBUTOR_ADMIN: "Admin Distributor",
  RETAILER_ADMIN: "Admin Retailer",
  CONTRACT_ADMIN: "Admin Kontrak",
};

const PERMISSION_MATRIX = [
  {
    capability: "Daftarkan Batch & Profil",
    producer: true,
    staff: true,
    distributor: false,
    retailer: false,
  },
  {
    capability: "Ajukan & Terima Serah Terima",
    producer: true,
    staff: true,
    distributor: true,
    retailer: true,
  },
  {
    capability: "Verifikasi QR di Titik",
    producer: true,
    staff: true,
    distributor: true,
    retailer: true,
  },
  {
    capability: "Kelola Titik & Kode Akses",
    producer: true,
    staff: false,
    distributor: true,
    retailer: true,
  },
  {
    capability: "Undang Anggota Organisasi",
    producer: true,
    staff: false,
    distributor: true,
    retailer: true,
  },
];

const selectStyle =
  "h-11 w-full rounded-[12px] border-[1.5px] border-input bg-card px-3 text-sm text-ink outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25";

export function RoleManagementClient({
  initialUsers,
  organizations,
  currentUserId,
}: {
  initialUsers: UserRoleItem[];
  organizations: OrganizationOption[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [orgId, setOrgId] = useState(organizations[0]?.id ?? "");
  const [remove, setRemove] = useState<{
    userId: string;
    membershipId: string;
    name: string;
  } | null>(null);
  const org = organizations.find((o) => o.id === orgId);
  const roles =
    org?.kind === "PRODUCER"
      ? ["FACTORY_STAFF", "PRODUCER_ADMIN"]
      : org?.kind === "DISTRIBUTOR"
        ? ["DISTRIBUTOR_ADMIN"]
        : ["RETAILER_ADMIN"];

  return (
    <div className="space-y-6">
      {/* Daftar Pengguna Organisasi */}
      <section className="rounded-[20px] border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Anggota &amp; Peran Organisasi</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {initialUsers.length} pengguna terdaftar dalam cakupan organisasi yang Anda kelola
            </p>
          </div>

          <Dialog
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (v) {
                setMessage("");
                setInviteLink("");
              }
            }}
          >
            <DialogTrigger render={<Button size="sm" className="h-10 gap-1.5 text-xs" />}>
              <UserPlus aria-hidden className="size-3.5" />
              Undang Pengguna
            </DialogTrigger>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Undang Pengguna Baru</DialogTitle>
                <DialogDescription>
                  Tautan aktivasi berlaku 48 jam. Bagikan langsung kepada pemilik email.
                </DialogDescription>
              </DialogHeader>

              {inviteLink ? (
                <div className="space-y-3">
                  <Label htmlFor="invite-link" className="text-xs font-medium text-ink">
                    Tautan Aktivasi (simpan sebelum menutup)
                  </Label>
                  <Input
                    id="invite-link"
                    readOnly
                    value={inviteLink}
                    className="font-mono text-xs"
                  />
                  <Button
                    className="h-10 w-full text-xs"
                    onClick={() => {
                      void navigator.clipboard.writeText(inviteLink).then(
                        () => setMessage("Tautan aktivasi disalin ke papan klip."),
                        () => setMessage("Salin tautan secara manual dari kolom di atas."),
                      );
                    }}
                  >
                    Salin Tautan Aktivasi
                  </Button>
                </div>
              ) : (
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    startTransition(async () => {
                      try {
                        const result = await inviteOrganizationUser({
                          email: form.get("email"),
                          orgId,
                          role: form.get("role"),
                        });
                        if (result.ok && result.data) {
                          setInviteLink(
                            `${window.location.origin}/aktivasi?token=${encodeURIComponent(result.data.token)}`,
                          );
                          setMessage("Undangan dibuat. Bagikan tautan kepada penerima.");
                        } else setMessage(result.error ?? "Undangan gagal dibuat.");
                      } catch {
                        setMessage("Layanan tidak tersedia. Coba kembali.");
                      }
                    });
                  }}
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-org" className="text-xs font-medium text-ink">
                      Organisasi
                    </Label>
                    <select
                      id="invite-org"
                      value={orgId}
                      onChange={(e) => setOrgId(e.target.value)}
                      className={selectStyle}
                    >
                      {organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-email" className="text-xs font-medium text-ink">
                      Email Penerima
                    </Label>
                    <Input id="invite-email" name="email" type="email" required className="h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-role" className="text-xs font-medium text-ink">
                      Peran
                    </Label>
                    <select key={orgId} id="invite-role" name="role" className={selectStyle}>
                      {roles.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button disabled={pending} type="submit" className="h-11 w-full text-xs">
                    {pending ? "Membuat Undangan..." : "Buat Tautan Undangan"}
                  </Button>
                </form>
              )}
              {message ? (
                <p role="status" className="text-xs font-medium text-brand">
                  {message}
                </p>
              ) : null}
            </DialogContent>
          </Dialog>
        </div>

        {!open && message ? (
          <p role="status" className="mb-4 text-xs font-medium text-compliant">
            {message}
          </p>
        ) : null}

        {!initialUsers.length ? (
          <div className="rounded-[14px] border border-border bg-surface-muted p-6 text-center text-xs text-ink-muted">
            Belum ada pengguna terdaftar. Mulai dengan mengundang anggota baru.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {initialUsers.map((user) => (
              <article
                key={user.id}
                className="flex flex-col gap-3 py-4 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">{user.displayName}</h3>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        user.status === "ACTIVE" ? "text-compliant" : "text-ink-muted"
                      }`}
                    >
                      <span aria-hidden className="size-1.5 rounded-full bg-current" />
                      {user.status === "ACTIVE" ? "Aktif" : "Menunggu"}
                    </span>
                  </div>
                  <p className="mt-0.5 break-all text-xs text-ink-muted">
                    {user.email ?? "Email belum tersedia"}
                  </p>
                </div>

                <div className="flex flex-col items-start gap-2 sm:items-end">
                  {user.memberships.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="text-ink-muted">
                        <span className="font-medium text-ink">
                          {ROLE_LABELS[m.role] ?? m.role}
                        </span>{" "}
                        · {m.orgName}
                      </span>
                      {user.id !== currentUserId && m.role !== "CONTRACT_ADMIN" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-full border-danger/40 px-3 text-xs text-danger hover:bg-danger-soft"
                          disabled={pending}
                          onClick={() => {
                            setMessage("");
                            setRemove({
                              userId: user.id,
                              membershipId: m.id,
                              name: user.displayName,
                            });
                          }}
                        >
                          Cabut
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Matriks Hak Akses (FigCraft Manajemen Peran) */}
      <section className="rounded-[20px] border border-border bg-card p-5">
        <div className="pb-4">
          <h2 className="text-base font-semibold text-ink">Matriks Hak Akses</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Ringkasan kewenangan operasional tiap peran sesuai batas organisasi
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-surface-muted text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                <th className="rounded-l-[10px] py-2.5 pl-4 pr-3">Kapabilitas</th>
                <th className="px-3 py-2.5 text-center">Admin Produsen</th>
                <th className="px-3 py-2.5 text-center">Staf Pabrik</th>
                <th className="px-3 py-2.5 text-center">Admin Distributor</th>
                <th className="rounded-r-[10px] py-2.5 pl-3 pr-4 text-center">Admin Retailer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="py-3 pl-4 pr-3 font-medium text-ink">{row.capability}</td>
                  <MatrixCell allowed={row.producer} />
                  <MatrixCell allowed={row.staff} />
                  <MatrixCell allowed={row.distributor} />
                  <MatrixCell allowed={row.retailer} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dialog Konfirmasi Cabut Keanggotaan */}
      <Dialog
        open={Boolean(remove)}
        onOpenChange={(v) => {
          if (!v) setRemove(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Cabut Keanggotaan</DialogTitle>
            <DialogDescription>
              Akses {remove?.name} pada organisasi ini akan dicabut. Akun dan keanggotaan lain tetap
              tersedia.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRemove(null)}
              disabled={pending}
              className="h-10 text-xs"
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              className="h-10 text-xs"
              onClick={() => {
                if (!remove) return;
                startTransition(async () => {
                  try {
                    const result = await removeUserMembership(remove);
                    setMessage(
                      result.ok
                        ? "Keanggotaan dicabut."
                        : (result.error ?? "Gagal mencabut keanggotaan."),
                    );
                    setRemove(null);
                    router.refresh();
                  } catch {
                    setMessage("Layanan tidak tersedia. Coba kembali.");
                    setRemove(null);
                  }
                });
              }}
            >
              {pending ? "Memproses..." : "Cabut Keanggotaan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MatrixCell({ allowed }: { allowed: boolean }) {
  return (
    <td className="px-3 py-3 text-center">
      {allowed ? (
        <Check aria-label="Diizinkan" className="mx-auto size-4 text-compliant" />
      ) : (
        <Minus aria-label="Tidak diizinkan" className="mx-auto size-4 text-ink-tertiary" />
      )}
    </td>
  );
}
