import {Trans, useLingui} from "@lingui/react/macro";
import {ChevronLeft, ChevronRight, Maximize2, Play, X} from "lucide-react";
import {type FC, useCallback, useEffect, useMemo, useRef, useState} from "react";
import tiwi from "tiwi";
import type {CatalogScreenshot, CatalogVideo} from "../data/types";
import {useLocale} from "../lib/i18n";
import {useTheme} from "../lib/theme";
import {ButtonBase} from "./ui/Button";
import {BareDialog, DialogClose} from "./ui/Dialog";

interface ScreenshotGalleryProps {
  appId?: string;
  appName: string;
  screenshots: CatalogScreenshot[];
  videos?: CatalogVideo[];
}

type GalleryItem =
  | {
      kind: "screenshot";
      key: string;
      shot: CatalogScreenshot;
      shotIndex: number;
    }
  | {
      kind: "video";
      key: string;
      video: CatalogVideo;
      videoIndex: number;
    };

const Stage = tiwi.div`
  min-w-0
`;

const StageFrame = tiwi.div`
  group
  relative
  aspect-[16/10]
  w-full
  overflow-hidden
  rounded-[8px]
  bg-wash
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
  flex
  size-full
  shrink-0
  basis-full
  items-center
  justify-center
  overflow-hidden
  rounded-[8px]
  snap-center
  snap-always
`;

const StageImage = tiwi.img`
  max-h-full
  max-w-full
  w-auto
  h-auto
  rounded-[8px]
  cursor-zoom-in
  select-none
`;

const VideoPosterSurface = tiwi.div`
  relative
  flex
  size-full
  items-center
  justify-center
  overflow-hidden
  rounded-[8px]
  bg-zinc-950
  cursor-pointer
`;

const VideoPlayBtn = tiwi(ButtonBase)`
  action-primary
  z-10
  size-14
  sm:size-17
  rounded-full
  hover:scale-105
  transition-[transform,background-color,box-shadow]
  duration-150
`;

const TrailerBadge = tiwi.div`
  pointer-events-none
  absolute
  top-3
  left-3
  z-10
  inline-flex
  items-center
  gap-1.5
  rounded-md
  border border-white/20
  bg-black/60
  px-2.5
  py-1.5
  text-xs
  font-medium
  text-white
  backdrop-blur-sm
`;

const ThumbPlayOverlay = tiwi.span`
  pointer-events-none
  absolute
  inset-0
  flex
  items-center
  justify-center
  bg-black/25
`;

const ThumbPlayDot = tiwi.span`
  action-primary
  flex
  size-6
  items-center
  justify-center
  rounded-full
`;

const ThumbDurationChip = tiwi.span`
  pointer-events-none
  absolute
  right-1
  bottom-1
  rounded
  bg-black/75
  px-1
  py-0.5
  font-mono
  text-[10px]
  leading-none
  text-white/95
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
  border border-white/20
  bg-black/60
  text-white
  backdrop-blur-sm
  hover:bg-black/80
  [@media(hover:hover)]:opacity-0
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
  rounded-md
  border border-white/20
  bg-black/60
  px-3
  py-1.5
  text-xs
  font-medium
  text-white
  backdrop-blur-sm
  hover:bg-black/80
  [@media(hover:hover)]:opacity-0
  group-hover:opacity-100
  group-focus-within:opacity-100
  focus-visible:opacity-100
  transition-[opacity,background-color]
  duration-150
`;

const CaptionBar = tiwi.div`
  mt-3
  flex
  items-center
  justify-between
  gap-3
  text-[13px]
  leading-5
  text-muted
`;

const ThumbStrip = tiwi.div`
  mt-2.5
  flex
  gap-2
  overflow-x-auto
  p-1.5
  -mx-1.5
  scroll-px-1.5
  [scrollbar-width:thin]
`;

