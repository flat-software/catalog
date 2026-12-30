import type {I18n, MessageDescriptor} from "@lingui/core";
import {msg} from "@lingui/core/macro";
import type {CatalogContentRating, OarsIntensity} from "../data/types";
export {computeOarsMinAge, OARS_CSM_AGE} from "./oars";

export type AgeBracket = 0 | 7 | 12 | 16 | 18;
export type OarsCategoryId = "violence" | "drugs" | "sex" | "language" | "social" | "money";
export type OarsSeverityLevel = "none" | OarsIntensity;

export interface OarsCategoryDetail {
  id: OarsCategoryId;
  title: string;
  level: OarsSeverityLevel;
  description: string;
  items: Array<{id: string; intensity: OarsIntensity; label: string}>;
}

export function toAgeBracket(rawAge: number): AgeBracket {
  if (rawAge >= 17) return 18;
  if (rawAge >= 15) return 16;
  if (rawAge >= 10) return 12;
  if (rawAge >= 6) return 7;
  return 0;
}

export function formatAgeBracket(i18n: I18n, rawAge: number): string {
  const bracket = toAgeBracket(rawAge);
  if (bracket === 0) return i18n._(msg`All ages`);
  return `${bracket}+`;
}

export function formatAgeRatingHeading(i18n: I18n, appName: string, rawAge: number): string {
  const bracket = toAgeBracket(rawAge);
  if (bracket === 0) {
    return i18n._(msg`${appName} is suitable for all ages`);
  }
  const age = `${bracket}+`;
  return i18n._(msg`${appName} is suitable for ages ${age}`);
}

export function getAgeBracketSummary(i18n: I18n, rawAge: number): string {
  const bracket = toAgeBracket(rawAge);
  switch (bracket) {
    case 18:
      return i18n._(msg`Intended for adults (18+).`);
    case 16:
      return i18n._(msg`Suitable for ages 16 and up.`);
    case 12:
      return i18n._(msg`Suitable for ages 12 and up. Parental guidance advised for younger users.`);
    case 7:
      return i18n._(msg`Suitable for ages 7 and up with mild content.`);
    default:
      return i18n._(msg`Suitable for all ages.`);
  }
}

export const AGE_BRACKET_TONES: Record<AgeBracket, string> = {
  0: "bg-emerald-500/15 text-emerald-800 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-400/15 dark:text-emerald-300 dark:ring-emerald-400/25",
  7: "bg-amber-500/15 text-amber-900 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-400/15 dark:text-amber-200 dark:ring-amber-400/25",
  12: "bg-orange-500/15 text-orange-900 ring-1 ring-inset ring-orange-600/20 dark:bg-orange-400/15 dark:text-orange-200 dark:ring-orange-400/25",
  16: "bg-orange-600/15 text-orange-950 ring-1 ring-inset ring-orange-700/20 dark:bg-orange-500/20 dark:text-orange-200 dark:ring-orange-400/25",
  18: "bg-rose-500/15 text-rose-900 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-400/18 dark:text-rose-200 dark:ring-rose-400/25",
};

export const OARS_LEVEL_TONES: Record<OarsSeverityLevel, {icon: string; pill: string}> = {
  none: {
    icon: "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    pill: "bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
  },
  mild: {
    icon: "bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
    pill: "bg-amber-500/15 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
  },
  moderate: {
    icon: "bg-orange-500/15 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300",
    pill: "bg-orange-500/15 text-orange-900 dark:bg-orange-400/15 dark:text-orange-200",
  },
  intense: {
    icon: "bg-rose-500/15 text-rose-700 dark:bg-rose-400/18 dark:text-rose-300",
    pill: "bg-rose-500/15 text-rose-900 dark:bg-rose-400/18 dark:text-rose-200",
  },
};

export const OARS_LEVEL_LABELS: Record<OarsIntensity, MessageDescriptor> = {
  mild: msg`Mild`,
  moderate: msg`Moderate`,
  intense: msg`Intense`,
};

export const OARS_INTENSITY_DOT: Record<OarsIntensity, string> = {
  mild: "bg-amber-500/80 dark:bg-amber-400/80",
  moderate: "bg-orange-500/85 dark:bg-orange-400/85",
  intense: "bg-rose-500/85 dark:bg-rose-400/85",
};

const OARS_CATEGORY_ORDER: readonly OarsCategoryId[] = [
  "violence",
  "drugs",
  "sex",
  "language",
  "social",
  "money",
];

const OARS_CATEGORY_META: Record<
  OarsCategoryId,
  {title: MessageDescriptor; noneTitle: MessageDescriptor; none: MessageDescriptor}
