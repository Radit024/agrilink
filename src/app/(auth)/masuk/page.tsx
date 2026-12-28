import type { Metadata } from "next";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { PrivyLoginButton } from "@/components/auth/privy-login-button";
import { DemoLoginCard } from "@/components/auth/demo-login-card";

export const metadata: Metadata = { title: "Masuk ke Agrilink" };

export default function MasukPage() {
  return (
    <AuthSplitLayout
      title="Masuk ke Agrilink"
      description="Gunakan akun yang diundang admin organisasi."
    >
      <div className="space-y-5">
        <div data-privy-login="">
          <PrivyLoginButton />
        </div>

        <div className="relative flex items-center justify-center">
          <div className="w-full border-t border-border" />
          <span className="shrink-0 bg-card px-3 text-xs text-ink-muted">atau</span>
          <div className="w-full border-t border-border" />
        </div>

        <DemoLoginCard />
      </div>
    </AuthSplitLayout>
  );
}
