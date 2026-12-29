import {useEffect, useState} from "react";
import type {Locale} from "./i18n";

export type CurrencyCode = "USD" | "EUR" | "GBP" | "JPY" | "KRW" | "CNY";

const REGION_TO_CURRENCY: Record<string, CurrencyCode> = {
  US: "USD",
  PR: "USD",
  AT: "EUR",
  BE: "EUR",
  CY: "EUR",
  DE: "EUR",
  EE: "EUR",
  ES: "EUR",
  FI: "EUR",
  FR: "EUR",
  GR: "EUR",
  HR: "EUR",
  IE: "EUR",
  IT: "EUR",
  LT: "EUR",
  LU: "EUR",
  LV: "EUR",
  MT: "EUR",
  NL: "EUR",
  PT: "EUR",
  SI: "EUR",
  SK: "EUR",
  GB: "GBP",
  UK: "GBP",
  JP: "JPY",
  KR: "KRW",
  CN: "CNY",
};

const TIMEZONE_TO_CURRENCY: Array<[RegExp, CurrencyCode]> = [
  [/^Europe\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)/, "GBP"],
  [
    /^Europe\/(Paris|Berlin|Madrid|Rome|Amsterdam|Brussels|Vienna|Lisbon|Dublin|Helsinki|Athens|Luxembourg|Bratislava|Ljubljana|Tallinn|Riga|Vilnius|Zagreb|Malta|Nicosia)/,
    "EUR",
  ],
  [/^Asia\/Tokyo/, "JPY"],
  [/^Asia\/Seoul/, "KRW"],
  [/^Asia\/(Shanghai|Chongqing|Harbin|Urumqi)/, "CNY"],
];

const LOCALE_DEFAULT_CURRENCY: Record<Locale, CurrencyCode> = {
  en: "USD",
  fr: "EUR",
  de: "EUR",
  es: "EUR",
  ja: "JPY",
  ko: "KRW",
  "zh-Hans": "CNY",
};

function currencyFromRegionTag(tag: string): CurrencyCode | null {
  const parts = tag.replace(/_/g, "-").split("-");
  for (let i = parts.length - 1; i >= 1; i--) {
    const seg = parts[i].toUpperCase();
    if (seg.length === 2 && seg in REGION_TO_CURRENCY) {
      return REGION_TO_CURRENCY[seg];
    }
  }
  return null;
}

function currencyFromTimeZone(): CurrencyCode | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return null;
    for (const [re, code] of TIMEZONE_TO_CURRENCY) {
      if (re.test(tz)) return code;
    }
  } catch {
    // ignore
  }
  return null;
}

export function detectLocalCurrency(uiLocale: Locale): CurrencyCode {
  if (typeof window === "undefined") {
    return LOCALE_DEFAULT_CURRENCY[uiLocale] ?? "USD";
  }

  // If the user explicitly switched UI locale away from English, prefer that locale's region currency
  if (uiLocale !== "en") {
    return LOCALE_DEFAULT_CURRENCY[uiLocale] ?? "USD";
  }

  const tzCurrency = currencyFromTimeZone();
  if (tzCurrency) {
    return tzCurrency;
  }

  const langs =
    typeof navigator !== "undefined"
      ? navigator.languages?.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : [];
  for (const raw of langs) {
    const hit = currencyFromRegionTag(raw);
    if (hit) return hit;
  }

  return "USD";
}

export function useLocalCurrency(uiLocale: Locale): CurrencyCode {
  const [currency, setCurrency] = useState<CurrencyCode>("USD");

  useEffect(() => {
    setCurrency(detectLocalCurrency(uiLocale));
  }, [uiLocale]);

  return currency;
}

export function formatZeroCurrency(
  currency: CurrencyCode,
  displayLocale: string,
): string {
  try {
    return new Intl.NumberFormat(displayLocale, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(0);
  } catch {
    return "$0";
  }
}

export function inferCurrencyFromPrice(raw: string | null | undefined): CurrencyCode {
  if (!raw) return "USD";
  const t = raw.trim();
  if (t.includes("€")) return "EUR";
  if (t.includes("£")) return "GBP";
  if (t.includes("₩")) return "KRW";
  if (t.includes("CN¥") || t.includes("RMB")) return "CNY";
  if (t.includes("¥")) return "JPY";
  return "USD";
}
