import type {I18n} from "@lingui/core";
import {msg} from "@lingui/core/macro";
import type {
  CatalogPricing,
  CatalogPricingPlan,
  PricingModel,
  PricingPeriod,
} from "../data/types";
import {
  type CurrencyCode,
  formatDisplayPrice,
  formatZeroCurrency,
  inferCurrencyFromPrice,
} from "./currency";

export const PRICING_MODEL_LABELS: Record<PricingModel, ReturnType<typeof msg>> = {
  paid: msg`Paid license`,
  subscription: msg`Subscription required`,
  freemium: msg`In-app purchases`,
  "in-app-purchases": msg`In-app purchases`,
};

export function getPricingTagLabel(
  i18n: I18n,
  pricing: CatalogPricing,
): string {
  return i18n._(PRICING_MODEL_LABELS[pricing.model]);
}

export function getPricingCardBadgeLabel(
  i18n: I18n,
  pricing: CatalogPricing,
): string {
  if (!pricing.free_tier || pricing.model === "paid" || pricing.model === "subscription") {
    return i18n._(msg`Paid`);
  }
  return i18n._(msg`In-app purchases`);
}

export function formatPeriodSuffix(
  i18n: I18n,
  period: PricingPeriod | null | undefined,
): string | null {
  switch (period) {
    case "month":
    case "from-month":
      return i18n._(msg`/mo`);
    case "year":
    case "from-year":
      return i18n._(msg`/yr`);
    case "one-time":
    case "from-one-time":
      return i18n._(msg`one-time`);
    default:
      return null;
  }
}

export function isFromPeriod(period: PricingPeriod | null | undefined): boolean {
  return (
    period === "from-month" ||
    period === "from-year" ||
    period === "from-one-time"
  );
}

export function resolveActivePlanCurrency(
  plans: CatalogPricingPlan[],
  localCurrency: CurrencyCode,
): CurrencyCode {
  for (const plan of plans) {
    if (plan.is_free) continue;
    if (plan.prices?.[localCurrency]) return localCurrency;
  }
  for (const plan of plans) {
    if (plan.is_free) continue;
    if (plan.prices?.USD) return "USD";
    if (plan.amount) return inferCurrencyFromPrice(plan.amount);
  }
  return localCurrency;
}

export function formatPlanPrimaryPrice(
  i18n: I18n,
  plan: CatalogPricingPlan,
  localCurrency: CurrencyCode,
  activeCurrency: CurrencyCode,
  displayLocale: string,
): {prefix: string | null; amount: string; suffix: string | null} {
  if (plan.is_free) {
    return {
      prefix: null,
      amount: formatZeroCurrency(activeCurrency, displayLocale),
      suffix: null,
    };
  }
  const resolvedAmount =
    plan.prices?.[localCurrency] ??
    plan.prices?.USD ??
    plan.amount?.trim() ??
    null;

  if (plan.period === "varies" || !resolvedAmount) {
    return {prefix: null, amount: i18n._(msg`Varies`), suffix: null};
  }
  return {
    prefix: isFromPeriod(plan.period) ? i18n._(msg`From`) : null,
    amount: formatDisplayPrice(resolvedAmount, displayLocale),
    suffix: formatPeriodSuffix(i18n, plan.period),
  };
}
