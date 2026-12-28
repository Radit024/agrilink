"use client";

import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type RoleOption = "PRODUCER_ADMIN" | "DISTRIBUTOR_ADMIN" | "RETAILER_ADMIN" | "FACTORY_STAFF";

interface RoleMeta {
  role: RoleOption;
  label: string;
  name: string;
  org: string;
  desc: string;
}

const ROLES: RoleMeta[] = [
  {
    role: "PRODUCER_ADMIN",
    label: "Admin Produsen",
    name: "Budi Pratama",
    org: "PT Agrichain Prima Agro",
    desc: "Pendaftaran batch, profil pemantauan, laporan audit, dan pengelolaan anggota.",
  },
  {
    role: "DISTRIBUTOR_ADMIN",
    label: "Admin Distributor",
    name: "Siti Rahma",
    org: "PT Sentral Logistik Rantai Dingin",
    desc: "Konfirmasi penerimaan batch, pengelolaan titik distribusi, dan serah terima ke retailer.",
  },
  {
    role: "RETAILER_ADMIN",
    label: "Admin Retailer",
    name: "Hendra Wijaya",
    org: "Segar Mart Retail Indonesia",
    desc: "Konfirmasi penerimaan akhir di gerai dan verifikasi QR pada titik penerimaan.",
  },
  {
    role: "FACTORY_STAFF",
    label: "Staf Pabrik",
    name: "Ahmad Fauzi",
    org: "PT Agrichain Prima Agro",
    desc: "Pendaftaran batch harian, cetak label QR, dan verifikasi akses di pabrik.",
  },
];

interface DemoLoginCardProps {
  className?: string;
}

export function DemoLoginCard({ className }: DemoLoginCardProps = {}) {
  const [selectedRole, setSelectedRole] = useState<RoleOption>("PRODUCER_ADMIN");
  const [showOptions, setShowOptions] = useState(false);
  const [loading, setLoading] = useState(false);

  const activeMeta = ROLES.find((r) => r.role === selectedRole) || ROLES[0];

  const handleDemoLogin = async (roleToUse: RoleOption = selectedRole) => {
    if (loading) return;
    setLoading(true);

    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: roleToUse }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal masuk akun demo");
      }

      toast.success("Berhasil masuk akun demo", {
        description: `${data.user?.name ?? activeMeta.name} (${data.user?.org ?? activeMeta.org})`,
      });

      window.location.href = data.redirect || "/mainapp/dashboard";
    } catch (err) {
      console.error(err);
      toast.error("Gagal masuk ke akun demo", {
        description: "Pastikan server berjalan normal.",
      });
      setLoading(false);
    }
  };

  return (
    <div
      className={cn(
        "rounded-[16px] border border-border bg-surface-muted p-4 space-y-3",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink">Akun Demo Uji Coba</p>
        <span className="text-[11px] text-ink-muted">Data Simulasi</span>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-ink">{activeMeta.name}</p>
          <span className="text-xs font-medium text-brand">{activeMeta.label}</span>
        </div>
        <p className="mt-0.5 text-xs text-ink-muted">{activeMeta.org}</p>
        <p className="mt-1 text-xs leading-4 text-ink-muted">{activeMeta.desc}</p>
      </div>

      <Button
        type="button"
        variant="outline"
        disabled={loading}
        onClick={() => void handleDemoLogin(selectedRole)}
        className="h-11 w-full bg-card text-xs font-medium"
      >
        {loading ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            <span>Menyiapkan sesi demo...</span>
          </>
        ) : (
          <>
            <span>Masuk sebagai {activeMeta.label}</span>
            <ArrowRight aria-hidden className="size-3.5" />
          </>
        )}
      </Button>

      <div className="border-t border-border pt-2">
        <button
          type="button"
          onClick={() => setShowOptions((v) => !v)}
          aria-expanded={showOptions}
          className="flex min-h-9 w-full items-center justify-between text-xs font-medium text-ink-muted transition-colors hover:text-ink cursor-pointer"
        >
          <span>Ganti peran demo ({ROLES.length} pilihan)</span>
          <ChevronDown
            aria-hidden
            className={cn(
              "size-3.5 transition-transform duration-150",
              showOptions && "rotate-180",
            )}
          />
        </button>

        {showOptions ? (
          <div className="mt-2 space-y-1.5">
            {ROLES.map((r) => {
              const isCurrent = r.role === selectedRole;
              return (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => {
                    setSelectedRole(r.role);
                    setShowOptions(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-[12px] border px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                    isCurrent
                      ? "border-brand bg-card font-medium text-ink"
                      : "border-transparent bg-card/60 text-ink-muted hover:border-border hover:text-ink",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">
                      {r.name} · <span className="text-ink-muted">{r.label}</span>
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">{r.org}</p>
                  </div>
                  {isCurrent ? (
                    <Check aria-hidden className="ml-2 size-3.5 shrink-0 text-brand" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
