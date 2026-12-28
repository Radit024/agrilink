"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, ShieldCheck } from "lucide-react";
import type { CategoryProfileView } from "@/server/queries/internal";
import type { UserRoleItem, OrganizationOption } from "@/server/queries/user-roles";
import { uiCreateOrganizationProfile, uiAssignPointUser } from "@/server/actions/ui-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";

const PARAMETERS = [
  { code: "TEMPERATURE", label: "Suhu (°C)" },
  { code: "HUMIDITY", label: "Kelembapan (%RH)" },
  { code: "SHOCK_LEVEL", label: "Guncangan (g)" },
  { code: "DOOR_OPEN_DURATION", label: "Durasi pintu terbuka (detik)" },
];

const selectStyle =
  "h-11 w-full rounded-[12px] border-[1.5px] border-input bg-card px-3 text-sm text-ink outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25";

export function OrganizationSetup({
  organizations,
  categories,
  producerOrgIds,
  users,
  points,
  assignments,
}: {
  organizations: OrganizationOption[];
  categories: CategoryProfileView[];
  producerOrgIds: string[];
  users: UserRoleItem[];
  points: Array<{ id: string; org_id: string; public_name: string }>;
  assignments: Array<{ user_id: string; point_id: string }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [activeCodes, setActiveCodes] = useState(["TEMPERATURE"]);
  const [pointId, setPointId] = useState(points[0]?.id ?? "");
  const [userId, setUserId] = useState("");
  const selected = categories.find((c) => c.categoryId === categoryId);
  const latest = selected?.profiles.reduce(
    (a, b) => (a.version > b.version ? a : b),
    selected.profiles[0],
  );
  const point = points.find((p) => p.id === pointId);
  const assigned = assignments.some((a) => a.point_id === pointId && a.user_id === userId);
  const eligible = users.filter(
    (u) =>
      u.status === "ACTIVE" &&
      u.memberships.some((m) => m.orgId === point?.org_id && m.role !== "CONTRACT_ADMIN"),
  );
  const producerOrgs = organizations.filter((o) => producerOrgIds.includes(o.id));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Card 1: Kategori dan Profil Pemantauan */}
      <section className="space-y-4 rounded-[20px] border border-border bg-card p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">Profil Standar Pemantauan</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Versi profil disnapshot pada setiap batch saat didaftarkan
            </p>
          </div>
          {producerOrgs.length > 0 ? (
            <Dialog
              open={open}
              onOpenChange={(v) => {
                setOpen(v);
                setError("");
              }}
            >
              <DialogTrigger render={<Button size="sm" className="h-10 gap-1.5 text-xs" />}>
                <Plus aria-hidden className="size-3.5" />
                Buat Profil Baru
              </DialogTrigger>
              <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
                <DialogTitle>Profil Pemantauan Baru</DialogTitle>
                <DialogDescription>
                  Versi lama dan snapshot batch tetap tersimpan. Isi batas dalam satuan asli,
                  maksimal 6 desimal dengan titik.
                </DialogDescription>
                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    setError("");
                    startTransition(async () => {
                      try {
                        const rules = PARAMETERS.filter((p) => form.has(`${p.code}-enabled`)).map(
                          (p) => ({
                            code: p.code,
                            required: form.has(`${p.code}-required`),
                            min: String(form.get(`${p.code}-min`) ?? ""),
                            max: String(form.get(`${p.code}-max`) ?? ""),
                            toleranceSeconds: Number(form.get(`${p.code}-tolerance`)),
                            severity: form.get(`${p.code}-severity`),
                          }),
                        );
                        const result = await uiCreateOrganizationProfile({
                          orgId: selected?.orgId ?? form.get("orgId"),
                          categoryId: categoryId || undefined,
                          name: selected?.categoryName ?? form.get("name"),
                          handlingMode: selected?.handlingMode ?? form.get("mode"),
                          staleAfterSeconds: Number(form.get("stale")),
                          rules,
                        });
                        if (!result.ok) {
                          setError(result.error);
                          return;
                        }
                        setOpen(false);
                        setNotice(
                          "Profil baru disimpan dan dapat dipilih saat mendaftarkan batch.",
                        );
                        router.refresh();
                      } catch {
                        setError("Layanan tidak tersedia. Coba kembali.");
                      }
                    });
                  }}
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-category" className="text-xs font-medium text-ink">
                      Kategori
                    </Label>
                    <select
                      id="setup-category"
                      className={selectStyle}
                      value={categoryId}
                      onChange={(e) => {
                        setCategoryId(e.target.value);
                        const category = categories.find((c) => c.categoryId === e.target.value);
                        const profile = category?.profiles.reduce(
                          (a, b) => (a.version > b.version ? a : b),
                          category.profiles[0],
                        );
                        setActiveCodes(profile?.rules.map((r) => r.code) ?? ["TEMPERATURE"]);
                      }}
                    >
                      <option value="">Kategori baru</option>
                      {categories
                        .filter((c) => producerOrgIds.includes(c.orgId))
                        .map((c) => (
                          <option key={c.categoryId} value={c.categoryId}>
                            {c.categoryName}
                          </option>
                        ))}
                    </select>
                  </div>

                  {!selected ? (
                    <>
                      <div className="space-y-1.5">
                        <Label htmlFor="setup-org" className="text-xs font-medium text-ink">
                          Organisasi Produsen
                        </Label>
                        <select id="setup-org" name="orgId" className={selectStyle}>
                          {producerOrgs.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="setup-name" className="text-xs font-medium text-ink">
                          Nama Kategori
                        </Label>
                        <Input
                          id="setup-name"
                          name="name"
                          required
                          minLength={2}
                          maxLength={100}
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="setup-mode" className="text-xs font-medium text-ink">
                          Mode Penanganan
                        </Label>
                        <select name="mode" id="setup-mode" className={selectStyle}>
                          <option value="COLD_CHAIN">Rantai Dingin</option>
                          <option value="NON_COLD_CHAIN">Non-Dingin</option>
                        </select>
                      </div>
                    </>
                  ) : null}

                  <div className="space-y-1.5">
                    <Label htmlFor="setup-stale" className="text-xs font-medium text-ink">
                      Batas Umur Data (detik)
                    </Label>
                    <Input
                      id="setup-stale"
                      name="stale"
                      type="number"
                      min={1}
                      max={604800}
                      required
                      key={categoryId}
                      defaultValue={latest?.staleAfterSeconds ?? 900}
                      className="h-11"
                    />
                  </div>

                  <p className="text-xs text-ink-muted">
                    Aktifkan minimal satu parameter. Rantai dingin wajib menyertakan suhu. Batas
                    bawah tidak boleh melebihi batas atas.
                  </p>

                  {PARAMETERS.map((p) => {
                    const previous = latest?.rules.find((r) => r.code === p.code);
                    return (
                      <fieldset
                        key={`${categoryId}-${p.code}`}
                        className="rounded-[14px] border border-border p-3.5"
                      >
                        <legend className="px-1 text-xs font-semibold text-ink">{p.label}</legend>
                        <label className="flex min-h-10 items-center gap-2 text-xs text-ink cursor-pointer">
                          <input
                            type="checkbox"
                            name={`${p.code}-enabled`}
                            checked={activeCodes.includes(p.code)}
                            onChange={(e) =>
                              setActiveCodes((codes) =>
                                e.target.checked
                                  ? [...codes, p.code]
                                  : codes.filter((code) => code !== p.code),
                              )
                            }
                          />
                          Aktifkan parameter
                        </label>
                        {activeCodes.includes(p.code) ? (
                          <div className="mt-2 space-y-3">
                            <label className="flex min-h-9 items-center gap-2 text-xs text-ink cursor-pointer">
                              <input
                                type="checkbox"
                                name={`${p.code}-required`}
                                defaultChecked={previous?.required ?? true}
                              />
                              Data wajib tersedia
                            </label>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {["min", "max"].map((bound) => (
                                <div key={bound} className="space-y-1">
                                  <Label
                                    htmlFor={`${p.code}-${bound}`}
                                    className="text-xs text-ink-muted"
                                  >
                                    {bound === "min" ? "Batas bawah" : "Batas atas"} (opsional)
                                  </Label>
                                  <Input
                                    className="h-11"
                                    id={`${p.code}-${bound}`}
                                    name={`${p.code}-${bound}`}
                                    inputMode="decimal"
                                    defaultValue={
                                      previous?.[bound === "min" ? "minPPM" : "maxPPM"] == null
                                        ? ""
                                        : String(
                                            Number(
                                              previous[bound === "min" ? "minPPM" : "maxPPM"],
                                            ) / 1000000,
                                          )
                                    }
                                  />
                                </div>
                              ))}
                              <div className="space-y-1">
                                <Label
                                  htmlFor={`${p.code}-tolerance`}
                                  className="text-xs text-ink-muted"
                                >
                                  Toleransi (detik)
                                </Label>
                                <Input
                                  className="h-11"
                                  id={`${p.code}-tolerance`}
                                  name={`${p.code}-tolerance`}
                                  type="number"
                                  min={0}
                                  max={604800}
                                  defaultValue={previous?.toleranceSeconds ?? 0}
                                />
                              </div>
                              <div className="space-y-1">
                                <Label
                                  htmlFor={`${p.code}-severity`}
                                  className="text-xs text-ink-muted"
                                >
                                  Tingkat Evaluasi
                                </Label>
                                <select
                                  className={selectStyle}
                                  id={`${p.code}-severity`}
                                  name={`${p.code}-severity`}
                                  defaultValue={previous?.severity ?? "WARNING"}
                                >
                                  <option value="WARNING">Peringatan</option>
                                  <option value="CRITICAL">Kritis (wajib batas)</option>
                                  <option value="CONTEXT">Konteks</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        ) : null}
                      </fieldset>
                    );
                  })}

                  {error ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {error}
                    </p>
                  ) : null}
                  <Button className="h-11 w-full" type="submit" disabled={pending}>
                    {pending ? "Menyimpan..." : "Simpan Versi Profil Baru"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>

        {!categories.length ? (
          <p className="rounded-[12px] border border-border bg-surface-muted p-4 text-xs text-ink-muted">
            Belum ada kategori dan profil pemantauan. Admin produsen dapat membuatnya di sini.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {categories.map((c) => (
              <li key={c.categoryId} className="flex items-start justify-between gap-3 py-3">
                <div>
                  <h3 className="text-sm font-medium text-ink">{c.categoryName}</h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {c.handlingMode === "COLD_CHAIN" ? "Rantai Dingin" : "Non-Dingin"} ·{" "}
                    {c.profiles.length
                      ? `${c.profiles.length} versi tersimpan`
                      : "Belum memiliki profil"}
                  </p>
                </div>
                {c.profiles.length > 0 ? (
                  <span className="font-mono text-xs font-medium text-brand">
                    v{Math.max(...c.profiles.map((p) => p.version))}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Right Column: Penugasan Petugas + Keamanan & Audit */}
      <div className="space-y-6 lg:col-span-5">
        <section className="space-y-4 rounded-[20px] border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Penugasan Titik &amp; Petugas</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Tentukan petugas yang berwenang memverifikasi QR di setiap titik
              </p>
            </div>
            <Link
              href="/mainapp/titik-distribusi"
              className="shrink-0 whitespace-nowrap text-xs font-medium text-brand hover:underline"
            >
              Titik ›
            </Link>
          </div>

          {!points.length ? (
            <p className="rounded-[12px] border border-border bg-surface-muted p-4 text-xs text-ink-muted">
              Admin organisasi perlu membuat titik distribusi terlebih dahulu sebelum menugaskan
              petugas.
            </p>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  try {
                    const result = await uiAssignPointUser({
                      pointId,
                      userId,
                      assigned: !assigned,
                    });
                    setNotice(
                      result.ok
                        ? assigned
                          ? "Penugasan petugas dicabut."
                          : "Petugas berhasil ditugaskan ke titik."
                        : result.error,
                    );
                    router.refresh();
                  } catch {
                    setNotice("Layanan tidak tersedia. Coba kembali.");
                  }
                });
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="assignment-point" className="text-xs font-medium text-ink">
                  Titik Distribusi
                </Label>
                <select
                  id="assignment-point"
                  className={selectStyle}
                  value={pointId}
                  onChange={(e) => {
                    setPointId(e.target.value);
                    setUserId("");
                  }}
                >
                  {points.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.public_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="assignment-user" className="text-xs font-medium text-ink">
                  Petugas Aktif Organisasi
                </Label>
                <select
                  id="assignment-user"
                  required
                  className={selectStyle}
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                >
                  <option value="">Pilih petugas</option>
                  {eligible.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.displayName}
                      {assignments.some((a) => a.user_id === u.id && a.point_id === pointId)
                        ? " (sudah ditugaskan)"
                        : ""}
                    </option>
                  ))}
                </select>
              </div>
              <Button disabled={pending || !userId} className="h-10 w-full text-xs" type="submit">
                {pending
                  ? "Menyimpan..."
                  : assigned
                    ? "Cabut Penugasan Titik"
                    : "Tugaskan ke Titik"}
              </Button>
            </form>
          )}

          {notice ? (
            <p role="status" className="text-xs font-medium text-compliant">
              {notice}
            </p>
          ) : null}
        </section>

        <section className="space-y-2.5 rounded-[20px] border border-border bg-card p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck aria-hidden className="size-4 text-brand" />
            <h2 className="text-base font-semibold text-ink">Keamanan &amp; Audit</h2>
          </div>
          <dl className="divide-y divide-border text-xs">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-ink-muted">Jaringan Pencatatan</dt>
              <dd className="font-medium text-ink">Polygon Amoy Testnet</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-ink-muted">Proteksi Kode Akses</dt>
              <dd className="font-medium text-ink">Argon2id (Server-Only)</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-ink-muted">Organisasi Terkelola</dt>
              <dd className="font-medium text-ink tnum">{organizations.length}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