const ThumbButton = tiwi(ButtonBase)`
  relative
  h-12
  w-20
  sm:h-14
  sm:w-23
  shrink-0
  overflow-hidden
  rounded-md
  bg-wash
  transition-[opacity,box-shadow]
  ${{
    active: `ring-2 ring-coral-600 ring-offset-2 ring-offset-panel`,
    inactive: `opacity-65 hover:opacity-100`,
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
  border border-white/20
  bg-black/65
  px-4
  py-2
  text-xs
  text-white/90
  backdrop-blur-md
`;

function formatVideoDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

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

interface VideoSlidePlayerProps {
  video: CatalogVideo;
  caption: string;
  isActive: boolean;
  variant: "stage" | "lightbox";
}

const VideoSlidePlayer: FC<VideoSlidePlayerProps> = ({
  video,
  caption,
  isActive,
  variant,
}) => {
  const {t} = useLingui();
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const durationLabel = formatVideoDuration(video.duration);

  // Reset to poster state if the video URL changes
  useEffect(() => {
    setPlaying(false);
  }, [video.hls_url, video.webm_url]);

  // Pause automatically when swiping away, opening lightbox, or closing lightbox
  useEffect(() => {
    if (!isActive && videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
  }, [isActive]);

  // Attach HLS (native or dynamically imported hls.js) with seamless WebM fallback
  useEffect(() => {
    if (!playing) {
      return;
    }
    const el = videoRef.current;
    if (!el) {
      return;
    }

    let cancelled = false;
    let hlsInstance: import("hls.js").default | null = null;
    let usingWebmFallback = false;

    const startWebmFallback = () => {
      if (cancelled || usingWebmFallback) {
        return;
      }
      usingWebmFallback = true;
      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }
      el.src = video.webm_url;
      el.load();
      void el.play().catch(() => {});
    };

    const onNativeError = () => {
      if (!usingWebmFallback && video.webm_url) {
        startWebmFallback();
      }
    };

    const setup = async () => {
      const hlsUrl = video.hls_url?.trim();
      if (hlsUrl && el.canPlayType("application/vnd.apple.mpegurl") !== "") {
        el.addEventListener("error", onNativeError, {once: true});
        el.src = hlsUrl;
        el.load();
        void el.play().catch(() => {});
        return;
      }

      if (hlsUrl) {
        try {
          const {default: Hls} = await import("hls.js");
          if (cancelled) {
            return;
          }
          if (Hls.isSupported()) {
            const hls = new Hls({
              enableWorker: true,
              startLevel: -1,
            });
            hlsInstance = hls;
            hls.on(Hls.Events.ERROR, (_event, data) => {
              if (data.fatal) {
                startWebmFallback();
              }
            });
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (!cancelled) {
                void el.play().catch(() => {});
              }
            });
            hls.loadSource(hlsUrl);
            hls.attachMedia(el);
            return;
          }
        } catch {
          // Dynamic import or hls.js init failed; fall through to WebM
        }
      }

      startWebmFallback();
    };

    void setup();

    return () => {
      cancelled = true;
      el.removeEventListener("error", onNativeError);
      if (hlsInstance) {
        hlsInstance.destroy();
        hlsInstance = null;
      }
      el.pause();
      el.removeAttribute("src");
      el.load();
    };
  }, [playing, video.hls_url, video.webm_url]);

  const startPlayback = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPlaying(true);
  };

  const videoAspect = video.width && video.height ? video.width / video.height : 16 / 9;
  const videoAspectCss =
    video.width && video.height ? `${video.width} / ${video.height}` : "16 / 9";
  const lightboxFrameStyle =
    variant === "lightbox"
      ? ({
          aspectRatio: videoAspectCss,
          "--video-ar": String(videoAspect),
        } as React.CSSProperties)
      : undefined;

  if (playing) {
    return (
      <div
        style={lightboxFrameStyle}
        className={
          variant === "lightbox"
            ? "flex h-auto w-[min(92vw,calc(82vh*var(--video-ar)))] sm:w-[min(84vw,calc(82vh*var(--video-ar)))] max-h-[82vh] items-center justify-center overflow-hidden rounded-xl bg-black shadow-2xl"
            : "flex size-full items-center justify-center overflow-hidden rounded-[8px] bg-black"
        }
        onClick={(e) => e.stopPropagation()}
      >
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          poster={video.poster_url ?? undefined}
          aria-label={caption}
          className={
            variant === "lightbox"
              ? "size-full rounded-xl object-contain bg-black"
              : "size-full rounded-[8px] object-contain bg-black"
          }
        />
      </div>
    );
  }

  return (
    <VideoPosterSurface
      onClick={startPlayback}
      style={lightboxFrameStyle}
      className={
        variant === "lightbox"
          ? "h-auto! w-[min(92vw,calc(82vh*var(--video-ar)))]! sm:w-[min(84vw,calc(82vh*var(--video-ar)))]! max-h-[82vh] rounded-xl! shadow-2xl ring-1 ring-white/10"
          : undefined
      }
    >
      {video.poster_url ? (
        <img
          src={video.poster_url}
          alt={caption}
          draggable={false}
          loading={isActive ? "eager" : "lazy"}
          className="size-full rounded-[8px] object-contain select-none"
        />
      ) : null}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/15 to-black/25" />
      <TrailerBadge>
        <Play size={12} className="fill-current" />
        <span>
          <Trans>Trailer</Trans>
        </span>
        {durationLabel ? (
          <span className="tabular-nums text-white/75">
            {durationLabel}
          </span>
        ) : null}
      </TrailerBadge>
      <div className="absolute inset-0 flex items-center justify-center">
        <VideoPlayBtn
          type="button"
          onClick={startPlayback}
          aria-label={t`Play trailer`}
        >
          <Play size={28} className="translate-x-px fill-current" />
        </VideoPlayBtn>
      </div>
    </VideoPosterSurface>
  );
};

