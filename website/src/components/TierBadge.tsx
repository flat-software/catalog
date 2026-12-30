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
      gold: `text-[#aa6c0c] dark:text-[#e7b75f] [&_svg]:fill-[#f6b649]/25`,
      silver: `text-[#636e88] dark:text-[#b4c0d8] [&_svg]:fill-[#8694ac]/22`,
      compatible: `text-[#2b7973] dark:text-[#78bbb9]`,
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
        {tier === "gold" || tier === "silver" ? (
          <Award size={iconSize} strokeWidth={2.25} />
        ) : tier === "compatible" ? (
          <CheckCircle2 size={iconSize} strokeWidth={2.25} />
        ) : (
          <Layers size={iconSize} strokeWidth={2.25} />
        )}
      </Dot>
      <span>{i18n._(TIER_LABELS[tier])}</span>
    </Label>
  );
};
