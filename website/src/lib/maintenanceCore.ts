import type {CatalogRelease, MaintenanceActivity, MaintenanceTier} from "../data/types.ts";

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
