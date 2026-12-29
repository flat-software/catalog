import {Trans, useLingui} from "@lingui/react/macro";
import {ChevronLeft, ChevronRight, Maximize2, X} from "lucide-react";
import {type FC, useCallback, useEffect, useMemo, useRef, useState} from "react";
import tiwi from "tiwi";
import type {CatalogScreenshot} from "../data/types";
import {useLocale} from "../lib/i18n";
import {useTheme} from "../lib/theme";
import {ButtonBase} from "./ui/Button";
import {BareDialog, DialogClose} from "./ui/Dialog";

interface ScreenshotGalleryProps {
  appName: string;
  screenshots: CatalogScreenshot[];
}

const Stage = tiwi.div`
  relative
  overflow-hidden
  rounded-2xl
  border
  border-stone-200
  bg-zinc-950
  shadow-sm
  dark:border-zinc-800
`;

const StageFrame = tiwi.div`
  group
  relative
  aspect-[16/10]
  w-full
  overflow-hidden
  bg-gradient-to-b
  from-zinc-900
  to-zinc-950
`;

const ScrollTrack = tiwi.div`
  flex
  size-full
  gap-4
  overflow-x-auto
  overflow-y-hidden
  snap-x
  snap-mandatory
  overscroll-x-contain
  [scrollbar-width:none]
  [&::-webkit-scrollbar]:hidden
`;

const Slide = tiwi.div`
  relative
  size-full
  shrink-0
  basis-full
  snap-center
  snap-always
`;

const StageImage = tiwi.img`
  size-full
  object-contain
  cursor-zoom-in
  select-none
`;

const LightboxTrack = tiwi.div`
  pointer-events-auto
  flex
  size-full
  gap-4
  overflow-x-auto
  overflow-y-hidden
  snap-x
  snap-mandatory
  overscroll-x-contain
  [scrollbar-width:none]
  [&::-webkit-scrollbar]:hidden
`;

const LightboxSlide = tiwi.div`
  flex
  size-full
  shrink-0
  basis-full
  snap-center
  snap-always
  items-center
  justify-center
  px-4
  py-16
  sm:px-14
`;

const NavArrow = tiwi(ButtonBase)`
  absolute
  top-1/2
  -translate-y-1/2
  z-10
  size-9
  rounded-full
  bg-black/55
  text-white
  backdrop-blur-sm
  hover:bg-black/80
  opacity-0
  group-hover:opacity-100
  group-focus-within:opacity-100
  focus-visible:opacity-100
  transition-[opacity,background-color]
  duration-150
  ${{
    side: {
      left: `left-3`,
      right: `right-3`,
    },
  }}
`;

const ExpandButton = tiwi(ButtonBase)`
  absolute
  top-3
  right-3
  z-10
  gap-1.5
  rounded-full
  bg-black/55
  px-3
  py-1.5
  text-xs
  font-medium
  text-white
  backdrop-blur-sm
  hover:bg-black/80
  opacity-0
  group-hover:opacity-100
  group-focus-within:opacity-100
  focus-visible:opacity-100
  transition-[opacity,background-color]
  duration-150
`;

const CaptionBar = tiwi.div`
  flex
  items-center
  justify-between
  gap-3
  border-t
  border-stone-200
  bg-white
  px-4
  py-2.5
  text-xs
  text-zinc-600
  dark:border-zinc-800
  dark:bg-zinc-900
  dark:text-zinc-300
`;

const ResolutionPill = tiwi.span`
  shrink-0
  rounded-md
  bg-stone-100
  px-2
  py-0.5
  font-mono
  text-[11px]
  text-zinc-500
  dark:bg-zinc-800
  dark:text-zinc-400
`;

const ThumbStrip = tiwi.div`
  mt-3
  flex
  gap-2.5
  overflow-x-auto
  pb-1
`;

const ThumbButton = tiwi(ButtonBase)`
  relative
  h-16
  w-26
  shrink-0
  overflow-hidden
  rounded-xl
  border-2
  bg-zinc-900
  transition-all
  ${{
    active: `border-coral-600 ring-2 ring-coral-500/25`,
    inactive: `border-stone-200 dark:border-zinc-800 opacity-75 hover:opacity-100`,
  }}
`;

