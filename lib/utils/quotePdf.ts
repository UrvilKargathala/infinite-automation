import { openPrintWindow } from "@/lib/utils/printWindow";
import { formatCurrency } from "@/lib/utils/currency";
import { calcLineTotal, calcSectionSubtotal, calcQuoteTotal } from "@/lib/utils/quote";
import type { Quote, QuoteItem, Product, Customer } from "@/types";

const EMAIL = "info@infiniteautomation.com.au";
const FOOTER = `Infinite Automation · Melbourne, Australia · ${EMAIL} · 03 9069 2089 · www.infiniteautomation.com.au`;
/** Sections up to this many lines move to the next page whole instead of splitting. */
const KEEP_TOGETHER_MAX = 6;
/** The logo's blue, and a light tint of it for the section bars. */
const BLUE = "#1C5FCC";
const TINT = "#E1E9F6";
/** Shared by the summary and the item table so their columns line up. */
const COLS = `<colgroup><col style="width:7%"><col><col style="width:15%"><col style="width:8%"><col style="width:18%"></colgroup>`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** For text inside a CSS content string, which sits in a <style> block. */
const cssText = (s: string) => s.replace(/[\\"<>\n\r]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);

function longDate(iso: string): string {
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
    <td><div class="name">${esc(item.name)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ""}${includes ? `<div class="sub">Includes ${esc(includes)}</div>` : ""}</td>
    <td class="r soft">${formatCurrency(item.price, q.currency)}</td>
    <td class="r soft">${item.qty}</td>
    <td class="r strong">${formatCurrency(calcLineTotal(item.qty, item.price, item.discount), q.currency)}</td>
  </tr>`;
}

const css = (q: Quote) => `
@page{size:A4;margin:22mm 18mm 24mm;background:#F2F2F0;
  @bottom-left{content:"${FOOTER}";width:88%;text-align:left;font:400 7.5pt 'Inter Tight',Arial,sans-serif;color:#77777A;white-space:nowrap}
  @bottom-right{content:counter(page) " / " counter(pages);font:400 7.5pt 'Inter Tight',Arial,sans-serif;color:#77777A}
  @top-left{content:"QUOTATION ${cssText(q.number)}  ·  ${cssText(q.client.toUpperCase())}";width:70%;text-align:left;font:500 7.5pt 'Inter Tight',Arial,sans-serif;letter-spacing:.12em;color:#77777A}
  @top-right{content:"INFINITE AUTOMATION";font:500 7.5pt 'Inter Tight',Arial,sans-serif;letter-spacing:.12em;color:#77777A}}
/* Empty boxes, not "none": they also keep the browser's own date / title header off the page. */
@page{@top-center{content:""}@bottom-center{content:""}}
@page:first{margin-top:15mm;@top-left{content:""}@top-right{content:""}}
*{margin:0;padding:0;box-sizing:border-box}
html{background:#F2F2F0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Inter Tight',Arial,sans-serif;font-size:9.75pt;line-height:1.4;color:#111}
/* Screen only: fills the window; the printed page stays A4. */
@media screen{body{max-width:1240px;margin:0 auto;padding:48px clamp(20px,4vw,56px)}}
.label{font-size:7pt;font-weight:500;letter-spacing:.14em;text-transform:uppercase;color:#77777A}
.top{display:flex;justify-content:space-between;align-items:center}
.lockup{display:flex;align-items:center;gap:14px}.lockup img{width:64px;height:64px;object-fit:contain}
.ref{display:grid;grid-template-columns:auto auto;gap:4px 16px;align-items:baseline;text-align:right}.ref b{font-weight:500}
.brand{font-size:13pt;font-weight:600;letter-spacing:.2em}
.ref .number{grid-column:1/-1;font-size:12pt;font-weight:600;letter-spacing:.04em;color:${BLUE}}
h1{margin:24px 0 22px;font-size:39pt;font-weight:600;line-height:1.1;letter-spacing:-.03em}
.meta{display:grid;grid-template-columns:1fr 23% 18%;padding:18px 0 24px;border-top:2.5px solid ${BLUE}}
.meta>div+div{text-align:right}.meta .v{margin-top:6px;font-weight:500;overflow-wrap:anywhere}
.soft,.sub{color:#77777A}.sub{margin-top:2px;font-size:8.5pt;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
th{padding:8px 0 12px;border-bottom:1.5px solid #C6C6C6;text-align:left}
td{padding:7px 0 5px;vertical-align:top}
.summary{margin-bottom:24px;break-inside:avoid}.summary td{padding:6px 0 5px;border-bottom:1px solid #D9D9D8}
.summary td:first-child{padding-left:10px;font-weight:600;color:${BLUE}}
.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
tr{break-inside:avoid}.keep{break-inside:avoid}
.gap td{height:16px;padding:0}.gap,.section{break-after:avoid}.section td{padding:8px 0 7px;vertical-align:middle;background:${TINT}}
.section td:first-child{padding-left:10px;border-radius:5px 0 0 5px;font-weight:600;color:${BLUE}}.section td.title{padding-right:10px;border-radius:0 5px 5px 0}
.section .title{font-weight:600;font-size:9.25pt;letter-spacing:.16em;text-transform:uppercase}
.item td{border-bottom:1px solid #D9D9D8}.no{font-size:8pt;color:#77777A;padding:8px 0 0 10px}
.name{font-weight:500;text-wrap:pretty;overflow-wrap:anywhere}.strong{font-weight:600}
.total{break-before:avoid}.total td{padding-top:9px}.total .label{padding-top:12px}
td.strong{padding-left:12px}
.sums{width:54%;margin:32px 0 0 auto;break-inside:avoid}
.sums div{display:flex;justify-content:space-between;align-items:baseline;padding:7px 0}
.sums div:not(.grand){padding-left:16px;padding-right:16px}
.sums .grand{align-items:center;margin-top:8px;padding:12px 16px;border-radius:8px;background:${BLUE};color:#fff}
.sums .grand .label{white-space:nowrap;padding-right:14px;color:#fff}
.sums .grand b{font-weight:600;line-height:1.15;letter-spacing:-.02em;white-space:nowrap}
.terms{margin-top:36px;padding-top:20px;border-top:1.5px solid #C6C6C6;break-inside:avoid}
.terms .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;font-size:9pt}
.terms .grid .label,.accept .label{margin-bottom:7px}
.note{margin-top:20px;font-size:8.5pt;color:#77777A}
.accept{margin-top:52px;break-inside:avoid}
.sign{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:56px;font-size:9pt;font-weight:500}
.sign>div{border-top:1.5px solid #C6C6C6;padding-top:10px}.sign .label{margin-top:5px}`;

/** Opens the quotation as printable HTML and triggers window.print(). No PDF library — matches the app's locked print-based export approach. */
export function printQuote(quote: Quote, products: Product[], customers: Customer[]): void {
  const customer = quote.customerId ? customers.find((c) => c.id === quote.customerId) : undefined;
  openPrintWindow(quoteHtml(quote, products, customer));
}

/** Minimal grey page with the logo, running header, page numbers, terms and an acceptance block. */
export function quoteHtml(q: Quote, products: Product[], customer: Customer | undefined): string {
  const t = calcQuoteTotal(q);
  const grand = formatCurrency(t.grandTotal, q.currency);
  const discounted = q.sections.some((s) => s.items.some((i) => i.discount > 0));
  const contact = [customer?.phone, customer?.email].filter((v): v is string => !!v);

  const sections = q.sections.map((sec, si) => `<tbody class="${sec.items.length <= KEEP_TOGETHER_MAX ? "keep" : ""}">
    <tr class="gap"><td colspan="5"></td></tr>
    <tr class="section"><td class="label">${String(si + 1).padStart(2, "0")}</td><td class="title" colspan="4">${esc(sec.name || "Untitled Section")}</td></tr>
    ${sec.items.map((item, ii) => itemRow(item, `${si + 1}.${ii + 1}`, q, products)).join("")}
    <tr class="total"><td colspan="4" class="r label">Section total</td><td class="r strong">${formatCurrency(calcSectionSubtotal(sec), q.currency)}</td></tr>
  </tbody>`).join("");

  // One section is the whole quote, so a summary would only repeat its total.
  const summary = q.sections.length > 1 ? `<div class="summary"><div class="label" style="margin-bottom:6px">Project summary</div><table>${COLS}${q.sections.map((sec, si) => `<tr>
    <td>${String(si + 1).padStart(2, "0")}</td><td class="name">${esc(sec.name || "Untitled Section")}</td>
    <td class="r soft" colspan="2">${sec.items.length} item${sec.items.length === 1 ? "" : "s"}</td><td class="r strong">${formatCurrency(calcSectionSubtotal(sec), q.currency)}</td></tr>`).join("")}</table></div>` : "";

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Infinite-Quotation-${esc(q.number)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&display=swap" rel="stylesheet">
<style>${css(q)}</style></head><body>
<div class="top"><div class="lockup"><img src="${window.location.origin}/logo.png" alt=""><div><div class="brand">INFINITE AUTOMATION</div><div class="label" style="margin-top:4px">Simple, reliable and affordable</div></div></div><div class="ref"><div class="number">${esc(q.number)}</div>
  <span class="label">Issued</span><b>${esc(longDate(q.date))}</b>
  <span class="label">Valid until</span><b>${esc(longDate(q.validUntil))}</b></div></div>
<h1>QUOTATION</h1>
<div class="meta">
  <div><div class="label">Prepared for</div><div class="v">${esc(customer?.name || q.client)}</div>${contact.map((c) => `<div class="sub">${esc(c)}</div>`).join("")}</div>
  <div><div class="label">Currency</div><div class="v">${q.currency}</div></div>
  <div><div class="label">Status</div><div class="v">${q.status}</div></div>
</div>
${summary}
<table>${COLS}
<thead><tr><th class="label" style="padding-left:10px">Sr</th><th class="label">Description</th><th class="label r">Unit price</th><th class="label r">Qty</th><th class="label r">Amount</th></tr></thead>
${sections}</table>
<div class="sums">
  <div><span class="soft">Subtotal</span><span class="strong">${formatCurrency(t.subtotal, q.currency)}</span></div>
  ${t.taxRate > 0 ? `<div><span class="soft">${t.taxLabel} (${Math.round(t.taxRate * 100)}%)</span><span class="strong">${formatCurrency(t.tax, q.currency)}</span></div>` : ""}
  <div class="grand"><span class="label">Grand total</span><b style="font-size:${grand.length > 16 ? 15 : grand.length > 12 ? 20 : 26}pt">${grand}</b></div>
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
