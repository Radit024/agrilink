"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { usePrivy } from "@privy-io/react-auth";
import { useTheme } from "next-themes";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  HelpCircle,
  LayoutGrid,
  LogOut,
  MapPin,
  Moon,
  MoreHorizontal,
  Package,
  QrCode,
  Search,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo, BrandWordmark } from "@/components/brand/brand-logo";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { PageTransition } from "@/components/motion/motion-container";

export interface ShellAlertPreview {
  id: string;
  batchId: string;
  batchCode: string;
  title: string;
  summary: string;
  severity: "warning" | "danger";
}

export interface InternalShellProps {
  children: ReactNode;
  displayName: string;
  email: string | null;
  roleLabel: string;
  orgName: string;
  isDemo: boolean;
  currentRole?: string;
  pendingHandoffsCount: number;
  activeAlertsCount: number;
  alertPreviews: ShellAlertPreview[];
}

const DEMO_ROLES = [
  { key: "PRODUCER_ADMIN", label: "Admin Produsen" },
  { key: "DISTRIBUTOR_ADMIN", label: "Admin Distributor" },
  { key: "RETAILER_ADMIN", label: "Admin Retailer" },
  { key: "FACTORY_STAFF", label: "Petugas Pabrik" },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getPageHeading(pathname: string, displayName: string): string {
  const firstName = displayName.trim().split(/\s+/)[0] || "Petugas";
  if (pathname === "/mainapp/dashboard") return `Selamat datang, ${firstName}!`;
  if (pathname === "/mainapp/batch") return "Daftar Batch";
  if (pathname.startsWith("/mainapp/batch/")) return "Detail Batch";
  if (pathname.startsWith("/mainapp/serah-terima")) return "Serah Terima Batch";
  if (pathname.startsWith("/mainapp/verifikasi")) return "Verifikasi QR";
  if (pathname.startsWith("/mainapp/peringatan")) return "Peringatan Operasional";
  if (pathname.startsWith("/mainapp/laporan")) return "Laporan Audit";
  if (pathname.startsWith("/mainapp/titik-distribusi")) return "Titik Distribusi & Profil Standar";
  if (pathname.startsWith("/mainapp/superadmin/roles")) return "Manajemen Peran";
  if (pathname.startsWith("/mainapp/pengaturan")) return "Pengaturan & Peran";
  return "Agrilink";
}

export function InternalShell({
  children,
  displayName,
  email,
  roleLabel,
  orgName,
  isDemo,
  currentRole,
  pendingHandoffsCount,
  activeAlertsCount,
  alertPreviews,
}: InternalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout: privyLogout } = usePrivy();
  const { resolvedTheme, setTheme } = useTheme();

  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const searchInputRef = useRef<HTMLInputElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setAlertsOpen(false);
        setProfileOpen(false);
      }
    }
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (alertsRef.current && !alertsRef.current.contains(target)) {
        setAlertsOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const initials = getInitials(displayName);
  const heading = getPageHeading(pathname, displayName);
  const subtitle = [roleLabel, orgName].filter(Boolean).join(" · ");
  const isDark = mounted && resolvedTheme === "dark";

  async function handleLogout() {
    setProfileOpen(false);
    setMoreSheetOpen(false);
    try {
      await privyLogout();
    } catch {
      // Abaikan jika sesi Privy tidak aktif
    }
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/masuk?logout=1");
  }

  async function handleSwitchDemoRole(newRole: string) {
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: newRole }),
      });
      if (res.ok) {
        window.location.reload();
      }
    } catch {
      // Abaikan kegagalan jaringan singkat
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    router.push(q ? `/mainapp/batch?q=${encodeURIComponent(q)}` : "/mainapp/batch");
  }

  const operationalNav = [
    {
      href: "/mainapp/dashboard",
      label: "Dashboard",
      icon: LayoutGrid,
      count: 0,
      countTone: "muted" as const,
    },
    {
      href: "/mainapp/batch",
      label: "Batch",
      icon: Package,
      count: 0,
      countTone: "muted" as const,
    },
    {
      href: "/mainapp/serah-terima",
      label: "Serah Terima",
      icon: ArrowLeftRight,
      count: pendingHandoffsCount,
      countTone: "muted" as const,
    },
    {
      href: "/mainapp/verifikasi",
      label: "Verifikasi QR",
      icon: QrCode,
      count: 0,
      countTone: "muted" as const,
    },
  ];

  const monitoringNav = [
    {
      href: "/mainapp/peringatan",
      label: "Peringatan",
      icon: AlertTriangle,
      count: activeAlertsCount,
      countTone: "warning" as const,
    },
    {
      href: "/mainapp/laporan",
      label: "Laporan Audit",
      icon: FileText,
      count: 0,
      countTone: "muted" as const,
    },
    {
      href: "/mainapp/titik-distribusi",
      label: "Titik Distribusi",
      icon: MapPin,
      count: 0,
      countTone: "muted" as const,
    },
  ];

  const isNavActive = (href: string) =>
    href === "/mainapp/dashboard"
      ? pathname === "/mainapp/dashboard"
      : href === "/mainapp/pengaturan"
        ? pathname.startsWith("/mainapp/pengaturan") || pathname.startsWith("/mainapp/superadmin")
        : pathname.startsWith(href);

  const mobileTabs = [
    { href: "/mainapp/dashboard", label: "Beranda", icon: LayoutGrid },
    { href: "/mainapp/batch", label: "Batch", icon: Package },
    { href: "/mainapp/serah-terima", label: "Serah Terima", icon: ArrowLeftRight },
    { href: "/mainapp/verifikasi", label: "Pindai", icon: QrCode },
  ];

  const isMoreZone =
    pathname.startsWith("/mainapp/peringatan") ||
    pathname.startsWith("/mainapp/laporan") ||
    pathname.startsWith("/mainapp/titik-distribusi") ||
    pathname.startsWith("/mainapp/pengaturan") ||
    pathname.startsWith("/mainapp/superadmin");

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* ─── Desktop Collapsible Sidebar (240px / 80px) ─── */}
      <aside
        aria-label="Navigasi utama"
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden h-dvh flex-col justify-between border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:flex",
          collapsed ? "w-[80px]" : "w-[240px]",
        )}
      >
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Brand + Collapse Control */}
          <div
            className={cn(
              "flex h-[76px] shrink-0 items-center",
              collapsed ? "justify-center px-3" : "justify-between px-4",
            )}
          >
            <Link
              href="/mainapp/dashboard"
              className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Agrilink Dashboard"
            >
              <BrandLogo className="size-9" />
              {!collapsed && <BrandWordmark />}
            </Link>
            {!collapsed && (
              <button
                type="button"
                aria-expanded={!collapsed}
                aria-label="Ciutkan sidebar"
                title="Ciutkan sidebar"
                onClick={() => setCollapsed(true)}
                className="flex size-8 items-center justify-center rounded-[8px] border border-border bg-card text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="mb-2 flex justify-center">
              <button
                type="button"
                aria-expanded={!collapsed}
                aria-label="Perluas sidebar"
                title="Perluas sidebar"
                onClick={() => setCollapsed(false)}
                className="flex size-8 items-center justify-center rounded-[8px] border border-border bg-card text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          )}

          {/* Navigation Groups */}
          <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-2">
            {/* Group 1: Operasional */}
            <div className="space-y-1">
              {!collapsed && (
                <p className="px-3 pb-1.5 text-xs font-medium text-ink-muted">Operasional</p>
              )}
              {operationalNav.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex h-10 items-center rounded-[10px] text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
                      collapsed ? "justify-center px-0" : "gap-3 px-3",
                      active
                        ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                        : "font-medium text-ink hover:bg-card/80 dark:hover:bg-[#272727]",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "size-[18px] shrink-0",
                        active
                          ? "text-sidebar-accent-foreground"
                          : "text-ink-muted group-hover:text-ink",
                      )}
                      strokeWidth={active ? 2.25 : 1.85}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!collapsed && item.count > 0 && (
                      <span className="ml-auto text-xs font-semibold tabular-nums text-ink-muted">
                        {item.count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            {collapsed && <div className="mx-auto h-px w-6 bg-border" />}

            {/* Group 2: Pemantauan */}
            <div className="space-y-1">
              {!collapsed && (
                <p className="px-3 pb-1.5 text-xs font-medium text-ink-muted">Pemantauan</p>
              )}
              {monitoringNav.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex h-10 items-center rounded-[10px] text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
                      collapsed ? "justify-center px-0" : "gap-3 px-3",
                      active
                        ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                        : "font-medium text-ink hover:bg-card/80 dark:hover:bg-[#272727]",
                    )}
                  >
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "size-[18px] shrink-0",
                        active
                          ? "text-sidebar-accent-foreground"
                          : "text-ink-muted group-hover:text-ink",
                      )}
                      strokeWidth={active ? 2.25 : 1.85}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!collapsed && item.count > 0 && (
                      <span className="ml-auto text-xs font-semibold tabular-nums text-warning">
                        {item.count}
                      </span>
                    )}
                    {collapsed && item.count > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2.5 size-2 rounded-full bg-warning-bar ring-2 ring-sidebar"
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Bottom Anchor: Pengaturan */}
        <div className="shrink-0 border-t border-sidebar-border px-4 py-4">
          <Link
            href="/mainapp/pengaturan"
            title={collapsed ? "Pengaturan" : undefined}
            aria-label={collapsed ? "Pengaturan" : undefined}
            aria-current={isNavActive("/mainapp/pengaturan") ? "page" : undefined}
            className={cn(
              "group flex h-10 items-center rounded-[10px] text-sm transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
              collapsed ? "justify-center px-0" : "gap-3 px-3",
              isNavActive("/mainapp/pengaturan")
                ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                : "font-medium text-ink hover:bg-card/80 dark:hover:bg-[#272727]",
            )}
          >
            <Settings
              aria-hidden="true"
              className={cn(
                "size-[18px] shrink-0",
                isNavActive("/mainapp/pengaturan")
                  ? "text-sidebar-accent-foreground"
                  : "text-ink-muted group-hover:text-ink",
              )}
              strokeWidth={isNavActive("/mainapp/pengaturan") ? 2.25 : 1.85}
            />
            {!collapsed && <span className="truncate">Pengaturan</span>}
          </Link>
        </div>
      </aside>

      {/* ─── Main Work Area ─── */}
      <div
        className={cn(
          "flex h-full min-w-0 flex-1 flex-col overflow-hidden transition-[padding] duration-200 ease-out",
          collapsed ? "lg:pl-[80px]" : "lg:pl-[240px]",
        )}
      >
        {/* Topbar */}
        <header className="z-30 flex h-[64px] shrink-0 items-center justify-between gap-3 bg-background px-4 sm:px-6 lg:h-[76px] lg:px-8">
          {/* Mobile Brand Left */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <Link
              href="/mainapp/dashboard"
              className="flex items-center gap-2 rounded-lg focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BrandLogo className="size-8" />
              <BrandWordmark className="text-[17px]" />
            </Link>
          </div>

          {/* Desktop Dynamic Page Title */}
          <div className="hidden min-w-0 items-center gap-3 lg:flex">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-ink">{heading}</h1>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2.5">
            {/* Expandable Search */}
            {searchOpen ? (
              <form
                onSubmit={handleSearchSubmit}
                role="search"
                className="flex h-11 items-center gap-2 rounded-full border border-input bg-card px-3.5"
              >
                <Search aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
                <label htmlFor="shell-batch-search" className="sr-only">
                  Cari kode batch atau produk
                </label>
                <input
                  ref={searchInputRef}
                  id="shell-batch-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kode batch..."
                  className="w-36 bg-transparent text-sm text-ink placeholder:text-ink-muted outline-none sm:w-52"
                />
                <button
                  type="button"
                  aria-label="Tutup pencarian"
                  onClick={() => setSearchOpen(false)}
                  className="flex size-7 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-ink"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                aria-label="Cari batch"
                onClick={() => setSearchOpen(true)}
                className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Search aria-hidden="true" className="size-4" />
              </button>
            )}

            {/* Notification Bell + Active Alerts Popover */}
            <div ref={alertsRef} className="relative">
              <button
                type="button"
                aria-label={`Peringatan aktif (${activeAlertsCount})`}
                aria-expanded={alertsOpen}
                onClick={() => {
                  setAlertsOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative flex size-11 items-center justify-center rounded-full border border-border bg-card text-ink transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Bell aria-hidden="true" className="size-4" />
                {activeAlertsCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white dark:text-[#121212]">
                    {activeAlertsCount > 99 ? "99+" : activeAlertsCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div
                  role="dialog"
                  aria-label="Peringatan aktif"
                  className="absolute right-0 top-13 z-50 w-[min(384px,calc(100vw-2rem))] rounded-[20px] border border-border bg-card p-5 shadow-[var(--shadow-dialog)] dark:bg-[#2E2E2E]"
                >
                  <div className="flex items-center justify-between border-b border-border pb-3.5">
                    <h2 className="text-base font-semibold text-ink">
                      Peringatan Aktif ({activeAlertsCount})
                    </h2>
                    <button
                      type="button"
                      aria-label="Tutup peringatan"
                      onClick={() => setAlertsOpen(false)}
                      className="flex size-11 items-center justify-center rounded-full bg-surface-muted text-ink hover:bg-border/60 dark:bg-[#383838]"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </div>

                  {alertPreviews.length > 0 ? (
                    <ul className="divide-y divide-border py-1">
                      {alertPreviews.map((alert) => (
                        <li key={alert.id} className="py-3">
                          <Link
                            href={`/mainapp/batch/${alert.batchId}?tab=kondisi`}
                            onClick={() => setAlertsOpen(false)}
                            className="flex items-start gap-2.5 rounded-lg p-1 -m-1 transition-colors hover:bg-surface-muted"
                          >
                            {alert.severity === "danger" ? (
                              <span
                                aria-hidden="true"
                                className="mt-1.5 size-2 shrink-0 rounded-full bg-danger"
                              />
                            ) : (
                              <AlertTriangle
                                aria-hidden="true"
                                className="mt-0.5 size-4 shrink-0 text-warning"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-semibold text-ink">
                                <span className="font-mono">{alert.batchCode}</span> · {alert.title}
                              </p>
                              <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                                {alert.summary}
                              </p>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-6 text-center text-xs text-ink-muted">
                      Tidak ada peringatan aktif yang perlu ditindaklanjuti saat ini.
                    </p>
                  )}

                  <div className="border-t border-border pt-3">
                    <Link
                      href="/mainapp/peringatan"
                      onClick={() => setAlertsOpen(false)}
                      className="flex h-10 w-full items-center justify-center rounded-full border border-border bg-card text-xs font-medium text-brand transition-colors hover:bg-surface-muted"
                    >
                      Buka Pusat Peringatan
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Profile Pill + Popover Menu */}
            <div ref={profileRef} className="relative hidden lg:block">
              <button
                type="button"
                aria-expanded={profileOpen}
                aria-label="Buka menu profil"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setAlertsOpen(false);
                }}
                className="flex h-11 items-center gap-2.5 rounded-full border border-border bg-card pl-1.5 pr-3.5 text-left transition-colors hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-primary-foreground">
                  {initials}
                </span>
                <div className="max-w-[152px] min-w-0">
                  <p className="truncate text-[13px] font-semibold leading-tight text-ink">
                    {displayName}
                  </p>
                  <p className="truncate text-[11px] leading-tight text-ink-muted">
                    {subtitle || email || "Petugas Internal"}
                  </p>
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 shrink-0 text-ink-muted transition-transform duration-150",
                    profileOpen && "rotate-180",
                  )}
                />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  aria-label="Menu profil"
                  className="absolute right-0 top-13 z-50 w-[264px] rounded-[16px] border border-border bg-card p-2 shadow-[var(--shadow-dialog)] dark:bg-[#2E2E2E]"
                >
                  <div className="border-b border-border px-3 py-2.5">
                    <p className="truncate text-[13px] font-semibold text-ink">{displayName}</p>
                    <p className="truncate text-[11px] text-ink-muted">
                      {subtitle || email || "Akun Internal"}
                    </p>
                  </div>

                  {/* Theme Toggle Row */}
                  <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                    <span className="text-[13px] font-medium text-ink">Tema</span>
                    <div
                      role="group"
                      aria-label="Pilih tema tampilan"
                      className="inline-flex items-center rounded-full border border-border bg-surface-muted p-1"
                    >
                      <button
                        type="button"
                        aria-label="Tema terang"
                        aria-pressed={!isDark}
                        onClick={() => setTheme("light")}
                        className={cn(
                          "flex size-8 items-center justify-center rounded-full transition-colors",
                          !isDark
                            ? "bg-brand text-primary-foreground"
                            : "text-ink-muted hover:text-ink",
                        )}
                      >
                        <Sun aria-hidden="true" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Tema gelap"
                        aria-pressed={isDark}
                        onClick={() => setTheme("dark")}
                        className={cn(
                          "flex size-8 items-center justify-center rounded-full transition-colors",
                          isDark
                            ? "bg-brand text-primary-foreground"
                            : "text-ink-muted hover:text-ink",
                        )}
                      >
                        <Moon aria-hidden="true" className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Demo Role Switcher (hanya saat sesi demo) */}
                  {isDemo && (
                    <div className="border-b border-border px-3 py-2.5">
                      <label
                        htmlFor="desktop-demo-role"
                        className="block text-[11px] font-medium text-ink-muted"
                      >
                        Ganti Peran Demo
                      </label>
                      <select
                        id="desktop-demo-role"
                        value={currentRole || "PRODUCER_ADMIN"}
                        onChange={(e) => void handleSwitchDemoRole(e.target.value)}
                        className="mt-1.5 h-9 w-full rounded-[8px] border border-input bg-card px-2.5 text-xs font-medium text-ink outline-none focus-visible:border-ring"
                      >
                        {DEMO_ROLES.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="py-1">
                    <Link
                      href="/tentang"
                      onClick={() => setProfileOpen(false)}
                      className="flex h-11 items-center gap-2.5 rounded-[8px] px-3 text-[13px] font-medium text-ink transition-colors hover:bg-surface-muted"
                    >
                      <HelpCircle aria-hidden="true" className="size-4 text-ink-muted" />
                      Bantuan & Klaim
                    </Link>
                  </div>

                  <div className="border-t border-border pt-1">
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex h-11 w-full items-center gap-2.5 rounded-[8px] px-3 text-[13px] font-medium text-danger transition-colors hover:bg-danger-soft"
                    >
                      <LogOut aria-hidden="true" className="size-4" />
                      Keluar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content Region */}
        <main className="min-h-0 flex-1 overflow-y-auto pb-24 lg:pb-8">
          <PageTransition className="mx-auto w-full max-w-[1200px] px-4 py-4 sm:px-6 lg:px-8 lg:py-5">
            {children}
          </PageTransition>
        </main>
      </div>

      {/* ─── Mobile Bottom Navigation (5 Tabs, hidden on lg+) ─── */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-40 flex h-[72px] items-stretch border-t border-border bg-card lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = isNavActive(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition-colors",
                active ? "text-brand" : "text-ink-muted",
              )}
            >
              <Icon
                aria-hidden="true"
                className="size-5 shrink-0"
                strokeWidth={active ? 2.25 : 1.75}
              />
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          aria-label="Menu lainnya"
          aria-expanded={moreSheetOpen}
          onClick={() => setMoreSheetOpen(true)}
          className={cn(
            "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition-colors",
            isMoreZone || moreSheetOpen ? "text-brand" : "text-ink-muted",
          )}
        >
          <MoreHorizontal aria-hidden="true" className="size-5 shrink-0" />
          <span>Lainnya</span>
        </button>
      </nav>

      {/* ─── Mobile "Menu Lainnya" Bottom Sheet ─── */}
      <Sheet open={moreSheetOpen} onOpenChange={setMoreSheetOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          aria-label="Menu lainnya"
          className="rounded-t-[24px] border-t border-border bg-card px-0 pt-0 pb-0 dark:bg-[#1E1E1E]"
        >
          <SheetTitle className="sr-only">Menu Lainnya</SheetTitle>

          {/* Drag handle */}
          <div className="flex justify-center pt-3 pb-2">
            <div className="h-1 w-10 rounded-full bg-border" />
          </div>

          {/* Profile Header + 44x44 Close X */}
          <div className="flex items-center gap-3 border-b border-border px-5 pb-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-primary-foreground">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-ink">{displayName}</p>
              <p className="truncate text-xs text-ink-muted">
                {subtitle || email || "Petugas Internal"}
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup menu"
              onClick={() => setMoreSheetOpen(false)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-muted text-ink"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>

          {/* Sheet Navigation List */}
          <div className="space-y-0.5 px-3 py-2">
            <Link
              href="/mainapp/peringatan"
              onClick={() => setMoreSheetOpen(false)}
              className="flex h-[52px] items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-ink transition-colors hover:bg-surface-muted"
            >
              <AlertTriangle aria-hidden="true" className="size-[18px] text-ink-muted" />
              <span className="flex-1">Peringatan</span>
              {activeAlertsCount > 0 && (
                <span className="text-[13px] font-semibold tabular-nums text-warning">
                  {activeAlertsCount}
                </span>
              )}
              <ChevronRight aria-hidden="true" className="size-4 text-ink-tertiary" />
            </Link>

            <Link
              href="/mainapp/laporan"
              onClick={() => setMoreSheetOpen(false)}
              className="flex h-[52px] items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-ink transition-colors hover:bg-surface-muted"
            >
              <FileText aria-hidden="true" className="size-[18px] text-ink-muted" />
              <span className="flex-1">Laporan Audit</span>
              <ChevronRight aria-hidden="true" className="size-4 text-ink-tertiary" />
            </Link>

            <Link
              href="/mainapp/titik-distribusi"
              onClick={() => setMoreSheetOpen(false)}
              className="flex h-[52px] items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-ink transition-colors hover:bg-surface-muted"
            >
              <MapPin aria-hidden="true" className="size-[18px] text-ink-muted" />
              <span className="flex-1">Titik Distribusi & Profil</span>
              <ChevronRight aria-hidden="true" className="size-4 text-ink-tertiary" />
            </Link>

            <Link
              href="/mainapp/pengaturan"
              onClick={() => setMoreSheetOpen(false)}
              className="flex h-[52px] items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-ink transition-colors hover:bg-surface-muted"
            >
              <Settings aria-hidden="true" className="size-[18px] text-ink-muted" />
              <span className="flex-1">Pengaturan & Peran</span>
              <ChevronRight aria-hidden="true" className="size-4 text-ink-tertiary" />
            </Link>
          </div>

          {/* Theme Segmented Control + Help */}
          <div className="border-t border-border px-3 py-2">
            <div className="flex h-[52px] items-center justify-between px-3">
              <div className="flex items-center gap-3 text-[15px] font-medium text-ink">
                <Sun aria-hidden="true" className="size-[18px] text-ink-muted" />
                <span>Tema</span>
              </div>
              <div
                role="group"
                aria-label="Pilih tema"
                className="inline-flex h-9 items-center rounded-full border border-border bg-surface-muted p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={!isDark}
                  onClick={() => setTheme("light")}
                  className={cn(
                    "h-full rounded-full px-3.5 text-xs font-medium transition-colors",
                    !isDark ? "border border-border bg-card text-ink" : "text-ink-muted",
                  )}
                >
                  Terang
                </button>
                <button
                  type="button"
                  aria-pressed={isDark}
                  onClick={() => setTheme("dark")}
                  className={cn(
                    "h-full rounded-full px-3.5 text-xs font-medium transition-colors",
                    isDark ? "border border-border bg-card text-ink" : "text-ink-muted",
                  )}
                >
                  Gelap
                </button>
              </div>
            </div>

            {isDemo && (
              <div className="px-3 py-2">
                <label
                  htmlFor="mobile-demo-role"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Ganti Peran Demo
                </label>
                <select
                  id="mobile-demo-role"
                  value={currentRole || "PRODUCER_ADMIN"}
                  onChange={(e) => void handleSwitchDemoRole(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-[12px] border-[1.5px] border-input bg-card px-3 text-sm text-ink"
                >
                  {DEMO_ROLES.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Link
              href="/tentang"
              onClick={() => setMoreSheetOpen(false)}
              className="flex h-[52px] items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-ink transition-colors hover:bg-surface-muted"
            >
              <HelpCircle aria-hidden="true" className="size-[18px] text-ink-muted" />
              <span className="flex-1">Bantuan & Batas Klaim</span>
              <ChevronRight aria-hidden="true" className="size-4 text-ink-tertiary" />
            </Link>
          </div>

          {/* Logout */}
          <div className="border-t border-border px-3 py-2">
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex h-[52px] w-full items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium text-danger transition-colors hover:bg-danger-soft"
            >
              <LogOut aria-hidden="true" className="size-[18px]" />
              <span>Keluar</span>
            </button>
          </div>

          <div style={{ height: "env(safe-area-inset-bottom, 12px)" }} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
