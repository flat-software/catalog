import {useCallback, useEffect, useState} from "react";
import {REPO_MANIFEST_URL} from "../data/types";

const STORAGE_KEY = "flatport-install-user-only";
const CHANGE_EVENT = "flatport-install-user-only-change";

function readStoredPreference(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function useUserInstallMode(): [boolean, (next: boolean) => void] {
  const [userOnly, setUserOnlyState] = useState(false);

  useEffect(() => {
    setUserOnlyState(readStoredPreference());

    const handleSync = () => {
      setUserOnlyState(readStoredPreference());
    };

    window.addEventListener(CHANGE_EVENT, handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const setUserOnly = useCallback((next: boolean) => {
    setUserOnlyState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "true" : "false");
    } catch {
      // Ignore storage errors in private browsing or restricted contexts.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return [userOnly, setUserOnly];
}

export function formatFlatpakInstallCommand(
  appIds: string | readonly string[],
  userOnly: boolean,
): string {
  const ids = typeof appIds === "string" ? appIds : appIds.join(" ");
  return userOnly
    ? `flatpak install --user flatport ${ids}`
    : `flatpak install flatport ${ids}`;
}

export function formatFlatpakRemoteAddCommand(userOnly: boolean): string {
  return userOnly
    ? `flatpak remote-add --user --if-not-exists flatport ${REPO_MANIFEST_URL}`
    : `flatpak remote-add --if-not-exists flatport ${REPO_MANIFEST_URL}`;
}
