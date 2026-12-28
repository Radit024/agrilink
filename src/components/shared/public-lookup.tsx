"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { publicIdFromInput } from "@/lib/qr-input";
import { normalizePublicId } from "@/modules/public-id";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function PublicLookup() {
  const router = useRouter();
  const [error, setError] = useState("");

  return (
    <form
      className="mt-4 space-y-3 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        const value = new FormData(e.currentTarget).get("publicId");
        const parsed = publicIdFromInput(String(value ?? ""));
        const id = parsed ? normalizePublicId(parsed) : null;
        if (!id) {
          setError("Periksa ID 16 karakter pada label. Huruf I, L, O, dan U tidak digunakan.");
          return;
        }
        setError("");
        router.push(`/p/${id}`);
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="public-lookup" className="text-xs font-medium text-ink">
          ID Publik atau Tautan QR
        </Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="public-lookup"
            name="publicId"
            required
            className="h-11 flex-1 font-mono"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            aria-describedby={error ? "public-lookup-error" : undefined}
            aria-invalid={Boolean(error)}
          />
          <Button className="h-11 shrink-0 gap-1.5 px-5 text-xs" type="submit">
            <Search aria-hidden className="size-3.5" />
            Telusuri Batch
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" id="public-lookup-error" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
