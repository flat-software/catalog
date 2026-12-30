import {type FC, useId} from "react";
import tiwi from "tiwi";

interface AppIconProps {
  src: string | null | undefined;
  darkSrc?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Curvature-continuity superellipse (n = 2^1.5, nominal radius 25% of side,
 * spanning 31.25% along each edge), four cubic segments per corner in 0..100.
 */
export const SQUIRCLE_CLIP_PATH =
  "M0 31.25C0 26.899 0.044 22.513 0.95 18.257C1.855 14.001 3.715 9.869 6.792 6.792C9.869 3.715 14.001 1.855 18.257 0.95C22.513 0.044 26.899 0 31.25 0L68.75 0C73.101 0 77.487 0.044 81.743 0.95C85.999 1.855 90.131 3.715 93.208 6.792C96.285 9.869 98.145 14.001 99.05 18.257C99.956 22.513 100 26.899 100 31.25L100 68.75C100 73.101 99.956 77.487 99.05 81.743C98.145 85.999 96.285 90.131 93.208 93.208C90.131 96.285 85.999 98.145 81.743 99.05C77.487 99.956 73.101 100 68.75 100L31.25 100C26.899 100 22.513 99.956 18.257 99.05C14.001 98.145 9.869 96.285 6.792 93.208C3.715 90.131 1.855 85.999 0.95 81.743C0.044 77.487 0 73.101 0 68.75L0 31.25Z";

const SQUIRCLE_BORDER_PATH =
  "M0.8 31.55C0.8 27.269 0.844 22.953 1.735 18.765C2.625 14.577 4.456 10.511 7.483 7.483C10.511 4.456 14.577 2.625 18.765 1.735C22.953 0.844 27.269 0.8 31.55 0.8L68.45 0.8C72.731 0.8 77.047 0.844 81.235 1.735C85.423 2.625 89.489 4.456 92.517 7.483C95.544 10.511 97.375 14.577 98.265 18.765C99.156 22.953 99.2 27.269 99.2 31.55L99.2 68.45C99.2 72.731 99.156 77.047 98.265 81.235C97.375 85.423 95.544 89.489 92.517 92.517C89.489 95.544 85.423 97.375 81.235 98.265C77.047 99.156 72.731 99.2 68.45 99.2L31.55 99.2C27.269 99.2 22.953 99.156 18.765 98.265C14.577 97.375 10.511 95.544 7.483 92.517C4.456 89.489 2.625 85.423 1.735 81.235C0.844 77.047 0.8 72.731 0.8 68.45L0.8 31.55Z";

const Frame = tiwi.span`
  relative
  inline-block
  shrink-0
  select-none
  [&>svg]:drop-shadow-[0_2px_4px_rgb(20_18_15/0.10)]
  ${{
    size: {
      sm: `size-10`,
      md: `size-13`,
      lg: `size-20 sm:size-24`,
    },
  }}
`;

export const AppIcon: FC<AppIconProps> = ({
  src,
  darkSrc,
  name,
  size = "md",
  className,
}) => {
  const uid = useId().replace(/:/g, "");
  const clipId = `fp-sq-${uid}`;

  return (
    <Frame $size={size} className={className}>
      <svg
        viewBox="0 0 100 100"
        className="block size-full overflow-visible"
        role="img"
        aria-label={name}
      >
        <defs>
          <clipPath id={clipId}>
            <path d={SQUIRCLE_CLIP_PATH} />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {src ? (
            /* Standardized catalog icons place their 81.25% tile at 96..928 on 1024.
               Mapping 96..928 -> 0..100 aligns the tile edge-to-edge at optical size. */
            darkSrc ? (
              <>
                <image
                  href={src}
                  x="-11.5385"
                  y="-11.5385"
                  width="123.0769"
                  height="123.0769"
                  preserveAspectRatio="xMidYMid meet"
                  className="opacity-100 dark:opacity-0"
                />
                <image
                  href={darkSrc}
                  x="-11.5385"
                  y="-11.5385"
                  width="123.0769"
                  height="123.0769"
                  preserveAspectRatio="xMidYMid meet"
                  className="opacity-0 dark:opacity-100"
                />
              </>
            ) : (
              <image
                href={src}
                x="-11.5385"
                y="-11.5385"
                width="123.0769"
                height="123.0769"
                preserveAspectRatio="xMidYMid meet"
              />
            )
          ) : (
            <>
              <rect x="0" y="0" width="100" height="100" className="fill-stone-100 dark:fill-zinc-800" />
              <text
                x="50"
                y="54"
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#71717a"
                fontSize="44"
                fontWeight="600"
                fontFamily="Inter, -apple-system, sans-serif"
              >
                {name.slice(0, 1).toUpperCase()}
              </text>
            </>
          )}
        </g>

        {/* Subtle adaptive 1px hairline matching the continuous-corner silhouette */}
        <path
          d={SQUIRCLE_BORDER_PATH}
          fill="none"
          className="stroke-black/10 dark:stroke-white/16"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </Frame>
  );
};
