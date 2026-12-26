/** Shared SVG defs + axis styling for the dashboard's recharts cards. */

export const AXIS_TEXT = { fill: "#6B7280", fontSize: 12 };
export const AXIS_NUM = { ...AXIS_TEXT, fontFamily: "var(--font-sans), system-ui, sans-serif" };

/** Diagonal stripes — marks "not yet real" values (pipeline, pending, closed). Call inside a chart's <defs>. */
export function hatchPattern(id: string, stripe = "#CBD5E1", bg = "#F1F5F9") {
  return (
    <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="8" height="8" fill={bg} />
      <rect width="3" height="8" fill={stripe} />
    </pattern>
  );
}

/** ₹ axis ticks: 1.5L / 20k / 900. */
export function ChartTooltipBox({ children }: { children: React.ReactNode }) {
  return <div className="glass-pop rounded-xl p-3 text-xs text-text-primary">{children}</div>;
}

export function LegendSwatch({ kind, label }: { kind: "solid" | "hatch"; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
      <span
        className={`w-3 h-3 rounded-[4px] ${kind === "solid" ? "bg-brand-blue" : ""}`}
        style={kind === "hatch" ? { background: "repeating-linear-gradient(45deg, #CBD5E1 0 3px, #F1F5F9 3px 6px)" } : undefined}
      />
      {label}
    </span>
  );
}
