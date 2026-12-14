import { AlertTriangle, RotateCw } from "lucide-react";

/** Shown wherever live stock failed to load, so an empty list is never mistaken for "nothing to reorder". */
export function StockLoadError({ onRetry, compact = false }: { onRetry: () => void; compact?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center text-center gap-2 ${compact ? "py-6" : "py-16"}`}>
      <AlertTriangle size={20} className="text-danger" />
      <p className="text-sm text-text-primary">Couldn&apos;t load stock levels</p>
      <p className="text-xs text-text-muted">Check your connection, then try again.</p>
      <button
        onClick={onRetry}
        className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 text-xs text-text-primary hover:border-brand-blue hover:text-brand-blue transition-colors"
      >
        <RotateCw size={13} /> Retry
      </button>
    </div>
  );
}
