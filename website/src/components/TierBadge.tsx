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

const Label = tiwi.span`
  inline-flex
  shrink-0
  items-center
  whitespace-nowrap
  font-medium
  ${{
    size: {
      sm: `text-xs gap-1 text-muted`,
      md: `text-sm gap-1.5 text-ink`,
    },
  }}
`;

const Dot = tiwi.span`
  inline-flex
  items-center
  justify-center
  ${{
    tier: {
      gold: `text-[#ae7312] dark:text-[#e7b75f]`,
      silver: `text-zinc-500 dark:text-zinc-400`,
      compatible: `text-[#56738c] dark:text-[#91aec6]`,
      pending: `text-stone-400 dark:text-zinc-500`,
    },
  }}
`;

export const TierBadge: FC<TierBadgeProps> = ({tier, size = "sm"}) => {
  const {i18n} = useLingui();
  const iconSize = size === "md" ? 17 : 14;
  return (
    <Label $size={size}>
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
    </Label>
  );
};
