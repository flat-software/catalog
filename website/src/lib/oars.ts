import type {OarsIntensity} from "../data/types.ts";

/**
 * Official AppStream / libappstream / malcontent OARS 1.1 -> minimum age mapping
 * (aligned with freedesktop as_content_rating_attribute_to_csm_age).
 *
 * Pure module with zero UI/macro dependencies so Node build scripts (`vite.config.ts`,
 * `src/server/catalog.ts`) can import it directly.
 */
export const OARS_CSM_AGE: Record<string, Record<OarsIntensity, number>> = {
  "violence-cartoon": {mild: 3, moderate: 4, intense: 6},
  "violence-fantasy": {mild: 3, moderate: 7, intense: 8},
  "violence-realistic": {mild: 4, moderate: 9, intense: 14},
  "violence-bloodshed": {mild: 9, moderate: 11, intense: 18},
  "violence-sexual": {mild: 18, moderate: 18, intense: 18},
  "violence-desecration": {mild: 13, moderate: 13, intense: 15},
  "violence-slavery": {mild: 13, moderate: 13, intense: 15},
  "violence-worship": {mild: 13, moderate: 13, intense: 15},
  "drugs-alcohol": {mild: 11, moderate: 13, intense: 16},
  "drugs-narcotics": {mild: 12, moderate: 14, intense: 16},
  "drugs-tobacco": {mild: 10, moderate: 13, intense: 13},
  "sex-nudity": {mild: 12, moderate: 14, intense: 18},
  "sex-themes": {mild: 13, moderate: 14, intense: 15},
  "sex-homosexuality": {mild: 0, moderate: 0, intense: 0},
  "sex-prostitution": {mild: 12, moderate: 14, intense: 18},
  "sex-adultery": {mild: 8, moderate: 10, intense: 18},
  "sex-appearance": {mild: 10, moderate: 10, intense: 15},
  "language-profanity": {mild: 8, moderate: 11, intense: 14},
  "language-humor": {mild: 3, moderate: 8, intense: 14},
  "language-discrimination": {mild: 9, moderate: 10, intense: 11},
  "social-chat": {mild: 4, moderate: 10, intense: 13},
  "social-info": {mild: 0, moderate: 13, intense: 13},
  "social-audio": {mild: 0, moderate: 0, intense: 13},
  "social-location": {mild: 0, moderate: 0, intense: 13},
  "social-contacts": {mild: 0, moderate: 0, intense: 12},
  "money-purchasing": {mild: 12, moderate: 14, intense: 15},
  "money-gambling": {mild: 7, moderate: 10, intense: 18},
  "money-advertising": {mild: 0, moderate: 0, intense: 0},
};

export function computeOarsMinAge(
  attributes: Record<string, OarsIntensity>,
): number {
  let maxAge = 0;
  for (const [id, intensity] of Object.entries(attributes)) {
    if (id === "money-purchasing") continue;
    const table = OARS_CSM_AGE[id];
    if (!table) continue;
    const age = table[intensity] ?? 0;
    if (age > maxAge) maxAge = age;
  }
  return maxAge;
}
