import {createRouter as createTanStackRouter} from "@tanstack/react-router";
import {routeTree} from "./routeTree.gen";

if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    try {
      const key = "flatport:preload-reload";
      const last = Number(window.sessionStorage.getItem(key) || "0");
      if (Date.now() - last < 15_000) return;
      window.sessionStorage.setItem(key, String(Date.now()));
    } catch {
      // Ignore storage errors in strict privacy modes
    }
    window.location.reload();
  });
}

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