> = {
  violence: {
    title: msg`Violence`,
    noneTitle: msg`No Violence`,
    none: msg`Contains no violence`,
  },
  drugs: {
    title: msg`Drugs`,
    noneTitle: msg`No Drugs`,
    none: msg`Contains no references to drugs, alcohol, or tobacco`,
  },
  sex: {
    title: msg`Nudity`,
    noneTitle: msg`No Nudity`,
    none: msg`Contains no sexual content or nudity`,
  },
  language: {
    title: msg`Strong Language`,
    noneTitle: msg`No Strong Language`,
    none: msg`Contains no profanity or vulgar language`,
  },
  social: {
    title: msg`Social`,
    noneTitle: msg`No Social Features`,
    none: msg`No social features or online chat`,
  },
  money: {
    title: msg`Money`,
    noneTitle: msg`No Purchases or Ads`,
    none: msg`Contains no advertising or monetary transactions`,
  },
};

const OARS_DESCRIPTORS: Record<string, Record<OarsIntensity, MessageDescriptor>> = {
  "violence-cartoon": {
    mild: msg`Mild cartoon violence`,
    moderate: msg`Cartoon violence`,
    intense: msg`Frequent cartoon violence`,
  },
  "violence-fantasy": {
    mild: msg`Mild fantasy violence`,
    moderate: msg`Fantasy violence`,
    intense: msg`Intense fantasy violence`,
  },
  "violence-realistic": {
    mild: msg`Mild realistic violence`,
    moderate: msg`Realistic combat and violence`,
    intense: msg`Intense realistic violence`,
  },
  "violence-bloodshed": {
    mild: msg`Mild depictions of injury or blood`,
    moderate: msg`Blood and combat injuries`,
    intense: msg`Graphic blood and gore`,
  },
  "violence-sexual": {
    mild: msg`References to sexual violence`,
    moderate: msg`Depictions of sexual violence`,
    intense: msg`Graphic depictions of sexual violence`,
  },
  "violence-desecration": {
    mild: msg`Historical references to conflict`,
    moderate: msg`Depictions of desecration`,
    intense: msg`Intense depictions of desecration`,
  },
  "violence-slavery": {
    mild: msg`Historical references to slavery`,
    moderate: msg`Depictions of slavery`,
    intense: msg`Intense depictions of slavery`,
  },
  "violence-worship": {
    mild: msg`References to human or animal sacrifice`,
    moderate: msg`Depictions of human or animal sacrifice`,
    intense: msg`Graphic depictions of human or animal sacrifice`,
  },
  "drugs-alcohol": {
    mild: msg`References to alcohol`,
    moderate: msg`Use of alcohol`,
    intense: msg`Encouragement of alcohol use`,
  },
  "drugs-narcotics": {
    mild: msg`References to illicit drugs`,
    moderate: msg`Use of illicit drugs`,
    intense: msg`Encouragement of illicit drug use`,
  },
  "drugs-tobacco": {
    mild: msg`References to tobacco`,
    moderate: msg`Use of tobacco`,
    intense: msg`Encouragement of tobacco use`,
  },
  "sex-nudity": {
    mild: msg`Brief artistic or non-sexual nudity`,
    moderate: msg`Partial or frequent nudity`,
    intense: msg`Explicit nudity`,
  },
  "sex-themes": {
    mild: msg`Mild suggestive themes`,
    moderate: msg`Sexual themes`,
    intense: msg`Explicit sexual themes`,
  },
  "sex-homosexuality": {
    mild: msg`References to same-sex relationships`,
    moderate: msg`Depictions of same-sex relationships`,
    intense: msg`Intense depictions of same-sex relationships`,
  },
  "sex-prostitution": {
    mild: msg`References to prostitution`,
    moderate: msg`Depictions of prostitution`,
    intense: msg`Explicit depictions of prostitution`,
  },
  "sex-adultery": {
    mild: msg`References to adultery`,
    moderate: msg`Depictions of adultery`,
    intense: msg`Intense depictions of adultery`,
  },
  "sex-appearance": {
    mild: msg`Mild suggestive outfits or appearance`,
    moderate: msg`Suggestive outfits or appearance`,
    intense: msg`Explicitly sexualized appearance`,
  },
  "language-profanity": {
    mild: msg`Mild language`,
    moderate: msg`Moderate profanity`,
    intense: msg`Strong language`,
  },
  "language-humor": {
    mild: msg`Crude or slapstick humor`,
    moderate: msg`Vulgar humor`,
    intense: msg`Mature or explicit humor`,
  },
  "language-discrimination": {
    mild: msg`Mild references to discrimination`,
    moderate: msg`Depictions of discrimination`,
    intense: msg`Strong depictions of discrimination`,
  },
  "social-chat": {
    mild: msg`Limited online chat`,
    moderate: msg`Moderated online chat`,
    intense: msg`Unrestricted online text chat`,
  },
  "social-audio": {
    mild: msg`Limited voice chat`,
    moderate: msg`Voice chat with teammates or contacts`,
    intense: msg`Unrestricted online voice chat`,
  },
  "social-info": {
    mild: msg`Optional account or profile sharing`,
    moderate: msg`Shares user profile info with other users`,
    intense: msg`Public user profiles and online presence`,
  },
  "social-location": {
    mild: msg`Optional location sharing`,
    moderate: msg`Shares approximate location with other users`,
    intense: msg`Shares exact location with other users`,
  },
  "social-contacts": {
    mild: msg`Optional contact discovery`,
    moderate: msg`Shares contact details with collaborators`,
    intense: msg`Shares contacts and collaboration invites`,
  },
  "money-purchasing": {
    mild: msg`Paid license or optional subscription`,
    moderate: msg`Optional paid upgrades`,
    intense: msg`In-app purchases or digital storefront`,
  },
  "money-gambling": {
    mild: msg`Simulated gambling mechanics`,
    moderate: msg`Randomized paid items or loot boxes`,
    intense: msg`Real-money gambling`,
  },
  "money-advertising": {
    mild: msg`Occasional product placement`,
    moderate: msg`In-app advertisements`,
    intense: msg`Frequent or targeted advertisements`,
  },
};

