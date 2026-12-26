import Link from "next/link";
import { type LucideIcon } from "lucide-react";
import { Num } from "@/components/ui/Num";

/** The app's KPI / stat card: white, with a border that firms up on hover when it is clickable. Used by every page's stat row. */
export function StatCard({ label, value, icon: Icon, href, onClick, active, valueClass, footer }: {
  label: string;
  /** A number is wrapped in <Num>; pass a node for anything else. */
  value: React.ReactNode;
  /** Icon tile beside the title. */
  icon?: LucideIcon;
  /** Makes the whole card a link. */
  href?: string;
  /** Makes the whole card a button (e.g. to filter the table below it). */
  onClick?: () => void;
  /** Marks the card as the current filter. */
  active?: boolean;
  /** Tint for the number at rest (e.g. text-success). */
  valueClass?: string;
  footer?: React.ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {Icon && (
            <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-brand-tint text-brand-blue">
              <Icon size={19} strokeWidth={1.75} />
            </span>
          )}
          <span className="text-base leading-snug">{label}</span>
        </div>
      </div>
      <div className={`text-4xl mt-4 ${valueClass ?? ""}`}>
        {typeof value === "number" ? <Num>{value}</Num> : value}
      </div>
      {footer}
    </>
  );

  const cls = "glass rounded-3xl p-5 text-text-primary";
  if (href) return <Link href={href} className={`${cls} lift block`}>{body}</Link>;
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={`${cls} lift w-full text-left ${active ? "ring-2 ring-brand-blue" : ""}`}>
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
}
