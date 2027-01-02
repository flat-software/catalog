import {Dialog as BaseDialog} from "@base-ui/react/dialog";
import {Plural, Trans, useLingui} from "@lingui/react/macro";
import {useNavigate} from "@tanstack/react-router";
import {Building2, CornerDownLeft, Search, X} from "lucide-react";
import {
  type FC,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import tiwi from "tiwi";
import type {CatalogAppSummary, TierBadgeId} from "../data/types";
import {CATEGORY_LABELS, TIER_LABELS, useLocale} from "../lib/i18n";
import {AppIcon} from "./AppIcon";
import {TierBadge} from "./TierBadge";
import {ButtonBase} from "./ui/Button";

interface SearchModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly apps: CatalogAppSummary[];
  readonly inputRef?: RefObject<HTMLInputElement | null>;
}

interface SearchPublisherItem {
  slug: string;
  name: string;
  appCount: number;
  icons: string[];
  darkIcons: (string | null)[];
  categories: string[];
}

type SearchResultItem =
  | {kind: "app"; key: string; app: CatalogAppSummary}
  | {kind: "publisher"; key: string; publisher: SearchPublisherItem};

const TIER_ORDER: Record<TierBadgeId, number> = {
  gold: 0,
  silver: 1,
  compatible: 2,
  pending: 3,
};

const Backdrop = tiwi(BaseDialog.Backdrop)`
  fixed
  inset-0
  z-50
  bg-zinc-950/35 dark:bg-black/60
  backdrop-blur-xs
  transition-opacity
  duration-150
  ease-out
  data-starting-style:opacity-0
  data-ending-style:opacity-0
  data-ending-style:duration-120
  data-ending-style:ease-in
`;

const Popup = tiwi(BaseDialog.Popup)`
  fixed
  top-[5dvh]
  sm:top-[14vh]
  left-1/2
  z-50
  -translate-x-1/2
  flex
  max-h-[82dvh]
  sm:max-h-[70vh]
  w-[calc(100vw-1.5rem)]
  max-w-xl
  flex-col
  overflow-hidden
  rounded-[10px]
  bg-panel
  text-ink
  ring-1
  ring-rule
  shadow-dialog
  outline-none
  transition-[transform,opacity]
  duration-150
  ease-out
  data-starting-style:scale-[0.98]
  data-starting-style:opacity-0
  data-ending-style:scale-[0.98]
  data-ending-style:opacity-0
  data-ending-style:duration-120
  data-ending-style:ease-in
`;

const InputRow = tiwi.div`
  flex
  items-center
  gap-3
  border-b
  border-rule
  focus-within:border-coral-500/60 focus-within:[&_svg:first-child]:text-accent
  px-5
  py-4
`;

const SearchInput = tiwi.input`
  flex-1
  min-w-0
  bg-transparent
  text-base
  text-ink
  text-ellipsis
  placeholder:text-muted
  outline-none
`;

const ClearBtn = tiwi(ButtonBase)`
  rounded-md
  p-1
  text-zinc-400
  hover:bg-stone-100
  hover:text-zinc-700
  dark:hover:bg-zinc-800
  dark:hover:text-zinc-200
`;

const EscBtn = tiwi(BaseDialog.Close)`
  inline-flex
  cursor-pointer
  items-center
  rounded-md
  border
  border-stone-200
  bg-stone-50
  px-1.5
  py-0.5
  font-mono
  text-[11px]
  font-medium
  text-zinc-500
  hover:border-stone-300
  hover:text-zinc-800
  outline-none
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  dark:border-zinc-700
  dark:bg-zinc-800/80
  dark:text-zinc-400
  dark:hover:border-zinc-600
  dark:hover:text-zinc-200
  transition-colors
`;

const ResultsBody = tiwi.div`
  flex-1
  overflow-y-auto
  p-2
`;

const GroupHeading = tiwi.div`
  px-3
  pt-3
  pb-2
  text-xs
  font-medium
  text-muted
`;

