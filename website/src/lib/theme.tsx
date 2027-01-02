import {createContext, type FC, type ReactNode, useContext, useEffect, useState} from "react";
import {flushSync} from "react-dom";

export type ThemeMode = "system" | "light" | "dark";

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
  cycle: (originEl?: HTMLElement | null) => void;
}

const STORAGE_KEY = "flatport-theme";

const ThemeContext = createContext<ThemeContextValue>({
  mode: "system",
  resolved: "light",
  setMode: () => {},
  cycle: () => {},
});

/** Inline script injected in <head> to avoid light/dark flash on first paint. */
export const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("${STORAGE_KEY}");var d=s==="dark"||(s!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export const ThemeProvider: FC<{children: ReactNode}> = ({children}) => {
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">("light");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setSystemTheme(getSystemTheme());
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark" || saved === "system") {
        setModeState(saved);
      }
    } catch {
      // ignore storage errors
    }
    setHydrated(true);

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolved: "light" | "dark" = mode === "system" ? systemTheme : mode;

  useEffect(() => {
    if (!hydrated) return;
    document.documentElement.classList.toggle("dark", resolved === "dark");
    document.documentElement.style.colorScheme = resolved;
  }, [hydrated, resolved]);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const cycle = (originEl?: HTMLElement | null) => {
    const next: ThemeMode =
      mode === "system" ? (resolved === "dark" ? "light" : "dark") : mode === "dark" ? "light" : "dark";

    const root = document.documentElement;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startViewTransition =
      typeof document.startViewTransition === "function"
        ? document.startViewTransition.bind(document)
        : null;

    if (!startViewTransition || prefersReducedMotion) {
      setMode(next);
      return;
    }

    if (originEl) {
      const rect = originEl.getBoundingClientRect();
      root.style.setProperty("--theme-transition-x", `${rect.left + rect.width / 2}px`);
      root.style.setProperty("--theme-transition-y", `${rect.top + rect.height / 2}px`);
    } else {
      root.style.setProperty("--theme-transition-x", "50vw");
      root.style.setProperty("--theme-transition-y", "0px");
    }

    root.classList.add("theme-transition");
    const transition = startViewTransition(() => {
      root.classList.toggle("dark", next === "dark");
      flushSync(() => {
        setMode(next);
      });
    });

    void transition.finished.finally(() => {
      root.classList.remove("theme-transition");
    });
  };

  return (
    <ThemeContext.Provider value={{mode, resolved, setMode, cycle}}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  return useContext(ThemeContext);
}
