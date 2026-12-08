import { toast } from "sonner";

/**
 * Opens `html` in a new window for printing (the page calls window.print() itself). If the browser blocks
 * the pop-up, says so instead of doing nothing.
 */
export function openPrintWindow(html: string): void {
  const w = window.open("", "_blank");
  if (!w) {
    toast.error("Your browser blocked the print window. Allow pop-ups for this site, then try again.");
    return;
  }
  w.document.write(html);
  w.document.close();
}
