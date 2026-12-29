import {Trans, useLingui} from "@lingui/react/macro";
import {Link, useLocation} from "@tanstack/react-router";
import {Download, Globe, Moon, Search, Sun} from "lucide-react";
import {type FC, useEffect, useState} from "react";
import tiwi from "tiwi";
import type {CatalogAppSummary} from "../data/types";
import {
  LOCALE_LABELS,
  LOCALE_SHORT,
  type Locale,
  SUPPORTED_LOCALES,
  useLocale,
} from "../lib/i18n";
import {useTheme} from "../lib/theme";
import {SearchModal} from "./SearchModal";
import {Button, ButtonBase} from "./ui/Button";
import {Select, SelectItem} from "./ui/Select";

interface HeaderProps {
  readonly apps: CatalogAppSummary[];
}

const Bar = tiwi.header`
  sticky
  top-0
  z-40
  border-b
  border-stone-200/80
  bg-[#faf9f7]/85
  backdrop-blur-md
  dark:border-zinc-800/80
  dark:bg-zinc-950/85
`;

const Inner = tiwi.div`
  mx-auto
  flex
  h-16
  max-w-6xl
  items-center
  justify-between
  gap-2
  sm:gap-3
  lg:gap-4
  px-4
  sm:px-6
`;

const BrandLink = tiwi(Link)`
  inline-flex
  shrink-0
  items-center
  gap-2.5
  whitespace-nowrap
  text-zinc-950
  dark:text-zinc-50
  hover:opacity-90
  transition-opacity
`;

const BrandWordmark = tiwi.span`
  -translate-y-px
  text-[17px]
  font-semibold
  tracking-tight
`;

const Nav = tiwi.nav`
  hidden
  md:flex
  min-w-0
  items-center
  gap-0.5
  lg:gap-1
`;

const NavLink = tiwi(Link)`
  shrink-0
  whitespace-nowrap
  rounded-lg
  px-2.5
  lg:px-3
  py-1.5
  text-sm
  font-medium
  text-zinc-600
  hover:text-zinc-950
  hover:bg-stone-200/60
  dark:text-zinc-400
  dark:hover:text-zinc-50
  dark:hover:bg-zinc-800/70
  transition-colors
  [&.active]:text-zinc-950
  [&.active]:bg-stone-200/70
  dark:[&.active]:text-zinc-50
  dark:[&.active]:bg-zinc-800
`;

const Actions = tiwi.div`
  flex
  shrink-0
  items-center
  gap-1.5
  sm:gap-2
`;

const SearchTrigger = tiwi(ButtonBase)`
  h-9
  shrink-0
  whitespace-nowrap
  gap-2
  rounded-full
  border
  border-stone-200
  bg-white
  px-2.5
  lg:px-3
  text-xs
  lg:text-sm
  font-medium
  text-zinc-500
  hover:border-stone-300
  hover:bg-stone-50
  hover:text-zinc-800
  dark:border-zinc-800
  dark:bg-zinc-900
  dark:text-zinc-400
  dark:hover:border-zinc-700
  dark:hover:bg-zinc-800
  dark:hover:text-zinc-100
`;

const SearchKbd = tiwi.kbd`
  hidden
  lg:inline-flex
  h-5
  min-w-5
  items-center
  justify-center
  rounded-md
  border
  border-stone-200
  bg-stone-50
  px-1
  font-mono
  text-[11px]
  font-medium
  text-zinc-400
  dark:border-zinc-700
  dark:bg-zinc-800
  dark:text-zinc-400
`;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return target.isContentEditable || target.closest("[contenteditable]") !== null;
}

export const Header: FC<HeaderProps> = ({apps}) => {
  const {locale, setLocale} = useLocale();
  const {t} = useLingui();
  const {resolved, cycle} = useTheme();
  const [searchOpen, setSearchOpen] = useState(false);
  const {pathname} = useLocation();
  const isCatalogRoute =
    pathname === "/" ||
    pathname.startsWith("/categories/") ||
    /^\/tiers\/(gold|silver|compatible)\/?$/.test(pathname);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableElement(event.target) &&
        !isEditableElement(document.activeElement)
      ) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <Bar>
        <Inner>
          <BrandLink to="/">
            <img
              src="/repo.svg"
              alt="Flatport"
              width={26}
              height={26}
              className="size-6.5 shrink-0"
            />
            <BrandWordmark>Flatport</BrandWordmark>
          </BrandLink>

          <Nav aria-label="Primary">
            <NavLink
              to="/"
              activeOptions={{exact: true}}
              className={isCatalogRoute ? "active" : undefined}
            >
              <Trans>Catalog</Trans>
            </NavLink>
            <NavLink to="/publishers">
              <Trans>Publishers</Trans>
            </NavLink>
            <NavLink to="/tiers" activeOptions={{exact: true}}>
              <Trans>Tiers</Trans>
            </NavLink>
            <NavLink to="/setup">
              <Trans>Setup</Trans>
            </NavLink>
          </Nav>

          <Actions>
            <SearchTrigger
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t`Search apps and publishers`}
              aria-keyshortcuts="/ Control+K Meta+K"
              title={`${t`Search apps and publishers`} (/)`}
            >
              <Search size={14} className="shrink-0" />
              <span className="hidden lg:inline">
                <Trans>Search…</Trans>
              </span>
              <SearchKbd>/</SearchKbd>
            </SearchTrigger>

            <Select<Locale>
              value={locale}
              onValueChange={setLocale}
              label={t`Language`}
              selectedLabel={
                <>
                  <span className="lg:hidden">{LOCALE_SHORT[locale]}</span>
                  <span className="hidden lg:inline">{LOCALE_LABELS[locale]}</span>
                </>
              }
              leadingIcon={
                <Globe size={14} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
              }
            >
              {SUPPORTED_LOCALES.map((code) => (
                <SelectItem key={code} value={code}>
                  {LOCALE_LABELS[code]}
                </SelectItem>
              ))}
            </Select>

            <Button
              variant="outline"
              size="icon"
              shape="pill"
              onClick={cycle}
              aria-label={t`Toggle dark mode`}
              title={t`Toggle dark mode`}
            >
              {resolved === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </Button>

            <Button
              variant="solid"
              size="sm"
              shape="pill"
              className="px-2.5 lg:px-3.5"
              aria-label={t`Add Repo`}
              title={t`Add Repo`}
              render={<a href="/repo.flatpakrepo" download="flatport.flatpakrepo" />}
            >
              <Download size={14} />
              <span className="hidden lg:inline">
                <Trans>Add Repo</Trans>
              </span>
            </Button>
          </Actions>
        </Inner>
      </Bar>

      <SearchModal open={searchOpen} onOpenChange={setSearchOpen} apps={apps} />
    </>
  );
};