const LEVEL_RANK: Record<OarsSeverityLevel, number> = {
  none: 0,
  mild: 1,
  moderate: 2,
  intense: 3,
};

function categoryForAttribute(attrId: string): OarsCategoryId | null {
  const prefix = attrId.split("-")[0];
  if (
    prefix === "violence" ||
    prefix === "drugs" ||
    prefix === "sex" ||
    prefix === "language" ||
    prefix === "social" ||
    prefix === "money"
  ) {
    return prefix;
  }
  return null;
}

export function describeOarsAttributes(
  i18n: I18n,
  rating: CatalogContentRating | null | undefined,
): Array<{id: string; intensity: OarsIntensity; label: string}> {
  if (!rating?.attributes) return [];
  const items: Array<{id: string; intensity: OarsIntensity; label: string}> = [];
  for (const [id, intensity] of Object.entries(rating.attributes)) {
    const desc = OARS_DESCRIPTORS[id]?.[intensity];
    if (desc) {
      items.push({id, intensity, label: i18n._(desc)});
    }
  }
  return items.sort((a, b) => LEVEL_RANK[b.intensity] - LEVEL_RANK[a.intensity]);
}

export function buildOarsCategoryBreakdown(
  i18n: I18n,
  rating: CatalogContentRating | null | undefined,
): OarsCategoryDetail[] {
  const grouped: Record<
    OarsCategoryId,
    Array<{id: string; intensity: OarsIntensity; label: string}>
  > = {
    violence: [],
    drugs: [],
    sex: [],
    language: [],
    social: [],
    money: [],
  };

  if (rating?.attributes) {
    for (const [id, intensity] of Object.entries(rating.attributes)) {
      const cat = categoryForAttribute(id);
      const desc = OARS_DESCRIPTORS[id]?.[intensity];
      if (cat && desc) {
        grouped[cat].push({id, intensity, label: i18n._(desc)});
      }
    }
  }

  const categories: OarsCategoryDetail[] = OARS_CATEGORY_ORDER.map((catId) => {
    const items = grouped[catId];
    let level: OarsSeverityLevel = "none";
    for (const item of items) {
      if (LEVEL_RANK[item.intensity] > LEVEL_RANK[level]) {
        level = item.intensity;
      }
    }
    const meta = OARS_CATEGORY_META[catId];
    return {
      id: catId,
      title: i18n._(level === "none" ? meta.noneTitle : meta.title),
      level,
      description:
        items.length > 0 ? items.map((item) => item.label).join(". ") + "." : i18n._(meta.none),
      items,
    };
  });

  // Sort active categories first (highest severity first), then clean categories in canonical order
  return categories.sort((a, b) => {
    const diff = LEVEL_RANK[b.level] - LEVEL_RANK[a.level];
    if (diff !== 0) return diff;
    return OARS_CATEGORY_ORDER.indexOf(a.id) - OARS_CATEGORY_ORDER.indexOf(b.id);
  });
}
