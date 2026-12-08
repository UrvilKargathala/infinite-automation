import Link from "next/link";
import { LayoutGrid } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="glass rounded-3xl px-8 py-10 max-w-md w-full text-center">
        <div className="text-5xl text-brand-blue">404</div>
        <h1 className="mt-3 text-xl text-text-primary">This page could not be found</h1>
        <p className="mt-2 text-sm text-text-secondary">The link may be old, or the page has moved.</p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-blue px-5 py-2.5 text-sm text-white hover:opacity-90 transition-opacity"
        >
          <LayoutGrid size={16} />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
