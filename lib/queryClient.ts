import { QueryClient } from "@tanstack/react-query";

/**
 * The app's one React Query client. Shared as a module so the Zustand stores can invalidate a query
 * after their own writes (e.g. a customer save that adds an architect to the directory).
 */
export const queryClient = new QueryClient();
