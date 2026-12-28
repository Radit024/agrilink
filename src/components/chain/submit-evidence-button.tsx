"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChainEvidence } from "./use-chain-evidence";

export function SubmitEvidenceButton({
  transactionReferenceId,
  sent,
}: {
  transactionReferenceId: string;
  sent: boolean;
}) {
  const sendEvidence = useChainEvidence();
  const [pending, setPending] = useState(false);

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await sendEvidence(transactionReferenceId);
        setPending(false);
      }}
      className="h-11 rounded-full px-3.5 text-xs font-medium sm:h-9"
    >
      {pending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : null}
      {sent ? "Periksa Konfirmasi" : "Kirim Bukti"}
    </Button>
  );
}
