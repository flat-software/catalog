import {i18n, type MessageDescriptor, type Messages} from "@lingui/core";
import {msg} from "@lingui/core/macro";
import {I18nProvider} from "@lingui/react";
import {
  createContext,
  type FC,
  type ReactNode,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import type {AppProvenance, TierBadgeId} from "../data/types";
import {messages as enMessages} from "../locales/en/messages.po";

export const SUPPORTED_LOCALES = ["en", "fr", "de", "es", "ja", "ko", "zh-Hans"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  de: "Deutsch",
  es: "Español",
  ja: "日本語",
  ko: "한국어",
  "zh-Hans": "中文",
};

export const LOCALE_SHORT: Record<Locale, string> = {
  en: "EN",
  fr: "FR",
  de: "DE",
  es: "ES",
  ja: "JA",
  ko: "KO",
  "zh-Hans": "中文",
};

export const TIER_LABELS: Record<TierBadgeId, MessageDescriptor> = {
  gold: msg`Gold`,
  silver: msg`Silver`,
  compatible: msg`Compatible`,
  pending: msg`Pending`,
};

export const TIER_SUMMARIES: Record<TierBadgeId, MessageDescriptor> = {
  gold: msg`Works seamlessly out of the box with our strongest privacy protection.`,
  silver: msg`Runs natively on modern displays, with reviewed access to specific folders, hardware, or developer tools.`,
  compatible: msg`Tested and works reliably using compatibility mode.`,
  pending: msg`Newly packaged; awaiting hands-on verification.`,
};

export const CATEGORY_LABELS: Record<string, MessageDescriptor> = {
  "Media & Audio": msg`Media & Audio`,
  "Design & Photo": msg`Design & Photo`,
  "Developer Tools": msg`Developer Tools`,
  Productivity: msg`Productivity`,
  "Internet & Mail": msg`Internet & Mail`,
  Communication: msg`Communication`,
  Utilities: msg`Utilities`,
  "Reading & Notes": msg`Reading & Notes`,
  Games: msg`Games`,
  "Desktop Apps": msg`Desktop Apps`,
};

export const DISCLOSURE_DETAILS: Record<
  string,
  {title: MessageDescriptor; reason: MessageDescriptor}
> = {
  "secret-service-keyring": {
    title: msg`Shared System Keychain`,
    reason: msg`Uses the shared desktop keychain rather than isolated per-app encrypted storage.`,
  },
  "documents-folder-access": {
    title: msg`Documents Folder`,
    reason: msg`Has ongoing read and write access to your Documents folder instead of asking file by file.`,
  },
  "pictures-folder-access": {
    title: msg`Pictures Folder`,
    reason: msg`Has ongoing read and write access to your Pictures folder instead of asking file by file.`,
  },
  "videos-folder-access": {
    title: msg`Videos Folder`,
    reason: msg`Has ongoing read and write access to your Videos folder instead of asking file by file.`,
  },
  "music-folder-access": {
    title: msg`Music Folder`,
    reason: msg`Has ongoing access to your Music folder to scan and play your local library without prompting for each file.`,
  },
  "media-folders-access": {
    title: msg`Media Folders`,
    reason: msg`Has ongoing access to your Documents, Pictures, Videos, and Music folders instead of asking file by file.`,
  },
  "direct-camera-v4l2": {
    title: msg`Webcam Access`,
    reason: msg`Allows direct webcam access for video calls and camera capture until the app supports the standard system camera prompt.`,
  },
  "usb-license-dongle": {
    title: msg`USB License Dongle`,
    reason: msg`Detects your physical hardware license key connected over USB to unlock pro features.`,
  },
  "xwayland-required": {
    title: msg`Compatibility Display Mode`,
    reason: msg`Runs using legacy display compatibility (XWayland) while full support for modern Linux displays is still in progress.`,
  },
  "proprietary-extra-data": {
    title: msg`Verified Vendor Download`,
    reason: msg`Downloads the official app from its developer during install and checks its digital fingerprint to verify it hasn't been altered.`,
  },
  "gpu-hardware-access": {
    title: msg`GPU Hardware Access`,
    reason: msg`Uses your graphics card directly for hardware-accelerated graphics, video, or local AI tasks.`,
  },
  "host-command-access": {
    title: msg`Developer Command Access`,
    reason: msg`Can run commands and developer tools outside its sandbox—such as local compilers, Git, or terminals.`,
  },
};

export const PROVENANCE_LABELS: Record<AppProvenance, MessageDescriptor> = {
  source: msg`Built from source`,
  repackaged: msg`Repackaged upstream`,
  "extra-data": msg`Vendor binary (SHA-256)`,
};

export const PROVENANCE_TRUST: Record<AppProvenance, MessageDescriptor> = {
  source: msg`Built transparently from public open-source code`,
  repackaged: msg`Official developer release, packaged and signed by Flatport`,
  "extra-data": msg`Downloads the official app during install with cryptographic verification`,
};

// Synchronously load & activate English so SSR prerender and initial hydration
// render complete English immediately with zero missing-message flash.
i18n.load("en", enMessages);
i18n.activate("en");

const loadedLocales = new Set<Locale>(["en"]);

const localeLoaders: Record<Exclude<Locale, "en">, () => Promise<{messages: Messages}>> = {
  fr: () => import("../locales/fr/messages.po"),
  de: () => import("../locales/de/messages.po"),
  es: () => import("../locales/es/messages.po"),
  ja: () => import("../locales/ja/messages.po"),
  ko: () => import("../locales/ko/messages.po"),
  "zh-Hans": () => import("../locales/zh-Hans/messages.po"),
};

export async function activateLocale(locale: Locale): Promise<void> {
  if (locale !== "en" && !loadedLocales.has(locale)) {
    const mod = await localeLoaders[locale]();
    i18n.load(locale, mod.messages);
    loadedLocales.add(locale);
  }
  i18n.activate(locale);
}

const STORAGE_KEY = "flatport-locale";

function detectBrowserLocale(): Locale {
  if (typeof navigator === "undefined") return "en";
  const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const raw of candidates) {
    if (!raw) continue;
    const tag = raw.toLowerCase();
    if (tag.startsWith("zh")) return "zh-Hans";
    if (tag.startsWith("fr")) return "fr";
    if (tag.startsWith("de")) return "de";
    if (tag.startsWith("es")) return "es";
    if (tag.startsWith("ja")) return "ja";
    if (tag.startsWith("ko")) return "ko";
    if (tag.startsWith("en")) return "en";
  }
  return "en";
}

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  initializeLocale: () => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: () => {},
  initializeLocale: () => {},
});

