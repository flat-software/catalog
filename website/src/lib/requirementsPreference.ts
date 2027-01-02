import {useCallback, useEffect, useState} from "react";

export type SystemReqPlatform = "x86" | "apple-silicon";

const STORAGE_KEY = "flatport-sysreq-platform";
const CHANGE_EVENT = "flatport-sysreq-platform-change";

/**
 * Inline script injected in <head> before first paint to set `html[data-sysreq-platform]`
 * from saved localStorage or first-visit Apple Silicon hardware detection (macOS or Linux ARM64
 * with an Apple GPU), eliminating any Intel/AMD <-> Apple Silicon flicker on load.
 */
export const SYSREQ_PLATFORM_INIT_SCRIPT = `(function(){try{var k="${STORAGE_KEY}",s=localStorage.getItem(k),p;if(s==="apple-silicon"||s==="x86"){p=s;}else{var r="";try{var c=document.createElement("canvas");var g=c.getContext("webgl2")||c.getContext("webgl");if(g){var e=g.getExtension("WEBGL_debug_renderer_info");r=String((e&&g.getParameter(e.UNMASKED_RENDERER_WEBGL))||g.getParameter(g.RENDERER)||"");}}catch(_){}if(/apple\\s*(m\\d|gpu|g\\d)|asahi|agx/i.test(r)){p="apple-silicon";}else if(/intel|amd|radeon|nvidia|geforce|nouveau|llvmpipe/i.test(r)){p="x86";}else if(/Mac/i.test(navigator.platform||"")||/Macintosh/i.test(navigator.userAgent||"")){p="apple-silicon";}else{p="x86";}}document.documentElement.dataset.sysreqPlatform=p;}catch(e){}})();`;

function detectDefaultPlatform(): SystemReqPlatform {
  if (typeof window === "undefined") return "x86";
  let renderer = "";
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (gl) {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      renderer = String(
        (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || ""
      );
    }
  } catch {
    // Ignore WebGL restrictions.
  }
  if (/apple\s*(m\d|gpu|g\d)|asahi|agx/i.test(renderer)) return "apple-silicon";
  if (/intel|amd|radeon|nvidia|geforce|nouveau|llvmpipe/i.test(renderer)) return "x86";
  if (/Mac/i.test(navigator.platform || "") || /Macintosh/i.test(navigator.userAgent || "")) {
    return "apple-silicon";
  }
  return "x86";
}

function readActivePlatform(): SystemReqPlatform {
  if (typeof window === "undefined") return "x86";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "apple-silicon" || saved === "x86") return saved;
  } catch {
    // Ignore storage errors in private browsing or restricted contexts.
  }
  const attr = document.documentElement.dataset.sysreqPlatform;
  if (attr === "apple-silicon" || attr === "x86") return attr;
  return detectDefaultPlatform();
}

export function useSystemReqPlatform(): [SystemReqPlatform, (next: SystemReqPlatform) => void] {
  const [platform, setPlatformState] = useState<SystemReqPlatform>("x86");

  useEffect(() => {
    const resolved = readActivePlatform();
    document.documentElement.dataset.sysreqPlatform = resolved;
    setPlatformState(resolved);

    const handleSync = () => {
      const next = readActivePlatform();
      document.documentElement.dataset.sysreqPlatform = next;
      setPlatformState(next);
    };

    window.addEventListener(CHANGE_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const setPlatform = useCallback((next: SystemReqPlatform) => {
    document.documentElement.dataset.sysreqPlatform = next;
    setPlatformState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors in private browsing or restricted contexts.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return [platform, setPlatform];
}
