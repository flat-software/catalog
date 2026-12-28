import {ChevronLeft, ChevronRight, Maximize2, X} from "lucide-react";
import {type FC, useEffect, useMemo, useState} from "react";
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
  flex
  aspect-[16/10]
  w-full
  items-center
  justify-center
  bg-gradient-to-b
  from-zinc-900
  to-zinc-950
`;

const StageImage = tiwi.img`
  max-h-full
  max-w-full
  object-contain
  cursor-zoom-in
`;

const NavArrow = tiwi(ButtonBase)`
  absolute
  top-1/2
  -translate-y-1/2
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
  const {locale, t} = useLocale();
  const {resolved} = useTheme();
  const orderedScreenshots = useMemo(
    () => orderScreenshotsByTheme(screenshots, resolved),
    [screenshots, resolved]
  );
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const hasMultiple = orderedScreenshots.length > 1;

  useEffect(() => {
    setIndex(0);
  }, [resolved, screenshots]);

  useEffect(() => {
    if (!lightboxOpen || !hasMultiple) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setIndex((i) => (i - 1 + orderedScreenshots.length) % orderedScreenshots.length);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setIndex((i) => (i + 1) % orderedScreenshots.length);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen, hasMultiple, orderedScreenshots.length]);

  if (orderedScreenshots.length === 0) {
    return null;
  }

  const current = orderedScreenshots[index] ?? orderedScreenshots[0];
  const caption =
    current.captions[locale] ?? current.captions.en ?? `${appName} screenshot ${index + 1}`;

  const prev = () =>
    setIndex((i) => (i - 1 + orderedScreenshots.length) % orderedScreenshots.length);
  const next = () => setIndex((i) => (i + 1) % orderedScreenshots.length);

  return (
    <div>
      <Stage>
        <StageFrame>
          <StageImage
            src={current.path}
            alt={caption}
            onClick={() => setLightboxOpen(true)}
          />
          <ExpandButton
            onClick={() => setLightboxOpen(true)}
            aria-label={t.app.zoom}
          >
            <Maximize2 size={13} />
            <span>{t.app.zoom}</span>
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
          {current.width && current.height ? (
            <ResolutionPill>
              {current.width}×{current.height}
            </ResolutionPill>
          ) : null}
        </CaptionBar>
      </Stage>

      {hasMultiple ? (
        <ThumbStrip>
          {orderedScreenshots.map((shot, i) => (
            <ThumbButton
              key={shot.path}
              onClick={() => setIndex(i)}
              $active={i === index}
              $inactive={i !== index}
              aria-label={`Screenshot ${i + 1}`}
              aria-pressed={i === index}
            >
              <img
                src={shot.path}
                alt=""
                loading="lazy"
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

        <img
          src={current.path}
          alt={caption}
          className="pointer-events-auto max-h-[82vh] max-w-[92vw] sm:max-w-[84vw] rounded-xl object-contain shadow-2xl"
        />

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
