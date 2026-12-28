"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintReportButton() {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => window.print()}
      className="h-10 gap-1.5 rounded-full px-4 text-xs font-medium print:hidden"
    >
      <Printer aria-hidden className="size-3.5" />
      <span>Cetak</span>
    </Button>
  );
}
