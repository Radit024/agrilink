"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePrivy } from "@privy-io/react-auth";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type SessionState = "idle" | "error" | "no-access" | "timeout";
type LoginState = "idle" | "loading" | "error" | "timeout";

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("timeout")), ms);
    promise
      .then(
        (value) => {
          window.clearTimeout(timer);
          resolve(value);
        },
        (error: unknown) => {
          window.clearTimeout(timer);
          reject(error);
        },
      )
      .catch(() => undefined);
  });
}

export function PrivyLoginButton() {
  if (!process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    return (
      <p className="rounded-[12px] border border-border bg-surface-muted px-4 py-3 text-xs leading-5 text-ink-muted">
        Konfigurasi login Privy belum tersedia pada lingkungan ini.
      </p>
    );
  }

  return <PrivyLoginControl />;
}

function PrivyLoginControl() {
  const router = useRouter();
  const { ready, authenticated, login, logout, getAccessToken } = usePrivy();
  const [sessionState, setSessionState] = useState<SessionState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loginState, setLoginState] = useState<LoginState>("idle");
  const loginTimer = useRef<number | null>(null);

  const clearLoginTimer = useCallback(() => {
    if (loginTimer.current !== null) {
      window.clearTimeout(loginTimer.current);
      loginTimer.current = null;
    }
  }, []);

  useEffect(() => clearLoginTimer, [clearLoginTimer]);

  const syncSession = useCallback(async () => {
    try {
      const accessToken = await withTimeout(getAccessToken(), 15_000);
      if (!accessToken) throw new Error("Access token Privy tidak tersedia.");

      const response = await withTimeout(
        fetch("/api/auth/session", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        15_000,
      );
      if (response.status === 403) {
        setSessionState("no-access");
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        if (data?.code === "NO_ACCESS") {
          setSessionState("no-access");
          return;
        }
        setErrorMessage(data?.error || "Sesi aplikasi belum dapat dibuat.");
        throw new Error(data?.error || "Sesi aplikasi belum dapat dibuat.");
      }

      setSessionState("idle");
      setErrorMessage(null);
      router.replace("/mainapp/dashboard");
    } catch (error) {
      setSessionState(error instanceof Error && error.message === "timeout" ? "timeout" : "error");
    }
  }, [getAccessToken, router]);

  useEffect(() => {
    if (!ready || !authenticated) return;

    if (typeof window !== "undefined") {
      const isLogout = new URLSearchParams(window.location.search).get("logout") === "1";
      if (isLogout) {
        window.history.replaceState({}, "", "/masuk");
        void logout();
        return;
      }
    }

    const timer = window.setTimeout(() => void syncSession(), 0);
    return () => window.clearTimeout(timer);
  }, [authenticated, ready, syncSession, logout]);

  const initiatePrivyLogin = useCallback(
    async (options?: Parameters<typeof login>[0]) => {
      if (loginState === "loading") return;
      setLoginState("loading");

      if (authenticated) {
        try {
          await logout();
        } catch {
          // Abaikan jika logout gagal
        }
      }

      login(options);

      clearLoginTimer();
      loginTimer.current = window.setTimeout(() => {
        setLoginState("timeout");
        toast.error("Login terlalu lama", {
          description:
            "Proses login tidak kunjung selesai. Muat ulang halaman lalu coba lagi, atau periksa ekstensi browser.",
        });
      }, 60_000);
    },
    [authenticated, clearLoginTimer, login, loginState, logout],
  );

  const handleSwitchAccount = useCallback(async () => {
    clearLoginTimer();
    setLoginState("idle");
    setSessionState("idle");
    setErrorMessage(null);
    try {
      await logout();
    } catch {
      // Abaikan jika logout lokal gagal
    }
  }, [clearLoginTimer, logout]);

  useEffect(() => {
    if (authenticated) clearLoginTimer();
  }, [authenticated, clearLoginTimer]);

  if (authenticated && sessionState === "idle") {
    return (
      <div className="flex flex-col items-center justify-center rounded-[16px] border border-border bg-surface-muted p-6 text-center">
        <Loader2 aria-hidden className="size-6 animate-spin text-brand" />
        <p className="mt-3 text-sm font-semibold text-ink">Menyiapkan sesi Anda...</p>
        <p className="mt-1 text-xs text-ink-muted">Mengarahkan ke dashboard operasional</p>
      </div>
    );
  }

  if (authenticated && sessionState === "no-access") {
    return (
      <div
        className="space-y-3 rounded-[16px] border border-warning/40 bg-surface-muted p-4"
        role="alert"
      >
        <p className="text-xs leading-5 text-ink">
          Akun belum diaktivasi. Gunakan tautan undangan dari administrator organisasi Anda untuk
          mengaktifkan akun.
        </p>
        {process.env.NODE_ENV === "development" ? <DevGrantButton /> : null}
        <Button
          className="h-10 w-full text-xs"
          onClick={() => void handleSwitchAccount()}
          size="sm"
          variant="outline"
        >
          Masuk dengan Akun Lain
        </Button>
      </div>
    );
  }

  if (authenticated && sessionState === "timeout") {
    return (
      <div
        className="space-y-3 rounded-[16px] border border-warning/40 bg-surface-muted p-4"
        role="alert"
      >
        <p className="text-xs leading-5 text-ink">
          Koneksi ke layanan verifikasi tersendat. Periksa koneksi internet lalu coba lagi.
        </p>
        <Button
          className="h-10 w-full text-xs"
          onClick={() => {
            setSessionState("idle");
            void syncSession();
          }}
          size="sm"
          variant="outline"
        >
          Coba Lagi
        </Button>
      </div>
    );
  }

  if (authenticated && sessionState === "error") {
    return (
      <div
        className="space-y-3 rounded-[16px] border border-danger/35 bg-surface-muted p-4"
        role="alert"
      >
        <p className="text-xs font-medium leading-5 text-danger">
          {errorMessage ??
            "Sesi belum dapat disiapkan. Akun Anda mungkin belum terdaftar di sistem internal."}
        </p>
        {process.env.NODE_ENV === "development" ? <DevGrantButton /> : null}
        <div className="flex gap-2">
          <Button
            className="h-10 flex-1 text-xs"
            onClick={() => {
              setSessionState("idle");
              void syncSession();
            }}
            size="sm"
            variant="outline"
          >
            Coba Lagi
          </Button>
          <Button
            className="h-10 flex-1 text-xs"
            onClick={() => void handleSwitchAccount()}
            size="sm"
            variant="outline"
          >
            Ganti Akun
          </Button>
        </div>
      </div>
    );
  }

  if (loginState === "timeout" && !authenticated) {
    return (
      <div
        className="space-y-3 rounded-[16px] border border-warning/40 bg-surface-muted p-4"
        role="alert"
      >
        <p className="text-xs leading-5 text-ink">
          Login terlalu lama. Silakan coba lagi atau muat ulang halaman.
        </p>
        <Button
          className="h-10 w-full text-xs"
          onClick={() => setLoginState("idle")}
          size="sm"
          variant="outline"
        >
          Coba Lagi
        </Button>
      </div>
    );
  }

  if (loginState === "error" && !authenticated) {
    return (
      <div
        className="space-y-3 rounded-[16px] border border-danger/35 bg-surface-muted p-4"
        role="alert"
      >
        <p className="text-xs leading-5 text-danger">Autentikasi gagal. Silakan coba lagi.</p>
        <Button
          className="h-10 w-full text-xs"
          onClick={() => setLoginState("idle")}
          size="sm"
          variant="outline"
        >
          Coba Lagi
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Button
        type="button"
        onClick={() => void initiatePrivyLogin({ loginMethods: ["google"] })}
        disabled={!ready || loginState === "loading"}
        className="h-12 w-full gap-2.5 text-sm font-medium"
      >
        {loginState === "loading" ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <span className="flex size-5 items-center justify-center rounded-full bg-white">
            <GoogleIcon className="size-3.5" />
          </span>
        )}
        <span>{loginState === "loading" ? "Menyiapkan login..." : "Lanjutkan dengan Google"}</span>
      </Button>

      {process.env.NODE_ENV !== "production" ? <DevGrantButton /> : null}
    </div>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden className={className ?? "size-4"} viewBox="0 0 24 24">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

function DevGrantButton() {
  const router = useRouter();
  const { getAccessToken } = usePrivy();
  const [granting, setGranting] = useState(false);

  const grant = useCallback(async () => {
    setGranting(true);
    try {
      const accessToken = await withTimeout(getAccessToken(), 15_000);
      if (!accessToken) throw new Error("Sesi Privy belum tersedia.");
      const response = await withTimeout(
        fetch("/api/dev/grant-access", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        15_000,
      );
      if (!response.ok) throw new Error("Akses gagal diberikan.");
      router.replace("/mainapp/dashboard");
    } catch {
      toast.error("Akses gagal diberikan", {
        description: "Pastikan server berjalan dalam mode pengembangan.",
      });
    } finally {
      setGranting(false);
    }
  }, [getAccessToken, router]);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => void grant()}
      disabled={granting}
      className="h-10 w-full text-xs text-ink-muted hover:text-ink"
    >
      {granting ? "Memberi akses..." : "Beri Akses Akun Saya (Dev Mode)"}
    </Button>
  );
}
