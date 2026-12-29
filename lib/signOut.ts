import { toast } from "sonner";

// Signing in and out always loads a fresh page. The app keeps its lists in memory, so moving between pages without a
// reload would leave one person's data on screen for the next.

let leaving = false;

export async function signOut(): Promise<void> {
  leaving = true;
  const ok = await fetch("/api/logout", { method: "POST" }).then((r) => r.ok || r.status === 401).catch(() => false);
  if (ok) return window.location.replace("/login");
  leaving = false;
  toast.error("Couldn't sign you out. Check your connection and try again.");
}

const WATCHED = "__iaWatchesSignIn";

/**
 * Sends the browser to the login page as soon as any API request says the user is no longer signed in (expired after
 * 7 days, deactivated, or signed out in another tab). It wraps `fetch` because requests are made all over the app.
 */
export function watchSignIn(): void {
  if (typeof window === "undefined" || WATCHED in window) return;
  Object.assign(window, { [WATCHED]: true });
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await send(input, init);
    if (res.status === 401 && !leaving) {
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
      if (url.origin === window.location.origin && url.pathname.startsWith("/api/") && url.pathname !== "/api/login") {
        leaving = true;
        window.location.replace("/login?ended=1");
      }
    }
    return res;
  };
}
