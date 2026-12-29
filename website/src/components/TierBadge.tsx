import {useLingui} from "@lingui/react/macro";
import {Award, CheckCircle2, Layers} from "lucide-react";
import type {FC} from "react";
import tiwi from "tiwi";
import type {TierBadgeId} from "../data/types";
import {TIER_LABELS} from "../lib/i18n";

interface TierBadgeProps {
  tier: TierBadgeId;
  size?: "sm" | "md";
}

const Pill = tiwi.span`
  inline-flex
  items-center
  font-semibold
  tracking-tight
  rounded-full
  ring-1
  ring-inset
  whitespace-nowrap
  ${{
    size: {
      sm: `px-2.5 py-0.5 text-xs gap-1`,
      md: `px-3 py-1 text-sm gap-1.5`,
    },
    tier: {
      gold: `bg-amber-50 text-amber-900 ring-amber-400/50 dark:bg-amber-400/15 dark:text-amber-200 dark:ring-amber-400/35`,
      silver: `bg-zinc-100 text-zinc-800 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:ring-zinc-700`,
      compatible: `bg-sky-50 text-sky-900 ring-sky-300/70 dark:bg-sky-400/15 dark:text-sky-200 dark:ring-sky-400/35`,
      pending: `bg-stone-100 text-stone-600 ring-stone-300 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700`,
    },
  }}
`;

const Dot = tiwi.span`
  inline-flex
  items-center
  justify-center
  ${{
    tier: {
      gold: `text-amber-500 dark:text-amber-400`,
      silver: `text-zinc-500 dark:text-zinc-400`,
      compatible: `text-sky-600 dark:text-sky-400`,
      pending: `text-stone-400 dark:text-zinc-500`,
    },
  }}
`;

export const TierBadge: FC<TierBadgeProps> = ({tier, size = "sm"}) => {
  const {i18n} = useLingui();
  const iconSize = size === "md" ? 15 : 13;
  return (
    <Pill $tier={tier} $size={size}>
      <Dot $tier={tier}>
        {tier === "gold" ? (
          <Award size={iconSize} strokeWidth={2.25} />
        ) : tier === "silver" ? (
          <CheckCircle2 size={iconSize} strokeWidth={2.25} />
        ) : (
          <Layers size={iconSize} strokeWidth={2.25} />
        )}
      </Dot>
      <span>{i18n._(TIER_LABELS[tier])}</span>
    </Pill>
  );
};
