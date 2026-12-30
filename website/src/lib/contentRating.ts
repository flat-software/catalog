import type {I18n, MessageDescriptor} from "@lingui/core";
import {msg} from "@lingui/core/macro";
import type {CatalogContentRating, OarsIntensity} from "../data/types";
export {computeOarsMinAge, OARS_CSM_AGE} from "./oars";

export type AgeBracket = 0 | 7 | 12 | 16 | 18;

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
  "language-profanity": {
    mild: msg`Mild language`,
    moderate: msg`Moderate profanity`,
    intense: msg`Strong language`,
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
};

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
  return items;
}
