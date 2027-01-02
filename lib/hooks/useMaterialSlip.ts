"use client";

import { useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/apiSend";
import { printMaterialSlip } from "@/lib/utils/materialSlipPdf";

/** Prints a quote's material slip with the stock as it is right now; says why if it can't be loaded. */
export function useMaterialSlip() {
  const [loading, setLoading] = useState(false);
  async function print(quoteId: number) {
    if (loading) return;
    setLoading(true);
    try {
      await printMaterialSlip(quoteId);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't prepare the material slip. Please try again."));
    } finally {
      setLoading(false);
    }
  }
  return { print, loading };
}
