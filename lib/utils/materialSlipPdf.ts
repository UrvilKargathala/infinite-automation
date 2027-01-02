import { toISODate, today } from "@/components/ui/calendar";
import { plural } from "@/lib/utils/plural";
import { printWhenReady } from "@/lib/utils/printWindow";
import { esc, longDate, printCss } from "@/lib/utils/quotePdf";
import type { MaterialSlipData, SlipProduct } from "@/lib/utils/materialSlip";

const LOAD_ERROR = "Couldn't prepare the material slip. Check your connection and try again.";
/** Sections up to this many lines move to the next page whole instead of splitting. */
const KEEP_TOGETHER_MAX = 8;

const css = `
h1{font-size:30pt}
h2{margin:0 0 4pt;font-size:13pt;font-weight:600;letter-spacing:-.01em}
.meta{grid-template-columns:24% 29% 17% 14% 1fr}
.item td{padding:6pt 0 5pt;vertical-align:middle}
.order{font-weight:600}.none{color:#6D6D70}
.box{display:inline-block;width:10pt;height:10pt;border:1px solid #6D6D70;border-radius:2pt;vertical-align:middle;margin-right:1pt}
.sums{margin-top:26pt}.note{margin-top:22pt}
.sign{grid-template-columns:repeat(3,1fr);margin-top:60pt;break-inside:avoid}
.floors{break-before:page;padding-top:12pt}
@media screen{.floors{margin-top:56pt}}
@media screen and (max-width:700px){.meta{grid-template-columns:1fr 1fr}h1{font-size:26pt}td.r,th.r{padding-left:8pt}}`;

const productCell = (p: SlipProduct, extra: string[]) => {
  const sku = p.sku && p.sku.toLowerCase() !== p.name.toLowerCase() ? p.sku : "";
  const sub = [p.brand, sku, ...extra].filter(Boolean).join(" · ");
  return `<td><div class="name">${esc(p.name)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}</td>`;
};

function stockNote(d: MaterialSlipData): string {
  if (d.stockTaken) return "“From stock” is what has already been taken from stock for this order.";
  const now = "“In stock” is what is available now.";
  if (d.status === "Accepted") return `No stock was taken for this order. ${now}`;
  return `Not confirmed yet. ${now} Nothing is held for this order until the quote is accepted.`;
}

/** The slip as printable HTML, in the quotation's style and without any prices. Store list first, then section by section. */
export function materialSlipHtml(d: MaterialSlipData): string {
  const { lines, sections, totals } = d.slip;
  const rows = lines.map((l, i) => `<tr class="item">
    <td class="no">${i + 1}</td>
    ${productCell(l, l.incoming > 0 ? [`${l.incoming} on order from vendors`] : [])}
    <td class="r strong">${l.needed}</td><td class="r soft">${l.stock}</td>
    <td class="r ${l.toOrder > 0 ? "order" : "none"}">${l.toOrder}</td><td class="r"><span class="box"></span></td>
  </tr>`).join("");

  const floors = sections.map((s, si) => `<tbody class="${s.lines.length <= KEEP_TOGETHER_MAX ? "keep" : ""}">
    <tr class="gap"><td colspan="4"></td></tr>
    <tr class="section"><td class="label">${String(si + 1).padStart(2, "0")}</td><td class="title" colspan="3">${esc(s.name || "Untitled Section")}</td></tr>
    ${s.lines.map((l, li) => `<tr class="item"><td class="no">${si + 1}.${li + 1}</td>${productCell(l, l.kits.length ? [`${l.kitQty < l.qty ? `${l.kitQty} in` : "In"} ${l.kits.join(", ")}`] : [])}<td class="r strong">${l.qty}</td><td class="r"><span class="box"></span></td></tr>`).join("")}
  </tbody>`).join("");

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Infinite-Material-Slip-${esc(d.number)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&display=swap" rel="stylesheet">
<style>${printCss(`MATERIAL SLIP ${d.number} · ${d.client.toUpperCase()}`)}${css}</style></head><body>
<div class="top"><div><div class="brand">INFINITE AUTOMATION</div><div class="label tagline">Internal use, not for the customer</div></div><div class="number">${esc(d.number)}</div></div>
<h1>MATERIAL SLIP</h1>
<div class="meta">
  <div><div class="label">Order for</div><div class="v">${esc(d.client)}</div>${d.phone ? `<div class="sub">${esc(d.phone)}</div>` : ""}</div>
  <div><div class="label">Site address</div><div class="v">${esc(d.siteAddress || "Not set")}</div></div>
  <div><div class="label">Date</div><div class="v">${esc(longDate(toISODate(today())))}</div></div>
  <div><div class="label">Status</div><div class="v">${d.status}</div>${d.status === "Accepted" ? "" : `<div class="sub">Not confirmed</div>`}</div>
  <div><div class="label">Prepared by</div><div class="v">${esc(d.preparedBy)}</div></div>
</div>
<h2>Total material</h2>
<table><colgroup><col style="width:5.17%"><col><col style="width:11%"><col style="width:13%"><col style="width:12%"><col style="width:11%"></colgroup>
<thead><tr><th class="label">Sr</th><th class="label">Product</th><th class="label r">Needed</th><th class="label r">${d.stockTaken ? "From stock" : "In stock"}</th><th class="label r">To order</th><th class="label r">Packed</th></tr></thead>
<tbody>${rows}</tbody></table>
<div class="sums">
  <div><span class="soft">Products</span><span class="strong">${lines.length}</span></div>
  <div><span class="soft">Units needed</span><span class="strong">${totals.needed}</span></div>
  <div class="grand"><span class="label">To order</span><b style="font-size:18pt">${totals.toOrder > 0 ? plural(totals.toOrder, "unit") : "Nothing"}</b></div>
</div>
<div class="note">${stockNote(d)}</div>
<div class="sign">${["Prepared by", "Issued by", "Received by"].map((who) => `<div>${who}<div class="label">Name · Date · Signature</div></div>`).join("")}</div>
${sections.length > 1 ? `<div class="floors"><h2>Floor-wise list</h2>
<table><colgroup><col style="width:5.17%"><col><col style="width:12%"><col style="width:12%"></colgroup>
<thead><tr><th class="label">Sr</th><th class="label">Product</th><th class="label r">Qty</th><th class="label r">Done</th></tr></thead>
${floors}</table></div>` : ""}
<script>window.onload=function(){document.fonts.ready.then(function(){window.print()})}<\/script></body></html>`;
}

/** Loads a quote's material slip with the stock as it is now, and prints it. */
export function printMaterialSlip(quoteId: number): Promise<void> {
  return printWhenReady(async () => {
    const res = await fetch(`/api/quotes/${quoteId}/material-slip`).catch(() => { throw new Error(LOAD_ERROR); });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) throw new Error(body?.error ?? LOAD_ERROR);
    return materialSlipHtml(body as MaterialSlipData);
  }, "Preparing the material slip…");
}
