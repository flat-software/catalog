import {Trans, useLingui} from "@lingui/react/macro";
import {Check, Code2, Copy, X} from "lucide-react";
import {type FC, useEffect, useState} from "react";
import tiwi from "tiwi";
import {SITE_ORIGIN} from "../data/types";
import {Button, ButtonBase} from "./ui/Button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/Dialog";

interface EmbedBadgeModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly targetUrl: string;
  readonly targetName: string;
}

const PreviewGrid = tiwi.div`
  grid
  grid-cols-1
  gap-2.5
  sm:grid-cols-2
`;

const PreviewSwatch = tiwi.div`
  flex
  flex-col
  items-center
  justify-center
  gap-2
  rounded-xl
  border
  px-4
  py-5
  ${{
    surface: {
      light: `border-stone-200 bg-white`,
      dark: `border-zinc-800 bg-[#0d1117]`,
    },
  }}
`;

const SwatchLabel = tiwi.span`
  text-[11px]
  font-medium
  ${{
    surface: {
      light: `text-zinc-400`,
      dark: `text-zinc-500`,
    },
  }}
`;

const SnippetCard = tiwi.div`
  space-y-1.5
`;

const SnippetHeader = tiwi.div`
  flex
  items-center
  justify-between
  gap-2
`;

const SnippetLabel = tiwi.span`
  text-xs
  font-medium
  text-zinc-600
  dark:text-zinc-400
`;

const SnippetBox = tiwi.div`
  flex
  items-start
  gap-2.5
  rounded-xl
  border
  border-zinc-800
  bg-zinc-950
  p-3
  text-zinc-100
  dark:border-zinc-700
  dark:bg-zinc-950/90
`;

const SnippetCode = tiwi.code`
  flex-1
  min-w-0
  break-all
  font-mono
  text-xs
  leading-relaxed
  text-zinc-200
  select-all
`;

const CopySnippetBtn = tiwi(ButtonBase)`
  shrink-0
  h-7
  gap-1.5
  rounded-lg
  px-2.5
  text-xs
  font-medium
  bg-zinc-800
  text-zinc-100
  hover:bg-zinc-700
  ${{
    copied: `bg-emerald-600! text-white! hover:bg-emerald-600!`,
  }}
`;

const BADGE_URL = `${SITE_ORIGIN}/badges/get-it-on-flatport.svg`;

export const EmbedBadgeModal: FC<EmbedBadgeModalProps> = ({
  open,
  onOpenChange,
  targetUrl,
  targetName,
}) => {
  const {t} = useLingui();
  const [copiedKey, setCopiedKey] = useState<"markdown" | "html" | null>(null);

  useEffect(() => {
    if (!open) {
      setCopiedKey(null);
    }
  }, [open]);

  const markdownSnippet = `[![Get it on Flatport](${BADGE_URL})](${targetUrl})`;
  const htmlSnippet = `<a href="${targetUrl}"><img src="${BADGE_URL}" alt="Get it on Flatport" height="56" /></a>`;

  const handleCopy = async (key: "markdown" | "html", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      // Clipboard API unavailable in non-secure contexts
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <div className="flex items-center gap-2.5 min-w-0">
          <Code2 size={18} className="shrink-0 text-coral-600 dark:text-coral-400" />
          <DialogTitle>
            <Trans>Get it on Flatport Badge</Trans>
          </DialogTitle>
        </div>
        <DialogClose
          aria-label={t`Close`}
          render={<Button variant="ghost" size="iconSm" shape="rounded" />}
        >
          <X size={18} />
        </DialogClose>
      </DialogHeader>

      <DialogBody>
        <div className="space-y-4">
          <DialogDescription>
            <Trans>
              Add an official Flatport badge to {targetName}&apos;s README or website.
            </Trans>
          </DialogDescription>

          <div className="space-y-1.5">
            <SnippetLabel>
              <Trans>Preview</Trans>
            </SnippetLabel>
            <PreviewGrid>
              <PreviewSwatch $surface="light">
                <img
                  src="/badges/get-it-on-flatport.svg"
                  alt="Get it on Flatport"
                  width={184}
                  height={56}
                  className="h-14 w-auto"
                />
                <SwatchLabel $surface="light">
                  <Trans>Light background</Trans>
                </SwatchLabel>
              </PreviewSwatch>
              <PreviewSwatch $surface="dark">
                <img
                  src="/badges/get-it-on-flatport.svg"
                  alt="Get it on Flatport"
                  width={184}
                  height={56}
                  className="h-14 w-auto"
                />
                <SwatchLabel $surface="dark">
                  <Trans>Dark background</Trans>
                </SwatchLabel>
              </PreviewSwatch>
            </PreviewGrid>
          </div>

          <SnippetCard>
            <SnippetHeader>
              <SnippetLabel>
                <Trans>Markdown (GitHub README)</Trans>
              </SnippetLabel>
            </SnippetHeader>
            <SnippetBox>
              <SnippetCode>{markdownSnippet}</SnippetCode>
              <CopySnippetBtn
                type="button"
                onClick={() => handleCopy("markdown", markdownSnippet)}
                $copied={copiedKey === "markdown"}
                aria-label={t`Copy`}
              >
                {copiedKey === "markdown" ? <Check size={13} /> : <Copy size={13} />}
                <span>
                  {copiedKey === "markdown" ? <Trans>Copied</Trans> : <Trans>Copy</Trans>}
                </span>
              </CopySnippetBtn>
            </SnippetBox>
          </SnippetCard>

          <SnippetCard>
            <SnippetHeader>
              <SnippetLabel>
                <Trans>HTML</Trans>
              </SnippetLabel>
            </SnippetHeader>
            <SnippetBox>
              <SnippetCode>{htmlSnippet}</SnippetCode>
              <CopySnippetBtn
                type="button"
                onClick={() => handleCopy("html", htmlSnippet)}
                $copied={copiedKey === "html"}
                aria-label={t`Copy`}
              >
                {copiedKey === "html" ? <Check size={13} /> : <Copy size={13} />}
                <span>
                  {copiedKey === "html" ? <Trans>Copied</Trans> : <Trans>Copy</Trans>}
                </span>
              </CopySnippetBtn>
            </SnippetBox>
          </SnippetCard>
        </div>
      </DialogBody>

      <DialogFooter>
        <DialogClose>
          <Trans>Close</Trans>
        </DialogClose>
      </DialogFooter>
    </Dialog>
  );
};
