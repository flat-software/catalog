import type {I18n, MessageDescriptor} from "@lingui/core";
import {msg} from "@lingui/core/macro";
import type {CatalogRelease, MaintenanceActivity, MaintenanceTier} from "../data/types";

export const MAINTENANCE_LABELS: Record<MaintenanceTier, MessageDescriptor> = {
  "very-active": msg`Very Active`,
  active: msg`Active`,
  steady: msg`Steady`,
  infrequent: msg`Infrequent`,
  inactive: msg`Inactive`,
};

export const MAINTENANCE_TONES: Record<
  MaintenanceTier,
  {dot: string; text: string; pill: string; icon: string}
> = {
  "very-active": {
    dot: "bg-emerald-500 dark:bg-emerald-400",
    text: "text-emerald-700 dark:text-emerald-400",
    pill: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/14 dark:text-emerald-300",
    icon: "text-emerald-600 dark:text-emerald-400",
  },
  active: {
    dot: "bg-teal-500 dark:bg-teal-400",
    text: "text-teal-700 dark:text-teal-400",
    pill: "bg-teal-500/12 text-teal-700 dark:bg-teal-400/14 dark:text-teal-300",
    icon: "text-teal-600 dark:text-teal-400",
  },
  steady: {
    dot: "bg-zinc-400 dark:bg-zinc-500",
    text: "text-zinc-600 dark:text-zinc-300",
    pill: "bg-zinc-500/10 text-zinc-600 dark:bg-zinc-400/14 dark:text-zinc-300",
    icon: "text-zinc-500 dark:text-zinc-400",
  },
  infrequent: {
    dot: "bg-amber-500 dark:bg-amber-400",
    text: "text-amber-700 dark:text-amber-400",
    pill: "bg-amber-500/14 text-amber-800 dark:bg-amber-400/16 dark:text-amber-300",
    icon: "text-amber-600 dark:text-amber-400",
  },
  inactive: {
    dot: "bg-rose-500 dark:bg-rose-400",
    text: "text-rose-700 dark:text-rose-400",
    pill: "bg-rose-500/14 text-rose-800 dark:bg-rose-400/16 dark:text-rose-300",
    icon: "text-rose-600 dark:text-rose-400",
  },
};

function parseIsoDateMs(raw: string | null | undefined): number | null {
  if (!raw || raw.length < 10) return null;
  const iso = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

export function computeMaintenanceActivity(
  releases: readonly CatalogRelease[],
  nowMs: number = Date.now(),
): MaintenanceActivity | null {
  const dated: {iso: string; ms: number}[] = [];
  for (const rel of releases) {
    const ms = parseIsoDateMs(rel.date);
    if (ms !== null) {
      dated.push({iso: rel.date.slice(0, 10), ms});
    }
  }
  if (dated.length === 0) return null;
  dated.sort((a, b) => b.ms - a.ms);

  const dayMs = 86_400_000;
  const latest = dated[0];
  const daysSinceLast = Math.max(0, Math.floor((nowMs - latest.ms) / dayMs));

  let releases30d = 0;
  let releases90d = 0;
  let releases365d = 0;
  for (const item of dated) {
    const age = Math.max(0, Math.floor((nowMs - item.ms) / dayMs));
    if (age <= 30) releases30d++;
    if (age <= 90) releases90d++;
    if (age <= 365) releases365d++;
  }

  let tier: MaintenanceTier;
  if (daysSinceLast <= 30 && (releases30d >= 2 || releases90d >= 4)) {
    tier = "very-active";
  } else if (daysSinceLast <= 90) {
    tier = "active";
  } else if (daysSinceLast <= 365) {
    tier = "steady";
  } else if (daysSinceLast <= 730) {
    tier = "infrequent";
  } else {
    tier = "inactive";
  }

  return {
    tier,
    last_release_date: latest.iso,
    days_since_last: daysSinceLast,
    releases_30d: releases30d,
    releases_90d: releases90d,
    releases_365d: releases365d,
    total_releases: dated.length,
  };
}

export function formatRecencyPhrase(i18n: I18n, days: number): string {
  if (days <= 0) return i18n._(msg`Updated today`);
  if (days === 1) return i18n._(msg`Updated yesterday`);
  if (days < 14) return i18n._(msg`Updated ${days} days ago`);
  if (days < 60) {
    const weeks = Math.round(days / 7);
    return i18n._(msg`Updated ${weeks} weeks ago`);
  }
  if (days <= 730) {
    const months = Math.max(2, Math.round(days / 30.4));
    return i18n._(msg`Updated ${months} months ago`);
  }
  const years = Math.floor(days / 365);
  return i18n._(msg`Not updated in ${years}+ years`);
}

export function formatMaintenanceDetail(i18n: I18n, activity: MaintenanceActivity): string {
  const recency = formatRecencyPhrase(i18n, activity.days_since_last);
  if (activity.releases_30d >= 2) {
    const count = activity.releases_30d;
    return `${recency} · ${i18n._(msg`${count} releases in 30 days`)}`;
  }
  if (activity.releases_90d >= 3) {
    const count = activity.releases_90d;
    return `${recency} · ${i18n._(msg`${count} releases in 90 days`)}`;
  }
  return recency;
}

export function formatMaintenanceTooltip(i18n: I18n, activity: MaintenanceActivity): string {
  const label = i18n._(MAINTENANCE_LABELS[activity.tier]);
  const detail = formatMaintenanceDetail(i18n, activity);
  return `${label} · ${detail}`;
}