export const LocaleProvider: FC<{children: ReactNode}> = ({children}) => {
  const [locale, setLocaleState] = useState<Locale>("en");
  const requestIdRef = useRef(0);

  const applyLocale = useCallback(async (next: Locale, persist: boolean) => {
    const reqId = ++requestIdRef.current;
    await activateLocale(next);
    if (reqId !== requestIdRef.current) return;
    setLocaleState(next);
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
    if (persist) {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const initialized = useRef(false);
  const initializeLocale = useCallback(() => {
    if (initialized.current || requestIdRef.current !== 0) return;
    initialized.current = true;
    let initial: Locale = "en";
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as Locale | null;
      if (saved && SUPPORTED_LOCALES.includes(saved)) {
        initial = saved;
      } else {
        initial = detectBrowserLocale();
      }
    } catch {
      initial = detectBrowserLocale();
    }
    if (initial !== "en") {
      void applyLocale(initial, false);
    } else if (typeof document !== "undefined") {
      document.documentElement.lang = "en";
    }
  }, [applyLocale]);

  const setLocale = useCallback(
    (next: Locale) => {
      void applyLocale(next, true);
    },
    [applyLocale],
  );

  return (
    <I18nProvider i18n={i18n}>
      <LocaleContext.Provider value={{locale, setLocale, initializeLocale}}>
        {children}
      </LocaleContext.Provider>
    </I18nProvider>
  );
};

export function useLocale() {
  return useContext(LocaleContext);
}
