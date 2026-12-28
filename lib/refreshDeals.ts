import { queryClient } from "@/lib/queryClient";
import { STOCK_QUERY_KEY } from "@/lib/hooks/useStock";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useQuoteStore } from "@/lib/store/useQuoteStore";

/**
 * Accepting, un-accepting or cancelling a deal changes stock, its quote and its CRM record together, so reload all three.
 * Runs in the background after the save, so callers don't wait for it. If a list changes while it loads (another
 * save), it loads again rather than put the older copy back.
 */
export async function refreshDeals(retries = 2): Promise<void> {
  queryClient.invalidateQueries({ queryKey: STOCK_QUERY_KEY });
  queryClient.invalidateQueries({ queryKey: ["order-slip"] });
  queryClient.invalidateQueries({ queryKey: ["project-history"] });
  const quotesBefore = useQuoteStore.getState().quotes;
  const projectsBefore = useProjectStore.getState().projects;
  const load = async (url: string) => { const r = await fetch(url); return r.ok ? r.json() : null; };
  const [quotes, projects] = await Promise.all([load("/api/quotes"), load("/api/projects")]).catch(() => [null, null]);
  const changed = useQuoteStore.getState().quotes !== quotesBefore || useProjectStore.getState().projects !== projectsBefore;
  if (changed && retries > 0) return refreshDeals(retries - 1);
  if (quotes) useQuoteStore.getState().setAll(quotes);
  if (projects) useProjectStore.getState().setAll(projects);
}
