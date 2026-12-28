import {Link} from "@tanstack/react-router";
import {Download, Globe, Moon, Sun} from "lucide-react";
import type {FC} from "react";
import tiwi from "tiwi";
import {
  LOCALE_LABELS,
  type Locale,
  SUPPORTED_LOCALES,
  useLocale,
} from "../lib/i18n";
import {useTheme} from "../lib/theme";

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
  gap-4
  px-4
  sm:px-6
`;

const BrandLink = tiwi(Link)`
  inline-flex
  items-center
  gap-2.5
  text-zinc-950
  dark:text-zinc-50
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
  items-center
  gap-2
`;

const LocaleWrap = tiwi.label`
  relative
  inline-flex
  h-9
  items-center
  gap-1.5
  rounded-full
  border
  border-stone-200
  bg-white
  px-2.5
  text-xs
  font-medium
  text-zinc-700
  hover:border-stone-300
  dark:border-zinc-800
  dark:bg-zinc-900
  dark:text-zinc-200
  dark:hover:border-zinc-700
  transition-colors
`;

const LocaleSelect = tiwi.select`
  appearance-none
  bg-transparent
  pr-1
  text-xs
  font-medium
  text-inherit
  focus:outline-none
  cursor-pointer
`;

const IconButton = tiwi.button`
  inline-flex
  size-9
  items-center
  justify-center
  rounded-full
  border
  border-stone-200
  bg-white
  text-zinc-700
  hover:border-stone-300
  hover:bg-stone-50
  dark:border-zinc-800
  dark:bg-zinc-900
  dark:text-zinc-200
  dark:hover:border-zinc-700
  dark:hover:bg-zinc-800
  transition-colors
  cursor-pointer
`;

const RepoDownloadButton = tiwi.a`
  inline-flex
  h-9
  items-center
  gap-1.5
  rounded-full
  bg-zinc-950
  px-3.5
  text-xs
  sm:text-sm
  font-medium
  text-white
  shadow-xs
  hover:bg-zinc-800
  dark:bg-zinc-100
  dark:text-zinc-950
  dark:hover:bg-white
  transition-colors
`;

export const Header: FC = () => {
  const {locale, setLocale, t} = useLocale();
  const {resolved, cycle} = useTheme();

  return (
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
          <NavLink to="/" activeOptions={{exact: true}}>
            {t.nav.catalog}
          </NavLink>
          <NavLink to="/publishers">{t.nav.publishers}</NavLink>
          <NavLink to="/tiers">{t.nav.tiers}</NavLink>
          <NavLink to="/setup">{t.nav.setup}</NavLink>
        </Nav>

        <Actions>
          <LocaleWrap>
            <Globe size={14} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
            <LocaleSelect
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              aria-label={t.nav.languageLabel}
            >
              {SUPPORTED_LOCALES.map((code) => (
                <option key={code} value={code} className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
                  {LOCALE_LABELS[code]}
                </option>
              ))}
            </LocaleSelect>
          </LocaleWrap>

          <IconButton
            type="button"
            onClick={cycle}
            aria-label={t.nav.themeLabel}
            title={t.nav.themeLabel}
          >
            {resolved === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </IconButton>

          <RepoDownloadButton href="/repo.flatpakrepo" download="flatport.flatpakrepo">
            <Download size={14} />
            <span className="hidden sm:inline">{t.nav.addRepo}</span>
          </RepoDownloadButton>
        </Actions>
      </Inner>
    </Bar>
  );
};
