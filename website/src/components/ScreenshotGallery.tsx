import {ChevronLeft, ChevronRight, Maximize2, X} from "lucide-react";
import {type FC, useState} from "react";
import tiwi from "tiwi";
import type {CatalogScreenshot} from "../data/types";
import {useLocale} from "../lib/i18n";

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

const NavArrow = tiwi.button`
  absolute
  top-1/2
  -translate-y-1/2
  inline-flex
  size-9
  items-center
  justify-center
  rounded-full
  bg-black/55
  text-white
  backdrop-blur-sm
  hover:bg-black/80
  transition-colors
  cursor-pointer
  ${{
    side: {
      left: `left-3`,
      right: `right-3`,
    },
  }}
`;

const ExpandButton = tiwi.button`
  absolute
  top-3
  right-3
  inline-flex
  items-center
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
  transition-colors
  cursor-pointer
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

const ThumbButton = tiwi.button`
  relative
  h-16
  w-26
  shrink-0
  overflow-hidden
  rounded-xl
  border-2
  bg-zinc-900
  transition-all
  cursor-pointer
  ${{
    active: `border-coral-600 ring-2 ring-coral-500/25`,
    inactive: `border-stone-200 dark:border-zinc-800 opacity-75 hover:opacity-100`,
  }}
`;

const Lightbox = tiwi.div`
  fixed
  inset-0
  z-50
  flex
  items-center
  justify-center
  bg-black/90
  p-4
  sm:p-8
  backdrop-blur-sm
`;

const CloseBtn = tiwi.button`
  absolute
  top-5
  right-5
  inline-flex
  size-10
  items-center
  justify-center
  rounded-full
  bg-white/15
  text-white
  hover:bg-white/25
  cursor-pointer
`;

export const ScreenshotGallery: FC<ScreenshotGalleryProps> = ({
  appName,
  screenshots,
}) => {
  const {locale, t} = useLocale();
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (screenshots.length === 0) {
    return null;
  }

  const current = screenshots[index] ?? screenshots[0];
  const caption =
    current.captions[locale] ?? current.captions.en ?? `${appName} screenshot ${index + 1}`;
  const hasMultiple = screenshots.length > 1;

  const prev = () => setIndex((i) => (i - 1 + screenshots.length) % screenshots.length);
  const next = () => setIndex((i) => (i + 1) % screenshots.length);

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
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={t.app.zoom}
          >
            <Maximize2 size={13} />
            <span>{current.retina ? t.app.retina : t.app.zoom}</span>
          </ExpandButton>
          {hasMultiple ? (
            <>
              <NavArrow type="button" $side="left" onClick={prev} aria-label="Previous screenshot">
                <ChevronLeft size={18} />
              </NavArrow>
              <NavArrow type="button" $side="right" onClick={next} aria-label="Next screenshot">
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
          {screenshots.map((shot, i) => (
            <ThumbButton
              key={shot.path}
              type="button"
              onClick={() => setIndex(i)}
              $active={i === index}
              $inactive={i !== index}
              aria-label={`Screenshot ${i + 1}`}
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

      {lightboxOpen ? (
        <Lightbox onClick={() => setLightboxOpen(false)}>
          <CloseBtn
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close fullscreen preview"
          >
            <X size={20} />
          </CloseBtn>
          <img
            src={current.path}
            alt={caption}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[94vw] rounded-xl object-contain shadow-2xl"
          />
        </Lightbox>
      ) : null}
    </div>
  );
};
