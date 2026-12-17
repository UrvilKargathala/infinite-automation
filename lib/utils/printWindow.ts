/**
 * Opens `html` in a new window for printing (the page calls window.print() itself). If the browser blocks the
 * pop-up (pop-ups off for the site, or a strict blocker), prints from a hidden frame on this page instead, so
 * the print dialog still opens and the user doesn't have to change browser settings.
 */
export function openPrintWindow(html: string): void {
  const w = window.open("", "_blank");
  if (w) {
    w.document.write(html);
    w.document.close();
    return;
  }
  printInFrame(html);
}

function printInFrame(html: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const remove = () => frame.remove();
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) return remove();
  win.addEventListener("afterprint", () => setTimeout(remove, 500));
  setTimeout(remove, 120_000);
  // The page's own window.onload → window.print() now prints this frame.
  doc.open();
  doc.write(html);
  doc.close();
}