const LightboxCloseBtn = tiwi(ButtonBase)`
  pointer-events-auto
  absolute
  top-5
  right-5
  z-10
  size-10
  rounded-full
  bg-white/10
  text-white/80
  backdrop-blur-sm
  hover:bg-white/25
  hover:text-white
`;

const LightboxNavArrow = tiwi(ButtonBase)`
  pointer-events-auto
  absolute
  top-1/2
  -translate-y-1/2
  z-10
  size-11
  rounded-full
  bg-white/10
  text-white/80
  backdrop-blur-sm
  hover:bg-white/25
  hover:text-white
  ${{
    side: {
      left: `left-4 sm:left-6`,
      right: `right-4 sm:right-6`,
    },
  }}
`;

const LightboxCaption = tiwi.div`
  pointer-events-auto
  absolute
  bottom-5
  left-1/2
  -translate-x-1/2
  z-10
  flex
  max-w-[min(90vw,42rem)]
  items-center
  gap-3
  rounded-full
  bg-black/65
  px-4
  py-2
  text-xs
  text-white/90
  ring-1
  ring-white/15
  backdrop-blur-md
`;

function orderScreenshotsByTheme(
  screenshots: CatalogScreenshot[],
  theme: "light" | "dark"
): CatalogScreenshot[] {
  const matched: CatalogScreenshot[] = [];
  const rest: CatalogScreenshot[] = [];
  for (const shot of screenshots) {
    if (shot.theme === theme) {
      matched.push(shot);
    } else {
      rest.push(shot);
    }
  }
  return matched.length > 0 ? [...matched, ...rest] : screenshots;
}

