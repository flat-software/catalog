const CHUNK_RELOAD_KEY = "flatport:chunk-reload";
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "";
  return (
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Unable to preload CSS/i.test(message)
  );
}

/**
 * Triggers a single automatic page reload when a stale or mid-deploy JS chunk
 * fails to load, guarded by a short sessionStorage cooldown to avoid loops.
 * Returns `true` if a reload was initiated.
 */
export function tryChunkReload(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    const now = Date.now();
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
    if (raw) {
      const prev = JSON.parse(raw) as {url?: string; at?: number};
      if (
        prev.url === window.location.href &&
        typeof prev.at === "number" &&
        now - prev.at < CHUNK_RELOAD_COOLDOWN_MS
      ) {
        return false;
      }
    }
    window.sessionStorage.setItem(
      CHUNK_RELOAD_KEY,
      JSON.stringify({url: window.location.href, at: now})
    );
  } catch {
    // sessionStorage unavailable (e.g. strict privacy mode) — still reload once via hashless replace
  }
  window.location.reload();
  return true;
}

let listenerRegistered = false;

export function installChunkErrorRecovery(): void {
  if (typeof window === "undefined" || listenerRegistered) {
    return;
  }
  listenerRegistered = true;

  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    tryChunkReload();
  });
}
