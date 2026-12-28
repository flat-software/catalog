import {Link} from "@tanstack/react-router";
import type {FC} from "react";
import tiwi from "tiwi";
import {catalog} from "../data/catalog";

const FooterShell = tiwi.footer`
  mt-20
  border-t
  border-stone-200
  bg-stone-100/60
`;

const Inner = tiwi.div`
  mx-auto
  flex
  max-w-6xl
  flex-col
  gap-6
  px-4
  py-10
  sm:flex-row
  sm:items-center
  sm:justify-between
  sm:px-6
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
`;

const SubText = tiwi.p`
  text-xs
  text-zinc-500
`;

const LinksRow = tiwi.div`
  flex
  flex-wrap
  items-center
  gap-x-5
  gap-y-2
  text-xs
  font-medium
  text-zinc-600
`;

const FooterLink = tiwi(Link)`
  hover:text-zinc-950
  transition-colors
`;

const ExternalLink = tiwi.a`
  hover:text-zinc-950
  transition-colors
`;

export const Footer: FC = () => {
  return (
    <FooterShell>
      <Inner>
        <BrandCol>
          <BrandRow>
            <img src="/repo.svg" alt="" width={18} height={18} className="size-4.5" />
            <span>FlatPort</span>
          </BrandRow>
          <SubText>
            Curated, patched, and hardware-verified Flatpak catalog · {catalog.count} apps · Dual-key GPG signed
          </SubText>
        </BrandCol>

        <LinksRow>
          <FooterLink to="/">Catalog</FooterLink>
          <FooterLink to="/tiers">Validation Tiers</FooterLink>
          <FooterLink to="/setup">Install FlatPort</FooterLink>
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