export const ScreenshotGallery: FC<ScreenshotGalleryProps> = ({
  appName,
  screenshots,
}) => {
  const {locale} = useLocale();
  const {t} = useLingui();
  const {resolved} = useTheme();
  const orderedScreenshots = useMemo(
    () => orderScreenshotsByTheme(screenshots, resolved),
    [screenshots, resolved]
  );
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const lightboxTrackRef = useRef<HTMLDivElement | null>(null);
  const thumbRefs = useRef<(HTMLElement | null)[]>([]);
  const scrollRafRef = useRef<number | null>(null);
  const lightboxRafRef = useRef<number | null>(null);
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<number | null>(null);
  const indexRef = useRef(index);
  indexRef.current = index;

  const hasMultiple = orderedScreenshots.length > 1;
  const count = orderedScreenshots.length;

  const getSlideOffset = (el: HTMLDivElement, target: number): number => {
    const child = el.children[target] as HTMLElement | undefined;
    if (child) {
      return child.offsetLeft;
    }
    return target * el.clientWidth;
  };

  const getNearestSlideIndex = (el: HTMLDivElement): number => {
    const scrollLeft = el.scrollLeft;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < el.children.length; i += 1) {
      const child = el.children[i] as HTMLElement;
      const dist = Math.abs(child.offsetLeft - scrollLeft);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return Math.max(0, Math.min(count - 1, bestIdx));
  };

  const scrollTrackTo = useCallback(
    (el: HTMLDivElement | null, target: number, behavior: ScrollBehavior) => {
      if (!el || el.clientWidth <= 0) {
        return;
      }
      el.scrollTo({left: getSlideOffset(el, target), behavior});
    },
    []
  );

  const goTo = useCallback(
    (target: number, behavior: ScrollBehavior = "smooth") => {
      if (count === 0) {
        return;
      }
      const normalized = ((target % count) + count) % count;
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
        programmaticTimerRef.current = null;
      }
      programmaticTargetRef.current = normalized;
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticTargetRef.current = null;
        programmaticTimerRef.current = null;
      }, 600);

      indexRef.current = normalized;
      setIndex(normalized);
      if (lightboxOpen) {
        scrollTrackTo(lightboxTrackRef.current, normalized, behavior);
        scrollTrackTo(trackRef.current, normalized, "instant");
      } else {
        scrollTrackTo(trackRef.current, normalized, behavior);
      }
    },
    [count, lightboxOpen, scrollTrackTo]
  );

  useEffect(() => {
    setIndex(0);
    if (trackRef.current) {
      trackRef.current.scrollLeft = 0;
    }
    if (lightboxTrackRef.current) {
      lightboxTrackRef.current.scrollLeft = 0;
    }
  }, [resolved, screenshots]);

  // Keep active slide aligned if the viewport resizes
  useEffect(() => {
    const onResize = () => {
      scrollTrackTo(trackRef.current, indexRef.current, "instant");
      if (lightboxOpen) {
        scrollTrackTo(lightboxTrackRef.current, indexRef.current, "instant");
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
    };
  }, [lightboxOpen, scrollTrackTo]);

  // Initialize lightbox scroll position to the currently active slide on open
  useEffect(() => {
    if (!lightboxOpen) {
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      scrollTrackTo(lightboxTrackRef.current, indexRef.current, "instant");
    });
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [lightboxOpen, scrollTrackTo]);

  // Keep the active thumbnail visible in the strip
  useEffect(() => {
    const btn = thumbRefs.current[index];
    btn?.scrollIntoView({block: "nearest", inline: "nearest", behavior: "smooth"});
  }, [index]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      if (lightboxRafRef.current !== null) {
        window.cancelAnimationFrame(lightboxRafRef.current);
      }
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hasMultiple) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      // If another modal dialog (e.g. Search, License, Embed) is open, let it own keyboard input
      if (!lightboxOpen && document.querySelector('[role="dialog"]')) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(indexRef.current - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(indexRef.current + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [lightboxOpen, hasMultiple, goTo]);

  const clearProgrammatic = () => {
    programmaticTargetRef.current = null;
    if (programmaticTimerRef.current !== null) {
      window.clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
  };

  const handleTrackScroll = () => {
    if (lightboxOpen || scrollRafRef.current !== null) {
      return;
    }
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = trackRef.current;
      if (!el || el.clientWidth <= 0) {
        return;
      }
      if (programmaticTargetRef.current !== null) {
        const targetOffset = getSlideOffset(el, programmaticTargetRef.current);
        if (Math.abs(el.scrollLeft - targetOffset) <= 2) {
          programmaticTargetRef.current = null;
          if (programmaticTimerRef.current !== null) {
            window.clearTimeout(programmaticTimerRef.current);
            programmaticTimerRef.current = null;
          }
        }
        return;
      }
      const nextIdx = getNearestSlideIndex(el);
      if (nextIdx !== indexRef.current) {
        setIndex(nextIdx);
      }
    });
  };

  const handleLightboxScroll = () => {
    if (!lightboxOpen || lightboxRafRef.current !== null) {
      return;
    }
    lightboxRafRef.current = window.requestAnimationFrame(() => {
      lightboxRafRef.current = null;
      const el = lightboxTrackRef.current;
      if (!el || el.clientWidth <= 0) {
        return;
      }
      if (programmaticTargetRef.current !== null) {
        const targetOffset = getSlideOffset(el, programmaticTargetRef.current);
        if (Math.abs(el.scrollLeft - targetOffset) <= 2) {
          programmaticTargetRef.current = null;
          if (programmaticTimerRef.current !== null) {
            window.clearTimeout(programmaticTimerRef.current);
            programmaticTimerRef.current = null;
          }
        }
        return;
      }
      const nextIdx = getNearestSlideIndex(el);
      if (nextIdx !== indexRef.current) {
        setIndex(nextIdx);
        scrollTrackTo(trackRef.current, nextIdx, "instant");
      }
    });
  };

  if (orderedScreenshots.length === 0) {
    return null;
  }

  const getCaption = (shot: CatalogScreenshot, i: number) =>
    shot.captions[locale] ?? shot.captions.en ?? `${appName} screenshot ${i + 1}`;

  const current = orderedScreenshots[index] ?? orderedScreenshots[0];
  const caption = getCaption(current, index);

  const prev = () => goTo(index - 1);
  const next = () => goTo(index + 1);

  return (
    <div>
      <Stage>
        <StageFrame>
          <ScrollTrack
            ref={trackRef}
            onScroll={hasMultiple ? handleTrackScroll : undefined}
            onWheel={clearProgrammatic}
            onTouchStart={clearProgrammatic}
            aria-label={`${appName} screenshots`}
          >
            {orderedScreenshots.map((shot, i) => {
              const shotCaption = getCaption(shot, i);
              return (
                <Slide key={shot.path}>
                  <StageImage
                    src={shot.path}
                    alt={shotCaption}
                    draggable={false}
                    loading={i === 0 ? "eager" : "lazy"}
                    onClick={() => setLightboxOpen(true)}
                  />
                </Slide>
              );
            })}
          </ScrollTrack>
          <ExpandButton
            onClick={() => setLightboxOpen(true)}
            aria-label={t`Zoom`}
          >
            <Maximize2 size={13} />
            <span>
              <Trans>Zoom</Trans>
            </span>
          </ExpandButton>
          {hasMultiple ? (
            <>
              <NavArrow $side="left" onClick={prev} aria-label="Previous screenshot">
                <ChevronLeft size={18} />
              </NavArrow>
              <NavArrow $side="right" onClick={next} aria-label="Next screenshot">
                <ChevronRight size={18} />
              </NavArrow>
            </>
          ) : null}
        </StageFrame>
        <CaptionBar>
          <span className="truncate">{caption}</span>
          <div className="flex items-center gap-2 shrink-0">
            {hasMultiple ? (
              <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                {index + 1} / {orderedScreenshots.length}
              </span>
            ) : null}
            {current.width && current.height ? (
              <ResolutionPill>
                {current.width}×{current.height}
              </ResolutionPill>
            ) : null}
          </div>
        </CaptionBar>
      </Stage>

      {hasMultiple ? (
        <ThumbStrip>
          {orderedScreenshots.map((shot, i) => (
            <ThumbButton
              key={shot.path}
              ref={(el) => {
                thumbRefs.current[i] = el;
              }}
              onClick={() => goTo(i)}
              $active={i === index}
              $inactive={i !== index}
              aria-label={`Screenshot ${i + 1}`}
              aria-pressed={i === index}
            >
              <img
                src={shot.path}
                alt=""
                loading="lazy"
                draggable={false}
                className="size-full object-cover"
              />
            </ThumbButton>
          ))}
        </ThumbStrip>
      ) : null}

      <BareDialog
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        ariaLabel={caption}
      >
        <DialogClose
          aria-label="Close fullscreen preview"
          render={<LightboxCloseBtn />}
        >
          <X size={20} />
        </DialogClose>

        {hasMultiple ? (
          <>
            <LightboxNavArrow
              $side="left"
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              aria-label="Previous screenshot"
            >
              <ChevronLeft size={22} />
            </LightboxNavArrow>
            <LightboxNavArrow
              $side="right"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              aria-label="Next screenshot"
            >
              <ChevronRight size={22} />
            </LightboxNavArrow>
          </>
        ) : null}

        <LightboxTrack
          ref={lightboxTrackRef}
          onScroll={hasMultiple ? handleLightboxScroll : undefined}
          onWheel={clearProgrammatic}
          onTouchStart={clearProgrammatic}
        >
          {orderedScreenshots.map((shot, i) => (
            <LightboxSlide
              key={shot.path}
              onClick={() => setLightboxOpen(false)}
            >
              <img
                src={shot.path}
                alt={getCaption(shot, i)}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                className="max-h-[82vh] max-w-[92vw] sm:max-w-[84vw] rounded-xl object-contain shadow-2xl select-none"
              />
            </LightboxSlide>
          ))}
        </LightboxTrack>

        <LightboxCaption onClick={(e) => e.stopPropagation()}>
          <span className="truncate">{caption}</span>
          {hasMultiple ? (
            <span className="shrink-0 font-mono text-[11px] text-white/65">
              {index + 1} / {orderedScreenshots.length}
            </span>
          ) : null}
        </LightboxCaption>
      </BareDialog>
    </div>
  );
};