const ResultRow = tiwi(ButtonBase)`
  flex
  w-full
  items-center
  justify-between
  gap-3
  rounded-[12px]
  border
  px-2.5
  py-2.5
  text-left
  transition-[background-color,border-color,box-shadow]
  duration-120
  ${{
    active: `border-coral-600/20 bg-linear-to-r from-[#fff3ee] via-[#fcf7f4] to-[#f8f7f3] text-ink shadow-[0_1px_3px_rgb(182_61_46/8%),inset_0_1px_rgb(255_255_255/85%)] dark:border-coral-500/25 dark:bg-linear-to-r dark:from-[#2a1f22] dark:via-[#212028] dark:to-[#1d212b] dark:shadow-[inset_0_1px_rgb(253_124_92/14%),0_4px_12px_-6px_rgb(0_0_0/55%)]`,
    inactive: `border-transparent text-zinc-800 hover:bg-stone-50/70 dark:text-zinc-200 dark:hover:bg-zinc-800/30`,
  }}
`;

const ResultMain = tiwi.div`
  flex
  min-w-0
  flex-1
  items-center
  gap-3
`;

const ResultText = tiwi.div`
  min-w-0
  flex-1
`;

const ResultTitle = tiwi.div`
  truncate
  text-sm
  font-semibold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const ResultSummary = tiwi.div`
  mt-0.5
  truncate
  text-[13px]
  text-muted
`;

const ResultMeta = tiwi.div`
  flex
  shrink-0
  items-center
  gap-2
`;

const EnterHint = tiwi.span`
  hidden
  sm:inline-flex
  size-5
  shrink-0
  items-center
  justify-center
  text-accent/80
  transition-opacity
  duration-100
  ${{
    visible: `opacity-100`,
    hidden: `opacity-0`,
  }}
`;

const PublisherThumb = tiwi.div`
  size-10
  shrink-0
  rounded-xl
  border
  border-stone-200
  bg-stone-100/80
  dark:border-zinc-700
  dark:bg-zinc-800/80
  grid
  auto-rows-fr
  place-items-center
  ${{
    multi: `grid-cols-2 gap-1 p-1.5`,
    single: `grid-cols-1`,
  }}
`;

const PublisherCount = tiwi.span`
  text-xs
  font-medium
  text-muted
`;

const EmptyBox = tiwi.div`
  px-6
  py-10
  text-center
`;

const FooterBar = tiwi.div`
  flex
  flex-wrap
  items-center
  justify-between
  gap-3
  border-t
  border-rule
  bg-canvas/70
  px-5
  py-3
  text-xs
  text-muted
`;

const HintGroup = tiwi.div`
  flex
  items-center
  gap-3
`;

const HintItem = tiwi.span`
  inline-flex
  items-center
  gap-1.5
`;

const Kbd = tiwi.kbd`
  inline-flex
  items-center
  justify-center
  rounded border border-rule
  bg-panel
  px-1.5
  py-0.5
  font-mono
  text-[11px]
  text-ink
`;

function scoreAppMatch(
  app: CatalogAppSummary,
  tokens: string[],
  localizedSummary: string,
  localizedCategory: string,
  localizedTier: string,
  offlineLabel: string,
  locale: string
): number {
  const nameLower = app.name.toLowerCase();
  const idLower = app.id.toLowerCase();
  const slugLower = app.slug.toLowerCase();
  const devLower = app.developer.toLowerCase();
  const catLower = `${app.category.toLowerCase()} ${localizedCategory.toLowerCase()}`;
  const summaryLower = `${app.summary.toLowerCase()} ${localizedSummary.toLowerCase()}`;
  const keywordList = [
    ...(app.keywords ?? []),
    ...(app.keywords_i18n?.[locale] ?? []),
  ].map((k) => k.toLowerCase());
  const keywordsLower = keywordList.join(" ");
  const tagsLower = [
    app.badge,
    localizedTier.toLowerCase(),
    app.provenance,
    ...app.arches.map((a) => (a === "aarch64" ? "aarch64 arm64" : a.toLowerCase())),
    !app.network_access ? `offline ${offlineLabel.toLowerCase()}` : "",
    app.github_repo?.toLowerCase() ?? "",
  ].join(" ");

  const haystack = `${nameLower} ${idLower} ${slugLower} ${devLower} ${catLower} ${keywordsLower} ${summaryLower} ${tagsLower}`;
  for (const token of tokens) {
    if (!haystack.includes(token)) {
      return -1;
    }
  }

  let score = 0;
  const fullQuery = tokens.join(" ");
  if (nameLower === fullQuery || slugLower === fullQuery || idLower === fullQuery) {
    score += 120;
  } else if (nameLower.startsWith(fullQuery)) {
    score += 80;
  } else if (nameLower.includes(fullQuery)) {
    score += 55;
  } else if (keywordList.includes(fullQuery)) {
    score += 28;
  }

  for (const token of tokens) {
    if (nameLower.startsWith(token)) score += 30;
    else if (nameLower.includes(token)) score += 20;
    else if (keywordList.some((k) => k === token)) score += 16;
    else if (devLower.includes(token) || idLower.includes(token)) score += 14;
    else if (keywordList.some((k) => k.startsWith(token) || k.includes(token))) score += 11;
    else if (catLower.includes(token) || tagsLower.includes(token)) score += 10;
    else if (summaryLower.includes(token)) score += 6;
  }

  score += (3 - TIER_ORDER[app.badge]) * 2;
  return score;
}

