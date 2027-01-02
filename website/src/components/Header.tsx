import {Trans, useLingui} from "@lingui/react/macro";
import {Link, useLocation} from "@tanstack/react-router";
import {Command, Download, Globe, Moon, Search, Sun} from "lucide-react";
import {type FC, useEffect, useRef, useState} from "react";
import {flushSync} from "react-dom";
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
  border-rule
  bg-panel/80 backdrop-saturate-150
  backdrop-blur-xl
`;

const Inner = tiwi.div`
  page-width
  flex
  h-14
  items-center
  gap-2
  max-sm:px-3
  md:gap-5
  lg:gap-6
  xl:gap-8
`;

const BrandLink = tiwi(Link)`
  inline-flex
  shrink-0
  items-center
  gap-1.5
  -ml-1
  hover:opacity-80
  transition-opacity
`;

const BrandWordmark = tiwi.span`
  text-[17px]
  leading-none
  font-semibold
  tracking-[-0.03em]
  [text-box-trim:trim-both]
  [text-box-edge:cap_alphabetic]
`;

const Nav = tiwi.nav`
  hidden
  md:flex
  h-full
  items-center
  gap-5
  lg:gap-6
  xl:gap-7
`;

const NavLink = tiwi(Link)`
  relative
  flex
  h-full
  items-center
  whitespace-nowrap
  text-[13px]
  font-medium
  text-muted
  hover:text-ink
  transition-colors
  after:absolute
  after:inset-x-0
  after:bottom-0
  after:h-0.5
  after:origin-left
  after:scale-x-0
  after:bg-coral-600
  after:transition-transform
  [&.active]:text-ink
  [&.active]:after:scale-x-100
`;

const Actions = tiwi.div`
  ml-auto
  flex
  items-center
  gap-1.5
  sm:gap-2
`;

const SearchTrigger = tiwi(ButtonBase)`
  h-8
  w-8
  gap-2
  rounded-[7px]
  text-muted
  hover:bg-black/[0.06]
  dark:hover:bg-white/[0.08]
  hover:text-ink
  lg:w-auto
  lg:min-w-40
  lg:border lg:border-rule lg:hover:border-(--hover-rule)
  lg:bg-black/[0.04]
  lg:hover:bg-black/[0.07]
  dark:lg:bg-white/[0.06]
  dark:lg:hover:bg-white/[0.10]
  lg:px-2.5
  lg:text-xs
`;

const SearchShortcut = tiwi.span`
  hidden
  lg:inline-flex
  ml-auto
  items-center
  gap-0.5
`;

const SearchKbd = tiwi.kbd`
  inline-flex
  h-5
  min-w-5
  items-center
  justify-center
  rounded-[5px]
  border border-rule
  px-1
  bg-black/[0.04]
  dark:bg-white/[0.08]
  shadow-[0_1px_0_rgb(20_18_15/6%)]
  dark:shadow-[0_1px_0_rgb(0_0_0/28%)]
  font-sans
  text-[11px]
  font-medium
  leading-none
  text-muted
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
  const searchInputRef = useRef<HTMLInputElement>(null);
  const openSearch = () => {
    flushSync(() => setSearchOpen(true));
    searchInputRef.current?.focus({preventScroll: true});
  };
  const {pathname} = useLocation();
  const isCatalogRoute =
    pathname === "/browse" ||
    pathname.startsWith("/browse/") ||
    pathname.startsWith("/categories/") ||
    /^\/tiers\/(gold|silver|compatible)(?:\/|$)/.test(pathname);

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
              className="size-8 shrink-0"
            />
            <BrandWordmark>Flatport</BrandWordmark>
          </BrandLink>

          <Nav aria-label="Primary">
            <NavLink
              to="/browse"
              activeOptions={{exact: true}}
              className={isCatalogRoute ? "active" : undefined}
            >
              <Trans>Apps</Trans>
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
              onClick={openSearch}
              aria-label={t`Search apps and publishers`}
              aria-keyshortcuts="/ Control+K Meta+K"
              title={`${t`Search apps and publishers`} (/)`}
            >
              <Search size={16} className="shrink-0" />
              <span className="hidden lg:inline">
                <Trans>Search…</Trans>
              </span>
              <SearchShortcut aria-hidden="true">
                <SearchKbd>
                  <Command size={10.5} strokeWidth={2.1} />
                </SearchKbd>
                <SearchKbd>K</SearchKbd>
              </SearchShortcut>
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
                <Globe size={15} className="hidden sm:block shrink-0" />
              }
            >
              {SUPPORTED_LOCALES.map((code) => (
                <SelectItem key={code} value={code}>
                  {LOCALE_LABELS[code]}
                </SelectItem>
              ))}
            </Select>

            <Button
              variant="ghost"
              size="icon"
              className="size-8!"
              onClick={(event) => cycle(event.currentTarget)}
              aria-label={t`Toggle dark mode`}
              title={t`Toggle dark mode`}
            >
              {resolved === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </Button>

            <Button
              variant="solid"
              size="sm"
              className="max-lg:w-8 max-lg:px-0"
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

      <SearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        apps={apps}
        inputRef={searchInputRef}
      />
    </>
  );
};
