/** A save the server refused, or that never reached it (`status` 0). `message` is fit to show as it is. */
export class ApiError extends Error {
  constructor(message: string, public status: number, public conflict = false) {
    super(message);
  }
}

export const OFFLINE_MESSAGE = "Couldn't reach the server, so this may not have been saved. Check your connection and try again.";

/** Sends a save and returns the reply. Always throws an ApiError when it didn't work, including a lost connection. */
export async function apiSend<T>(method: "POST" | "PATCH" | "DELETE", url: string, data?: unknown, fallback = "Something went wrong. Please try again."): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, data === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  } catch {
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(body?.error ?? (res.status === 403 ? "You don't have permission to do that" : fallback), res.status, Boolean(body?.conflict));
  }
  // The reply was cut off on its way back.
  if (body === null) throw new ApiError(OFFLINE_MESSAGE, 0);
  return body as T;
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
