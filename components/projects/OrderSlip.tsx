"use client";

import { displayDate } from "@/components/ui/calendar";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Num } from "@/components/ui/Num";
import { Skeleton } from "@/components/ui/Skeleton";
import type { SlipLine } from "@/lib/inventoryDb";
import type { Project } from "@/types";

interface SlipData { project: Project; quoteNumber: string | null; lines: SlipLine[] }

async function fetchSlip(id: number): Promise<SlipData> {
  const res = await fetch(`/api/projects/${id}/order-slip`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? "Couldn't load the order slip");
  return body;
}

const card = "glass rounded-3xl p-4 sm:p-6 print:bg-none print:border-0 print:shadow-none print:p-0 print:mb-6";
const th = "py-2 pr-4 font-normal text-left";

function ProductCell({ line }: { line: SlipLine }) {
  return (
    <td className="py-3 pr-4">
      <div className="text-text-primary">{line.name}</div>
      <div className="text-xs text-text-muted">{line.brand}{line.sku ? ` · ${line.sku}` : ""}</div>
    </td>
  );
}

/** Internal packing slip for a confirmed project: what was taken from stock, what is still waiting for it. */
export function OrderSlip({ projectId }: { projectId: number }) {
  const { data, isLoading, error } = useQuery({ queryKey: ["order-slip", projectId], queryFn: () => fetchSlip(projectId) });

  if (isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 w-full" /><Skeleton className="h-48 w-full" /></div>;
  if (error || !data) return <div className="text-center text-danger py-16">{error instanceof Error ? error.message : "Couldn't load the order slip"}</div>;

  const { project, quoteNumber, lines } = data;
  const taken = lines.filter((l) => l.shippedQty > 0);
  const waiting = lines.filter((l) => l.status === "Reserved");
  const totalTaken = taken.reduce((s, l) => s + l.shippedQty, 0);
  const totalWaiting = waiting.reduce((s, l) => s + l.qty - l.shippedQty, 0);

  return (
    <div className="max-w-5xl mx-auto">
      <Link href="/crm" className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text-primary print:hidden">
        <ArrowLeft size={16} /> CRM
      </Link>

      {/* Print sits on the title row: the top row's right side is under the floating header (clock, bell, avatar). */}
      <div className="mt-4 mb-6 flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-3xl font-medium text-text-primary">Order slip</h1>
          <p className="text-sm text-text-secondary mt-1">Internal fulfilment sheet — not for the customer.</p>
        </div>
        <Button variant="secondary" icon={Printer} onClick={() => window.print()} className="print:hidden">Print</Button>
      </div>

      <div className={`${card} mb-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm`}>
        <div><div className="text-xs text-text-muted">Customer</div><div className="text-text-primary">{project.customerName}</div></div>
        <div><div className="text-xs text-text-muted">Site</div><div className="text-text-primary">{project.siteAddress || "—"}</div></div>
        <div><div className="text-xs text-text-muted">Quote</div><div className="text-text-primary">{quoteNumber ?? "—"}</div></div>
        <div><div className="text-xs text-text-muted">Confirmed</div><div className="text-text-primary">{displayDate(project.confirmedAt) || "Not yet"}</div></div>
      </div>

      {!project.confirmedAt ? (
        <div className={`${card} text-center text-text-muted text-sm py-12`}>
          This project isn&apos;t confirmed yet. Accept its quote, or confirm it from the CRM panel, to take its products from stock.
        </div>
      ) : (
        <>
          <div className={`${card} mb-4`}>
            <h2 className="text-lg text-text-primary">Taken from stock <span className="text-sm text-text-muted">· <Num>{totalTaken}</Num> {totalTaken === 1 ? "unit" : "units"}</span></h2>
            {taken.length === 0 ? (
              <div className="text-center text-text-muted text-sm py-8">Nothing has been taken from stock yet</div>
            ) : (
              <table className="w-full text-sm mt-4">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-text-muted border-b border-border/60">
                    <th className={th}>Product</th><th className={th}>Ordered</th><th className={th}>From stock</th>
                    <th className={`${th} hidden print:table-cell`}>Packed ✓</th>
                  </tr>
                </thead>
                <tbody>
                  {taken.map((l) => (
                    <tr key={l.allocationId} className="border-b border-border/40 last:border-0">
                      <ProductCell line={l} />
                      <td className="py-3 pr-4"><Num>{l.qty}</Num></td>
                      <td className="py-3 pr-4"><Num className="text-success">{l.shippedQty}</Num></td>
                      <td className="py-3 pr-4 hidden print:table-cell">☐</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className={card}>
            <h2 className="text-lg text-text-primary">Waiting for stock <span className="text-sm text-text-muted">· <Num>{totalWaiting}</Num> {totalWaiting === 1 ? "unit" : "units"}</span></h2>
            {waiting.length === 0 ? (
              <div className="text-center text-text-muted text-sm py-8">Nothing waiting for stock</div>
            ) : (
              <table className="w-full text-sm mt-4">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-text-muted border-b border-border/60">
                    <th className={th}>Product</th><th className={th}>Ordered</th><th className={th}>Waiting</th>
                  </tr>
                </thead>
                <tbody>
                  {waiting.map((l) => (
                    <tr key={l.allocationId} className="border-b border-border/40 last:border-0">
                      <ProductCell line={l} />
                      <td className="py-3 pr-4"><Num>{l.qty}</Num></td>
                      <td className="py-3 pr-4"><Num className="text-warning">{l.qty - l.shippedQty}</Num></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