export const ScreenshotGallery: FC<ScreenshotGalleryProps> = ({
  appId,
  appName,
  screenshots,
  videos = [],
}) => {
  const scrollId = (appId ?? appName).replace(/["\\]/g, "");
  const {locale} = useLocale();
  const {t} = useLingui();
  const {resolved} = useTheme();
  const orderedScreenshots = useMemo(
    () => orderScreenshotsByTheme(screenshots, resolved),
    [screenshots, resolved]
  );

  // Place video trailers first so visitors can play them immediately
  const galleryItems = useMemo<GalleryItem[]>(() => {
    const shotItems: GalleryItem[] = orderedScreenshots.map((shot, shotIndex) => ({
      kind: "screenshot",
      key: `shot:${shot.path}`,
      shot,
      shotIndex,
    }));
    const videoItems: GalleryItem[] = videos.map((video, videoIndex) => ({
      kind: "video",
      key: `video:${video.hls_url ?? video.webm_url}:${videoIndex}`,
      // Use locally bundled artwork for both the stage and lightbox previews.
      video: {
        ...video,
        poster_url: video.poster_url?.startsWith("/media/")
          ? video.poster_url
          : orderedScreenshots[videoIndex]?.path ?? null,
      },
      videoIndex,
    }));
    return [...videoItems, ...shotItems];
  }, [orderedScreenshots, videos]);

  const stageAspectRatio = useMemo(() => {
    const firstVideo = videos?.find((v) => v.width && v.height);
    if (firstVideo?.width && firstVideo?.height) {
      return `${firstVideo.width} / ${firstVideo.height}`;
    }
    const ratios = orderedScreenshots
      .filter((s) => s.width && s.height)
      .map((s) => (s.width as number) / (s.height as number));
    if (ratios.length > 0) {
      const min = Math.min(...ratios);
      const max = Math.max(...ratios);
      if (max / min <= 1.03) {
        const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
        const clamped = Math.min(Math.max(avg, 4 / 3), 2.4);
        return clamped.toFixed(4);
      }
    }
    return undefined;
  }, [orderedScreenshots, videos]);

  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const lightboxTrackRef = useRef<HTMLDivElement | null>(null);
  const thumbRefs = useRef<(HTMLElement | null)[]>([]);
  const scrollRafRef = useRef<number | null>(null);
  const lightboxRafRef = useRef<number | null>(null);
  const scrollLockRef = useRef<{token: number; targetIndex: number} | null>(null);
  const scrollTokenRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const instantUnlockRafRef = useRef<number | null>(null);
  const scrollEndCleanupRef = useRef<(() => void) | null>(null);
  const indexRef = useRef(index);
  indexRef.current = index;

  const hasMultiple = galleryItems.length > 1;
  const count = galleryItems.length;

  const releaseScrollLock = useCallback((expectedToken?: number) => {
    if (expectedToken !== undefined && scrollTokenRef.current !== expectedToken) {
      return;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (instantUnlockRafRef.current !== null) {
      window.cancelAnimationFrame(instantUnlockRafRef.current);
      instantUnlockRafRef.current = null;
    }
    if (scrollEndCleanupRef.current !== null) {
      scrollEndCleanupRef.current();
      scrollEndCleanupRef.current = null;
    }
    scrollLockRef.current = null;
  }, []);

  const armSettleTimer = useCallback(
    (token: number) => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        releaseScrollLock(token);
      }, 150);
    },
    [releaseScrollLock]
  );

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
    (target: number, options?: {instant?: boolean}) => {
      if (count === 0) {
        return;
      }
      const nextIndex = ((target % count) + count) % count;
      const instant = Boolean(options?.instant);
      const behavior: ScrollBehavior = instant ? "instant" : "smooth";

      releaseScrollLock();
      const token = ++scrollTokenRef.current;
      scrollLockRef.current = {token, targetIndex: nextIndex};
      indexRef.current = nextIndex;
      setIndex(nextIndex);

      const activeTrack = lightboxOpen ? lightboxTrackRef.current : trackRef.current;
      if (lightboxOpen) {
        scrollTrackTo(lightboxTrackRef.current, nextIndex, behavior);
        scrollTrackTo(trackRef.current, nextIndex, "instant");
      } else {
        scrollTrackTo(trackRef.current, nextIndex, behavior);
      }

      if (instant || !activeTrack) {
        instantUnlockRafRef.current = window.requestAnimationFrame(() => {
          instantUnlockRafRef.current = null;
          releaseScrollLock(token);
        });
      } else {
        const onScrollEnd = () => {
          releaseScrollLock(token);
        };
        activeTrack.addEventListener("scrollend", onScrollEnd, {once: true});
        scrollEndCleanupRef.current = () => {
          activeTrack.removeEventListener("scrollend", onScrollEnd);
        };
        armSettleTimer(token);
      }
    },
    [armSettleTimer, count, lightboxOpen, releaseScrollLock, scrollTrackTo]
  );

  useEffect(() => {
    releaseScrollLock();
    setIndex(0);
    if (trackRef.current) {
      trackRef.current.scrollLeft = 0;
    }
    if (lightboxTrackRef.current) {
      lightboxTrackRef.current.scrollLeft = 0;
    }
  }, [releaseScrollLock, resolved, screenshots, videos]);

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
    releaseScrollLock();
    const token = ++scrollTokenRef.current;
    scrollLockRef.current = {token, targetIndex: indexRef.current};
    const raf = window.requestAnimationFrame(() => {
      scrollTrackTo(lightboxTrackRef.current, indexRef.current, "instant");
      instantUnlockRafRef.current = window.requestAnimationFrame(() => {
        instantUnlockRafRef.current = null;
        releaseScrollLock(token);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf);
      releaseScrollLock(token);
    };
  }, [lightboxOpen, releaseScrollLock, scrollTrackTo]);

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
      releaseScrollLock();
    };
  }, [releaseScrollLock]);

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
          target.tagName === "VIDEO" ||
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

  const handleManualScrollIntent = () => {
    if (scrollLockRef.current !== null) {
      releaseScrollLock();
    }
  };

  const handleTrackScroll = () => {
    if (lightboxOpen) {
      return;
    }
    if (scrollLockRef.current !== null) {
      armSettleTimer(scrollLockRef.current.token);
      return;
    }
    if (scrollRafRef.current !== null) {
      return;
    }
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      if (lightboxOpen || scrollLockRef.current !== null) {
        return;
      }
      const el = trackRef.current;
      if (!el || el.clientWidth <= 0) {
        return;
      }
      const nextIdx = getNearestSlideIndex(el);
      if (nextIdx !== indexRef.current) {
        indexRef.current = nextIdx;
        setIndex(nextIdx);
      }
    });
  };

  const handleLightboxScroll = () => {
    if (!lightboxOpen) {
      return;
    }
    if (scrollLockRef.current !== null) {
      armSettleTimer(scrollLockRef.current.token);
      return;
    }
    if (lightboxRafRef.current !== null) {
      return;
    }
    lightboxRafRef.current = window.requestAnimationFrame(() => {
      lightboxRafRef.current = null;
      if (!lightboxOpen || scrollLockRef.current !== null) {
        return;
      }
      const el = lightboxTrackRef.current;
      if (!el || el.clientWidth <= 0) {
        return;
      }
      const nextIdx = getNearestSlideIndex(el);
      if (nextIdx !== indexRef.current) {
        indexRef.current = nextIdx;
        setIndex(nextIdx);
        scrollTrackTo(trackRef.current, nextIdx, "instant");
      }
    });
  };

  if (galleryItems.length === 0) {
    return null;
  }

  const getItemCaption = (item: GalleryItem) => {
    if (item.kind === "video") {
      return (
        item.video.captions[locale] ??
        item.video.captions.en ??
        t`${appName} trailer`
      );
    }
    return (
      item.shot.captions[locale] ??
      item.shot.captions.en ??
      `${appName} screenshot ${item.shotIndex + 1}`
    );
  };

  const current = galleryItems[index] ?? galleryItems[0];
  const caption = getItemCaption(current);

  const prev = () => goTo(index - 1);
  const next = () => goTo(index + 1);

  return (
    <div className="surface min-w-0 p-3 sm:p-4">
      <Stage>
        <StageFrame style={stageAspectRatio ? {aspectRatio: stageAspectRatio} : undefined}>
          <ScrollTrack
            ref={trackRef}
            data-scroll-restoration-id={`gallery-track:${scrollId}`}
            onScroll={hasMultiple ? handleTrackScroll : undefined}
            onPointerDown={handleManualScrollIntent}
            onWheel={handleManualScrollIntent}
            onTouchStart={handleManualScrollIntent}
            aria-label={`${appName} media gallery`}
          >
            {galleryItems.map((item, i) => {
              const itemCaption = getItemCaption(item);
              if (item.kind === "video") {
                return (
                  <Slide key={item.key}>
                    <VideoSlidePlayer
                      video={item.video}
                      caption={itemCaption}
                      isActive={!lightboxOpen && i === index}
                      variant="stage"
                    />
                  </Slide>
                );
              }
              return (
                <Slide key={item.key}>
                  <StageImage
                    src={item.shot.path}
                    alt={itemCaption}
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
              <NavArrow $side="left" onClick={prev} aria-label={t`Previous item`}>
                <ChevronLeft size={18} />
              </NavArrow>
              <NavArrow $side="right" onClick={next} aria-label={t`Next item`}>
                <ChevronRight size={18} />
              </NavArrow>
            </>
          ) : null}
        </StageFrame>
        <CaptionBar>
          <span className="truncate" title={caption}>{caption}</span>
          {hasMultiple ? (
            <span className="shrink-0 text-xs">
              {index + 1} / {galleryItems.length}
            </span>
          ) : null}
        </CaptionBar>
      </Stage>

      {hasMultiple ? (
        <ThumbStrip data-scroll-restoration-id={`gallery-thumbs:${scrollId}`}>
          {galleryItems.map((item, i) => {
            if (item.kind === "video") {
              const dur = formatVideoDuration(item.video.duration);
              const trailerNum = item.videoIndex + 1;
              return (
                <ThumbButton
                  key={item.key}
                  ref={(el) => {
                    thumbRefs.current[i] = el;
                  }}
                  onClick={() => goTo(i)}
                  $active={i === index}
                  $inactive={i !== index}
                  aria-label={t`Trailer ${trailerNum}`}
                  aria-pressed={i === index}
                >
                  {item.video.poster_url ? (
                    <img
                      src={item.video.poster_url}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="size-full bg-gradient-to-br from-zinc-800 to-zinc-950" />
                  )}
                  <ThumbPlayOverlay>
                    <ThumbPlayDot>
                      <Play size={13} className="translate-x-px fill-current" />
                    </ThumbPlayDot>
                  </ThumbPlayOverlay>
                  {dur ? <ThumbDurationChip>{dur}</ThumbDurationChip> : null}
                </ThumbButton>
              );
            }
            const shotNum = item.shotIndex + 1;
            return (
              <ThumbButton
                key={item.key}
                ref={(el) => {
                  thumbRefs.current[i] = el;
                }}
                onClick={() => goTo(i)}
                $active={i === index}
                $inactive={i !== index}
                aria-label={t`Screenshot ${shotNum}`}
                aria-pressed={i === index}
              >
                <img
                  src={item.shot.path}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  className="size-full object-cover"
                />
              </ThumbButton>
            );
          })}
        </ThumbStrip>
      ) : null}

      <BareDialog
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        ariaLabel={caption}
      >
        <DialogClose
          aria-label={t`Close fullscreen preview`}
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
              aria-label={t`Previous item`}
            >
              <ChevronLeft size={22} />
            </LightboxNavArrow>
            <LightboxNavArrow
              $side="right"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              aria-label={t`Next item`}
            >
              <ChevronRight size={22} />
            </LightboxNavArrow>
          </>
        ) : null}

        <LightboxTrack
          ref={lightboxTrackRef}
          data-scroll-restoration-id={`gallery-lightbox:${scrollId}`}
          onScroll={hasMultiple ? handleLightboxScroll : undefined}
          onPointerDown={handleManualScrollIntent}
          onWheel={handleManualScrollIntent}
          onTouchStart={handleManualScrollIntent}
        >
          {galleryItems.map((item, i) => {
            const itemCaption = getItemCaption(item);
            if (item.kind === "video") {
              return (
                <LightboxSlide
                  key={item.key}
                  onClick={() => setLightboxOpen(false)}
                >
                  <VideoSlidePlayer
                    video={item.video}
                    caption={itemCaption}
                    isActive={lightboxOpen && i === index}
                    variant="lightbox"
                  />
                </LightboxSlide>
              );
            }
            return (
              <LightboxSlide
                key={item.key}
                onClick={() => setLightboxOpen(false)}
              >
                <img
                  src={item.shot.path}
                  alt={itemCaption}
                  draggable={false}
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-[82vh] max-w-[92vw] sm:max-w-[84vw] rounded-xl object-contain shadow-2xl select-none"
                />
              </LightboxSlide>
            );
          })}
        </LightboxTrack>

        <LightboxCaption onClick={(e) => e.stopPropagation()}>
          <span className="truncate" title={caption}>{caption}</span>
          {hasMultiple ? (
            <span className="shrink-0 font-mono text-[11px] text-white/65">
              {index + 1} / {galleryItems.length}
            </span>
          ) : null}
        </LightboxCaption>
      </BareDialog>
    </div>
  );
};
