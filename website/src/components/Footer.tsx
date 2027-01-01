import {Trans} from "@lingui/react/macro";
import {Link} from "@tanstack/react-router";
import type {FC} from "react";
import tiwi from "tiwi";

const FooterShell = tiwi.footer`
  mt-12
  sm:mt-16
  bg-panel/70
  border-t
  border-rule
`;

const Inner = tiwi.div`
  page-width
  flex
  flex-col
  gap-6
  py-10
  lg:flex-row
  lg:items-center
  lg:justify-between
`;

const BrandCol = tiwi.div`
  space-y-1.5
`;

const BrandRow = tiwi.div`
  flex
  items-center
  gap-2
  text-sm
  font-semibold
  text-zinc-900
  dark:text-zinc-100
`;

const SubText = tiwi.p`
  text-xs
  text-muted
`;

const LinksRow = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-x-5
  gap-y-3
  text-[13px]
  font-medium
  text-muted
`;

const FooterLink = tiwi(Link)`
  hover:text-zinc-950
  dark:hover:text-zinc-100
  transition-colors
`;

const ExternalLink = tiwi.a`
  hover:text-zinc-950
  dark:hover:text-zinc-100
  transition-colors
`;

export const Footer: FC = () => {
  return (
    <FooterShell>
      <Inner>
        <BrandCol>
          <BrandRow>
            <img src="/repo.svg" alt="" width={18} height={18} className="size-4.5" />
            <span className="leading-none [text-box-trim:trim-both] [text-box-edge:cap_alphabetic]">
              Flatport
            </span>
          </BrandRow>
          <SubText>
            <Trans>Trusted Linux desktop apps, tested on real hardware</Trans>
          </SubText>
        </BrandCol>

        <LinksRow>
          <FooterLink to="/browse">
            <Trans>Catalog</Trans>
          </FooterLink>
          <FooterLink to="/publishers">
            <Trans>Publishers</Trans>
          </FooterLink>
          <FooterLink to="/tiers">
            <Trans>Tiers</Trans>
          </FooterLink>
          <FooterLink to="/setup">
            <Trans>Setup</Trans>
          </FooterLink>
          <ExternalLink href="/repo.flatpakrepo">repo.flatpakrepo</ExternalLink>
          <ExternalLink href="/catalog.json">catalog.json</ExternalLink>
          <ExternalLink
            href="https://github.com/flatport/catalog"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </ExternalLink>
        </LinksRow>
      </Inner>
    </FooterShell>
  );
};
