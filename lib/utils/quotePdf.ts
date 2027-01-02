import { openPrintWindow } from "@/lib/utils/printWindow";
import { formatCurrency } from "@/lib/utils/currency";
import { calcLineTotal, calcSectionSubtotal, calcQuoteTotal, INSTALL_CHARGE_LABEL } from "@/lib/utils/quote";
import type { Quote, QuoteItem, Product, Customer } from "@/types";

const EMAIL = "info@infiniteautomation.co.in";
const FOOTER = `Infinite Automation · Surat, India · ${EMAIL} · 9099910066 · www.infiniteautomation.com.au`;
/** Sections up to this many lines move to the next page whole instead of splitting. */
const KEEP_TOGETHER_MAX = 6;
/** Sr, Description, Unit price, Qty, Amount. */
const COLS = `<colgroup><col style="width:5.17%"><col><col style="width:16%"><col style="width:8%"><col style="width:17.25%"></colgroup>`;

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** For text inside a CSS content string, which sits in a <style> block. */
const cssText = (s: string) => s.replace(/[\\"<>\n\r]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);

export function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function validity(q: Quote): string {
  const days = Math.round((Date.parse(q.validUntil) - Date.parse(q.date)) / 86_400_000);
  return days > 0 ? `${days} day${days === 1 ? "" : "s"} from date of issue` : `Until ${longDate(q.validUntil)}`;
}

function itemRow(item: QuoteItem, no: string, q: Quote, products: Product[]): string {
  const sku = item.components ? item.kitSku : products.find((p) => p.id === item.productId)?.sku;
  const sub = [
    item.components ? item.description : "",
    sku && sku.toLowerCase() !== item.name.toLowerCase() ? sku : "",
    item.discount > 0 ? `${item.discount}% discount` : "",
  ].filter(Boolean).join(" · ");
  const includes = item.components?.map((c) => `${c.qty}× ${c.name}`).join(" · ");
  return `<tr class="item">
    <td class="no">${no}</td>
    <td${includes ? ` class="has-includes"` : ""}><div class="name">${esc(item.name)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}${includes ? `<div class="sub includes">Includes ${esc(includes)}</div>` : ""}</td>
    <td class="r soft">${formatCurrency(item.price, q.currency)}</td>
    <td class="r soft">${item.qty}</td>
    <td class="r strong">${formatCurrency(calcLineTotal(item.qty, item.price, item.discount), q.currency)}</td>
  </tr>`;
}

/**
 * The quotation's print style, shared with the material slip. `running` is the header from page 2 on.
 * Every size and gap below comes from the approved reference quotation; keep them in pt so print matches it.
 */
export const printCss = (running: string) => `
@page{size:A4;margin:60pt 18mm 24mm;background:#F2F2F0;
  @bottom-left{content:"${FOOTER}";width:88%;padding-top:6pt;text-align:left;font:400 7pt 'Inter Tight',Arial,sans-serif;letter-spacing:.05em;color:#6D6D70;white-space:nowrap}
  @bottom-right{content:counter(page) " / " counter(pages);padding-top:6pt;font:400 7pt 'Inter Tight',Arial,sans-serif;letter-spacing:.06em;color:#6D6D70}
  @top-left{content:"${cssText(running)}";width:75%;padding-bottom:10pt;border-bottom:1px solid #C6C6C6;vertical-align:bottom;text-align:left;font:400 7pt 'Inter Tight',Arial,sans-serif;letter-spacing:.16em;color:#6D6D70}
  @top-right{content:"INFINITE AUTOMATION";width:25%;padding-bottom:10pt;border-bottom:1px solid #C6C6C6;vertical-align:bottom;font:400 7pt 'Inter Tight',Arial,sans-serif;letter-spacing:.16em;color:#6D6D70}}
/* Empty boxes, not "none": they also keep the browser's own date / title header off the page. */
@page{@top-center{content:""}@bottom-center{content:""}}
@page:first{margin-top:40pt;@top-left{content:"";border:0}@top-right{content:"";border:0}}
*{margin:0;padding:0;box-sizing:border-box}
html{background:#F2F2F0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Inter Tight',Arial,sans-serif;font-size:9.6pt;line-height:1.4;font-variant-numeric:tabular-nums;color:#111}
/* Screen only: fills the window; the printed page stays A4. */
@media screen{body{max-width:1240px;margin:0 auto;padding:48px clamp(20px,4vw,56px)}}
.label{font-size:6.6pt;font-weight:500;letter-spacing:.175em;text-transform:uppercase;color:#6D6D70}
.top{display:flex;justify-content:space-between;align-items:center}
.brand{font-size:11pt;font-weight:600;letter-spacing:.24em}.tagline{margin-top:7pt;font-size:6.4pt;font-weight:400;letter-spacing:.19em}
.number{margin-bottom:7pt;font-size:8.4pt;font-weight:500;letter-spacing:.19em;color:#6D6D70;white-space:nowrap}
h1{margin:21pt 0 14pt;font-size:38pt;font-weight:600;line-height:1.2;letter-spacing:-.03em}
.meta{display:grid;grid-template-columns:28.34% 20.03% 20.03% 20.03% 1fr;padding:15pt 0 22.5pt;border-top:1px solid #C6C6C6}
.meta>div{padding-right:8pt}.meta>div:last-child{padding-right:0}.meta .v{margin-top:7pt;font-size:9.4pt;font-weight:500;overflow-wrap:anywhere}.meta .sub{margin-top:3pt;font-size:8.6pt}
.soft,.sub{color:#6D6D70}.sub{margin-top:4.5pt;font-size:8.4pt;line-height:1.25;overflow-wrap:anywhere}
.includes{margin-top:5pt;font-size:8pt}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
th{padding:6pt 0 8.5pt;border-bottom:1px solid #C6C6C6;text-align:left}
td{padding:7.5pt 0 1.5pt;vertical-align:top}
.r{text-align:right;white-space:nowrap}
tr{break-inside:avoid}.keep{break-inside:avoid}
.gap td{height:18pt;padding:0}.gap,.section{break-after:avoid}
.section td{padding:0 0 3pt;vertical-align:baseline}.section .label{font-size:7pt}
.section .title{padding-left:2pt;font-size:8.6pt;font-weight:600;letter-spacing:.2em;text-transform:uppercase}
.item td{border-bottom:1px solid #D9D9D8}.item .has-includes{padding-bottom:10pt}
.no{padding-left:1pt;font-size:7.4pt;color:#6D6D70}
.name{padding-left:1pt;font-size:10.2pt;font-weight:500;letter-spacing:-.01em;text-wrap:pretty;overflow-wrap:anywhere}.sub{padding-left:1pt}.meta .sub{padding-left:0}
.strong{font-weight:600}td.strong{padding-left:9pt}
.total{break-before:avoid}.total td{padding-top:6pt}
.total div{display:flex;justify-content:flex-end;align-items:baseline;gap:17pt}
.sums{width:48.26%;margin:44pt 0 0 auto;break-inside:avoid}
.sums div{display:flex;justify-content:space-between;align-items:baseline;padding:4.9pt 0}
.sums .soft{font-size:9pt}
.sums .grand{margin-top:7pt;padding-top:14pt;border-top:1px solid #C6C6C6}
.sums .grand .label{font-size:7.4pt;font-weight:400;white-space:nowrap;padding-right:14pt}
.sums .grand b{font-weight:600;line-height:1.2;letter-spacing:-.02em;white-space:nowrap}
.terms{margin-top:47pt;padding-top:15pt;border-top:1px solid #C6C6C6;break-inside:avoid}
.terms .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:20.2pt;font-size:8.6pt;line-height:13.5pt}
.terms .grid .label{margin-bottom:5.5pt;line-height:1.4}
.note{margin-top:17pt;font-size:8pt;color:#6D6D70}
.accept{margin-top:68pt;break-inside:avoid}.accept .soft{margin-top:6pt;font-size:8.8pt}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:17.2pt;margin-top:24pt;font-size:8.6pt;font-weight:500}
.sign>div{border-top:1px solid #C6C6C6;padding-top:8pt}.sign .label{margin-top:4pt;font-weight:400}
@media screen and (max-width:700px){.meta{grid-template-columns:1fr 1fr;row-gap:14pt}.terms .grid{grid-template-columns:1fr 1fr}.sums{width:100%}h1{font-size:28pt}}`;

/** Opens the quotation as printable HTML and triggers window.print(). No PDF library — matches the app's locked print-based export approach. */
export function printQuote(quote: Quote, products: Product[], customers: Customer[]): void {
  const customer = quote.customerId ? customers.find((c) => c.id === quote.customerId) : undefined;
  openPrintWindow(quoteHtml(quote, products, customer));
}

/** Plain grey page laid out like the reference quotation, with no logo: running header, page numbers, terms, acceptance. */
export function quoteHtml(q: Quote, products: Product[], customer: Customer | undefined): string {
  const t = calcQuoteTotal(q);
  const grand = formatCurrency(t.grandTotal, q.currency);
  const discounted = q.sections.some((s) => s.items.some((i) => i.discount > 0));
  const contact = [customer?.phone, customer?.email].filter((v): v is string => !!v);

  const sections = q.sections.map((sec, si) => `<tbody class="${sec.items.length <= KEEP_TOGETHER_MAX ? "keep" : ""}">
    <tr class="gap"><td colspan="5"></td></tr>
    <tr class="section"><td class="label">${String(si + 1).padStart(2, "0")}</td><td class="title" colspan="4">${esc(sec.name || "Untitled Section")}</td></tr>
    ${sec.items.map((item, ii) => itemRow(item, `${si + 1}.${ii + 1}`, q, products)).join("")}
    <tr class="total"><td colspan="5" class="r"><div><span class="label">Section total</span><span class="strong">${formatCurrency(calcSectionSubtotal(sec), q.currency)}</span></div></td></tr>
  </tbody>`).join("");

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Infinite-Quotation-${esc(q.number)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&display=swap" rel="stylesheet">
<style>${printCss(`QUOTATION ${q.number} · ${q.client.toUpperCase()}`)}</style></head><body>
<div class="top"><div><div class="brand">INFINITE AUTOMATION</div><div class="label tagline">Simple, reliable and affordable</div></div><div class="number">${esc(q.number)}</div></div>
<h1>QUOTATION</h1>
<div class="meta">
  <div><div class="label">Prepared for</div><div class="v">${esc(customer?.name || q.client)}</div>${contact.map((c) => `<div class="sub">${esc(c)}</div>`).join("")}</div>
  <div><div class="label">Issued</div><div class="v">${esc(longDate(q.date))}</div></div>
  <div><div class="label">Valid until</div><div class="v">${esc(longDate(q.validUntil))}</div></div>
  <div><div class="label">Currency</div><div class="v">${q.currency}</div></div>
  <div><div class="label">Status</div><div class="v">${q.status}</div></div>
</div>
<table>${COLS}
<thead><tr><th class="label">Sr</th><th class="label">Description</th><th class="label r">Unit price</th><th class="label r">Qty</th><th class="label r">Amount</th></tr></thead>
${sections}</table>
<div class="sums">
  <div><span class="soft">Subtotal</span><span class="strong">${formatCurrency(t.subtotal, q.currency)}</span></div>
  ${t.taxRate > 0 ? `<div><span class="soft">${t.taxLabel} (${Math.round(t.taxRate * 100)}%)</span><span class="strong">${formatCurrency(t.tax, q.currency)}</span></div>` : ""}
  ${t.installCharge > 0 ? `<div><span class="soft">${INSTALL_CHARGE_LABEL}</span><span class="strong">${formatCurrency(t.installCharge, q.currency)}</span></div>` : ""}
  <div class="grand"><span class="label">Grand total</span><b style="font-size:${grand.length > 16 ? 15 : grand.length > 12 ? 20 : 24}pt">${grand}</b></div>
</div>
<div class="terms"><div class="grid">
  <div><div class="label">Validity</div>${esc(validity(q))}</div>
  <div><div class="label">Payment</div>50% advance<br>50% on delivery</div>
  <div><div class="label">Delivery</div>2–3 weeks<br>from confirmed order</div>
  <div><div class="label">Currency</div>All prices in ${q.currency}</div>
</div><div class="note">${discounted ? "Discounts shown are already included in the amounts." : "No discounts applied on any line item."}</div></div>
<div class="accept"><div class="label">Acceptance</div><div class="soft">To confirm this quotation, sign below and return a copy to ${EMAIL}.</div>
  <div class="sign"><div>Authorized Signatory — Infinite Automation<div class="label">Name · Date · Seal</div></div><div>Client Acceptance<div class="label">Name · Date · Signature</div></div></div>
</div>
<script>window.onload=function(){document.fonts.ready.then(function(){window.print()})}<\/script></body></html>`;
}
