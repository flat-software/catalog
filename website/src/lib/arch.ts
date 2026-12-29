import {useEffect, useState} from "react";

interface NavigatorUAData {
  getHighEntropyValues?: (hints: string[]) => Promise<{architecture?: string}>;
}

const ARM_UA_RE = /\b(aarch64|arm64|armv[789])\b/i;

function detectArmSync(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  const platform = navigator.platform ?? "";
  const ua = navigator.userAgent ?? "";
  return ARM_UA_RE.test(platform) || ARM_UA_RE.test(ua);
}

/**
 * Detects whether the visitor's browser is running on an ARM device.
 * Defaults to `false` during SSR and initial hydration to avoid mismatches,
 * then checks UA Client Hints (`architecture === "arm"`) with a platform/UA fallback.
 */
export function useIsArmClient(): boolean {
  const [isArm, setIsArm] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (detectArmSync()) {
      setIsArm(true);
      return;
    }

    const uaData = (navigator as Navigator & {userAgentData?: NavigatorUAData}).userAgentData;
    if (!uaData?.getHighEntropyValues) {
      return;
    }

    uaData
      .getHighEntropyValues(["architecture"])
      .then((values) => {
        if (!cancelled && typeof values.architecture === "string") {
          if (values.architecture.toLowerCase().includes("arm")) {
            setIsArm(true);
          }
        }
      })
      .catch(() => {
        // Ignore browsers that reject high-entropy hints
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return isArm;
}
