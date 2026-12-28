import {Link} from "@tanstack/react-router";
import {Download} from "lucide-react";
import type {FC} from "react";
import tiwi from "tiwi";

const Bar = tiwi.header`
  sticky
  top-0
  z-40
  border-b
  border-stone-200/80
  bg-[#faf9f7]/85
  backdrop-blur-md
`;

const Inner = tiwi.div`
  mx-auto
  flex
  h-16
  max-w-6xl
  items-center
  justify-between
  gap-4
  px-4
  sm:px-6
`;

const BrandLink = tiwi(Link)`
  inline-flex
  items-center
  gap-2.5
  text-zinc-950
  hover:opacity-90
  transition-opacity
`;

const BrandWordmark = tiwi.span`
  text-[17px]
  font-semibold
  tracking-tight
`;

const Nav = tiwi.nav`
  hidden
  md:flex
  items-center
  gap-1
`;

const NavLink = tiwi(Link)`
  rounded-lg
  px-3
  py-1.5
  text-sm
  font-medium
  text-zinc-600
  hover:text-zinc-950
  hover:bg-stone-200/60
  transition-colors
  [&.active]:text-zinc-950
  [&.active]:bg-stone-200/70
`;

const Actions = tiwi.div`
  flex
  items-center
  gap-2
`;

const RepoDownloadButton = tiwi.a`
  inline-flex
  items-center
  gap-1.5
  rounded-full
  bg-zinc-950
  px-3.5
  py-1.5
  text-xs
  sm:text-sm
  font-medium
  text-white
  shadow-xs
  hover:bg-zinc-800
  transition-colors
`;

export const Header: FC = () => {
  return (
    <Bar>
      <Inner>
        <BrandLink to="/">
          <img
            src="/repo.svg"
            alt="FlatPort"
            width={26}
            height={26}
            className="size-6.5 shrink-0"
          />
          <BrandWordmark>FlatPort</BrandWordmark>
        </BrandLink>

        <Nav aria-label="Primary">
          <NavLink to="/" activeOptions={{exact: true}}>
            Catalog
          </NavLink>
          <NavLink to="/tiers">Validation Tiers</NavLink>
          <NavLink to="/setup">Install FlatPort</NavLink>
        </Nav>

        <Actions>
          <RepoDownloadButton href="/repo.flatpakrepo" download="flatport.flatpakrepo">
            <Download size={14} />
            <span>Add Repository</span>
          </RepoDownloadButton>
        </Actions>
      </Inner>
    </Bar>
  );
};
