import { Num } from "@/components/ui/Num";
import type { NamedStockWarnings } from "@/lib/hooks/useQuoteStockWarnings";

/** Red box for products the quote is short of, orange for ones it leaves under their minimum. Never blocks anything. */
export function StockWarnings({ warnings, className = "" }: { warnings: NamedStockWarnings; className?: string }) {
  const { short, belowMinimum } = warnings;
  if (short.length === 0 && belowMinimum.length === 0) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      {short.length > 0 && (
        <div className="rounded-xl bg-danger/10 px-3 py-3 text-sm text-text-primary">
          Not enough stock for this quote:
          {short.map((s) => (
            <div key={s.productId} className="mt-1 text-xs text-text-secondary">{s.name}: need <Num>{s.need}</Num>, <Num>{s.available}</Num> available</div>
          ))}
        </div>
      )}
      {belowMinimum.length > 0 && (
        <div className="rounded-xl bg-warning/10 px-3 py-3 text-sm text-text-primary">
          Will go below the minimum level:
          {belowMinimum.map((s) => (
            <div key={s.productId} className="mt-1 text-xs text-text-secondary">{s.name}: <Num>{s.left}</Num> left after this quote, minimum is <Num>{s.minBuffer}</Num></div>
          ))}
        </div>
      )}
    </div>
  );
}