function scorePublisherMatch(
  pub: SearchPublisherItem,
  tokens: string[],
  localizedCategories: string
): number {
  const nameLower = pub.name.toLowerCase();
  const slugLower = pub.slug.toLowerCase();
  const haystack = `${nameLower} ${slugLower} ${localizedCategories}`;

  for (const token of tokens) {
    if (!haystack.includes(token)) {
      return -1;
    }
  }

  const fullQuery = tokens.join(" ");
  let score = pub.appCount * 3;
  if (nameLower === fullQuery || slugLower === fullQuery) score += 100;
  else if (nameLower.startsWith(fullQuery)) score += 65;
  else if (nameLower.includes(fullQuery)) score += 40;
  return score;
}

export const SearchModal: FC<SearchModalProps> = ({
  open,
  onOpenChange,
  apps,
  inputRef: externalInputRef,
}) => {
  const {locale} = useLocale();
  const {i18n, t} = useLingui();
  const navigate = useNavigate();
  const listboxId = useId();
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalInputRef;
  const optionRefs = useRef<Map<string, HTMLElement>>(new Map());

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const publishers = useMemo<SearchPublisherItem[]>(() => {
    const map = new Map<string, CatalogAppSummary[]>();
    for (const app of apps) {
      const list = map.get(app.publisher_slug) ?? [];
      list.push(app);
      map.set(app.publisher_slug, list);
    }
    const items: SearchPublisherItem[] = [];
    for (const [slug, group] of map.entries()) {
      const name = group[0].developer || group[0].id;
      const iconApps = group.filter((a) => Boolean(a.icon_path)).slice(0, 4);
      const icons = iconApps.map((a) => a.icon_path as string);
      const darkIcons = iconApps.map((a) => a.icon_dark_path ?? null);
      const categories = [...new Set(group.map((a) => a.category))];
      items.push({
        slug,
        name,
        appCount: group.length,
        icons,
        darkIcons,
        categories,
      });
    }
    return items.sort((a, b) => b.appCount - a.appCount || a.name.localeCompare(b.name));
  }, [apps]);

  const {appResults, publisherResults} = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      const featuredApps = [...apps]
        .sort((a, b) => {
          const tierDiff = TIER_ORDER[a.badge] - TIER_ORDER[b.badge];
          if (tierDiff !== 0) return tierDiff;
          const starDiff = (b.github_stars ?? -1) - (a.github_stars ?? -1);
          if (starDiff !== 0) return starDiff;
          return a.name.localeCompare(b.name);
        })
        .slice(0, 8);
      return {
        appResults: featuredApps,
        publisherResults: publishers.slice(0, 4),
      };
    }

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const offlineLabel = t`Works offline`;
    const matchedApps = apps
      .map((app) => {
        const localizedSummary = app.summaries[locale] ?? app.summary;
        const localizedCategory = CATEGORY_LABELS[app.category]
          ? i18n._(CATEGORY_LABELS[app.category])
          : app.category;
        const localizedTier = i18n._(TIER_LABELS[app.badge]);
        const score = scoreAppMatch(
          app,
          tokens,
          localizedSummary,
          localizedCategory,
          localizedTier,
          offlineLabel,
          locale
        );
        return {app, score};
      })
      .filter((entry) => entry.score >= 0)
      .sort((a, b) => b.score - a.score || a.app.name.localeCompare(b.app.name))
      .map((entry) => entry.app);

    const matchedPublishers = publishers
      .map((pub) => {
        const localizedCats = pub.categories
          .map((cat) => {
            const loc = CATEGORY_LABELS[cat] ? i18n._(CATEGORY_LABELS[cat]) : cat;
            return `${cat.toLowerCase()} ${loc.toLowerCase()}`;
          })
          .join(" ");
        const score = scorePublisherMatch(pub, tokens, localizedCats);
        return {pub, score};
      })
      .filter((entry) => entry.score >= 0)
      .sort((a, b) => b.score - a.score || a.pub.name.localeCompare(b.pub.name))
      .slice(0, 6)
      .map((entry) => entry.pub);

    return {
      appResults: matchedApps,
      publisherResults: matchedPublishers,
    };
  }, [apps, publishers, query, locale, i18n]);

  const flatItems = useMemo<SearchResultItem[]>(() => {
    return [
      ...appResults.map((app) => ({kind: "app" as const, key: `app:${app.id}`, app})),
      ...publisherResults.map((publisher) => ({
        kind: "publisher" as const,
        key: `pub:${publisher.slug}`,
        publisher,
      })),
    ];
  }, [appResults, publisherResults]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(-1);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(query.trim().length > 0 ? 0 : -1);
  }, [query]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const activeItem = flatItems[activeIndex];
    if (!activeItem) return;
    const node = optionRefs.current.get(activeItem.key);
    node?.scrollIntoView({block: "nearest"});
  }, [activeIndex, flatItems]);

  const selectItem = (item: SearchResultItem) => {
    onOpenChange(false);
    if (item.kind === "app") {
      void navigate({
        to: "/apps/$appId",
        params: {appId: item.app.slug.toLowerCase()},
      });
    } else {
      void navigate({
        to: "/publishers/$slug",
        params: {slug: item.publisher.slug},
      });
    }
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (flatItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < 0 ? 0 : (prev + 1) % flatItems.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev < 0 ? flatItems.length - 1 : (prev - 1 + flatItems.length) % flatItems.length
      );
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(flatItems.length - 1);
    } else if (e.key === "Enter") {
      const target = activeIndex >= 0 ? flatItems[activeIndex] : undefined;
      if (target) {
        e.preventDefault();
        selectItem(target);
      }
    }
  };

  const activeItem = activeIndex >= 0 ? flatItems[activeIndex] : undefined;
  const hasQuery = query.trim().length > 0;
  const pubOffset = appResults.length;

  const triggerLabel = t`Search apps and publishers`;
  const searchPlaceholder = t`Search apps, publishers, categories, or App IDs…`;

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <Backdrop />
        <Popup initialFocus={inputRef}>
          <BaseDialog.Title className="sr-only">{triggerLabel}</BaseDialog.Title>

          <InputRow>
            <Search size={17} className="shrink-0 text-zinc-400 dark:text-zinc-500" />
            <SearchInput
              ref={inputRef}
              type="text"
              enterKeyHint="search"
              autoCorrect="off"
              autoCapitalize="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              role="combobox"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-activedescendant={activeItem ? `${listboxId}-${activeItem.key}` : undefined}
              autoComplete="off"
              spellCheck={false}
            />
            {query ? (
              <ClearBtn
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label={t`Clear search`}
              >
                <X size={14} />
              </ClearBtn>
            ) : null}
            <EscBtn aria-label={t`Close`}>ESC</EscBtn>
          </InputRow>

          <ResultsBody id={listboxId} role="listbox" aria-label={triggerLabel}>
            {flatItems.length === 0 ? (
              <EmptyBox>
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  <Trans>No matching apps or publishers</Trans>
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <Trans>Try another name, category, or App ID.</Trans>
                </p>
              </EmptyBox>
            ) : (
              <>
                {appResults.length > 0 ? (
                  <div>
                    <GroupHeading>
                      {hasQuery ? (
                        <Trans>Apps</Trans>
                      ) : (
                        <Trans>Featured Apps</Trans>
                      )}
                    </GroupHeading>
                    {appResults.map((app, index) => {
                      const itemKey = `app:${app.id}`;
                      const isActive = index === activeIndex;
                      const localizedSummary = app.summaries[locale] ?? app.summary;
                      return (
                        <ResultRow
                          key={itemKey}
                          id={`${listboxId}-${itemKey}`}
                          role="option"
                          tabIndex={-1}
                          aria-selected={isActive}
                          $active={isActive}
                          $inactive={!isActive}
                          ref={(node) => {
                            if (node) {
                              optionRefs.current.set(itemKey, node);
                            } else {
                              optionRefs.current.delete(itemKey);
                            }
                          }}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => selectItem({kind: "app", key: itemKey, app})}
                        >
                          <ResultMain>
                            <AppIcon
                              src={app.icon_path}
                              darkSrc={app.icon_dark_path}
                              name={app.name}
                              size="sm"
                            />
                            <ResultText>
                              <ResultTitle>{app.name}</ResultTitle>
                              <ResultSummary>{localizedSummary}</ResultSummary>
                            </ResultText>
                          </ResultMain>
                          <ResultMeta>
                            <TierBadge tier={app.badge} size="sm" />
                            <EnterHint $visible={isActive} $hidden={!isActive} aria-hidden="true">
                              <CornerDownLeft size={13} className="-translate-y-[0.5px]" />
                            </EnterHint>
                          </ResultMeta>
                        </ResultRow>
                      );
                    })}
                  </div>
                ) : null}

                {publisherResults.length > 0 ? (
                  <div>
                    <GroupHeading>
                      <Trans>Publishers</Trans>
                    </GroupHeading>
                    {publisherResults.map((pub, idx) => {
                      const globalIndex = pubOffset + idx;
                      const itemKey = `pub:${pub.slug}`;
                      const isActive = globalIndex === activeIndex;
                      const localizedCats = pub.categories
                        .map((cat) =>
                          CATEGORY_LABELS[cat] ? i18n._(CATEGORY_LABELS[cat]) : cat
                        )
                        .join(" · ");
                      const isMulti = pub.icons.length > 1;

                      return (
                        <ResultRow
                          key={itemKey}
                          id={`${listboxId}-${itemKey}`}
                          role="option"
                          tabIndex={-1}
                          aria-selected={isActive}
                          $active={isActive}
                          $inactive={!isActive}
                          ref={(node) => {
                            if (node) {
                              optionRefs.current.set(itemKey, node);
                            } else {
                              optionRefs.current.delete(itemKey);
                            }
                          }}
                          onMouseEnter={() => setActiveIndex(globalIndex)}
                          onClick={() =>
                            selectItem({kind: "publisher", key: itemKey, publisher: pub})
                          }
                        >
                          <ResultMain>
                            {isMulti ? (
                              <PublisherThumb $multi $single={false}>
                                {pub.icons.slice(0, 4).map((icon, iconIdx) => (
                                  <AppIcon
                                    key={icon}
                                    src={icon}
                                    darkSrc={pub.darkIcons[iconIdx]}
                                    name={pub.name}
                                    size="sm"
                                    className="size-full!"
                                  />
                                ))}
                              </PublisherThumb>
                            ) : pub.icons[0] ? (
                              <AppIcon
                                src={pub.icons[0]}
                                darkSrc={pub.darkIcons[0]}
                                name={pub.name}
                                size="sm"
                              />
                            ) : (
                              <PublisherThumb $single $multi={false}>
                                <Building2 size={16} className="text-zinc-400" />
                              </PublisherThumb>
                            )}
                            <ResultText>
                              <ResultTitle>{pub.name}</ResultTitle>
                              {localizedCats ? <ResultSummary>{localizedCats}</ResultSummary> : null}
                            </ResultText>
                          </ResultMain>
                          <ResultMeta>
                            <PublisherCount>
                              <Plural value={pub.appCount} one="# app" other="# apps" />
                            </PublisherCount>
                            <EnterHint $visible={isActive} $hidden={!isActive} aria-hidden="true">
                              <CornerDownLeft size={13} className="-translate-y-[0.5px]" />
                            </EnterHint>
                          </ResultMeta>
                        </ResultRow>
                      );
                    })}
                  </div>
                ) : null}
              </>
            )}
          </ResultsBody>

          <FooterBar>
            <HintGroup>
              <HintItem>
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                <span>
                  <Trans>Navigate</Trans>
                </span>
              </HintItem>
              <HintItem>
                <Kbd>↵</Kbd>
                <span>
                  <Trans>Open</Trans>
                </span>
              </HintItem>
              <HintItem className="hidden sm:inline-flex">
                <Kbd>Esc</Kbd>
                <span>
                  <Trans>Close</Trans>
                </span>
              </HintItem>
            </HintGroup>
            {hasQuery ? (
              <span className="tabular-nums">
                <Plural value={flatItems.length} one="# result" other="# results" />
              </span>
            ) : null}
          </FooterBar>
        </Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
};
