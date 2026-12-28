import {Award, CheckCircle2, Layers} from "lucide-react";
import type {FC} from "react";
import tiwi from "tiwi";
import type {TierBadgeId} from "../data/catalog";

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
      gold: `bg-amber-50 text-amber-900 ring-amber-400/50`,
      silver: `bg-zinc-100 text-zinc-800 ring-zinc-300`,
      compatible: `bg-sky-50 text-sky-900 ring-sky-300/70`,
      pending: `bg-stone-100 text-stone-600 ring-stone-300`,
    },
  }}
`;

const Dot = tiwi.span`
  inline-flex
  items-center
  justify-center
  ${{
    tier: {
      gold: `text-amber-500`,
      silver: `text-zinc-500`,
      compatible: `text-sky-600`,
      pending: `text-stone-400`,
    },
  }}
`;

const LABELS: Record<TierBadgeId, string> = {
  gold: "Gold",
  silver: "Silver",
  compatible: "Compatible",
  pending: "Pending",
};

export const TierBadge: FC<TierBadgeProps> = ({tier, size = "sm"}) => {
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
      <span>{LABELS[tier]}</span>
    </Pill>
  );
};
