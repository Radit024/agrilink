"use client";

import { PrivyProvider } from "@privy-io/react-auth";
import { ThemeProvider, useTheme } from "next-themes";
import type { ReactNode } from "react";

function PrivyWithTheme({ children }: { children: ReactNode }) {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  if (!appId) {
    return <>{children}</>;
  }

  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ["google", "email"],
        embeddedWallets: {
          ethereum: {
            createOnLogin: "users-without-wallets",
          },
        },
        externalWallets: {
          walletConnect: {
            enabled: false,
          },
        },
        appearance: {
          theme: isDark ? "dark" : "light",
          accentColor: isDark ? "#4DA3FF" : "#0066CC",
        },
        mfa: {},
      }}
    >
      {children}
    </PrivyProvider>
  );
}

/**
 * Root client providers: next-themes (Light & Dark mode via `.dark` class) + Privy Auth.
 * MetaMask tidak menjadi prasyarat; embedded wallet dibuat otomatis bagi petugas berwenang.
 */
export function AppPrivyProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      disableTransitionOnChange
    >
      <PrivyWithTheme>{children}</PrivyWithTheme>
    </ThemeProvider>
  );
}
