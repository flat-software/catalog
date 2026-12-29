import {Trans, useLingui} from "@lingui/react/macro";
import {Check, Copy, Terminal} from "lucide-react";
import {type FC, type ReactNode, useState} from "react";
import tiwi from "tiwi";
import {ButtonBase} from "./ui/Button";

interface CopyCommandProps {
  command: string;
  label?: ReactNode;
  tone?: "dark" | "light";
}

const Container = tiwi.div`
  flex
  h-11
  min-w-0
  max-w-full
  items-center
  gap-2.5
  rounded-xl
  pl-3.5
  pr-1.5
  border
  ${{
    tone: {
      dark: `bg-zinc-950 border-zinc-800 text-zinc-100 dark:bg-zinc-950/90 dark:border-zinc-700`,
      light: `bg-white border-stone-300/90 text-zinc-900 shadow-xs dark:bg-zinc-900 dark:border-zinc-700 dark:text-zinc-100`,
    },
  }}
`;

const PromptIcon = tiwi.span`
  shrink-0
  ${{
    tone: {
      dark: `text-coral-500`,
      light: `text-coral-600 dark:text-coral-400`,
    },
  }}
`;

const CodeText = tiwi.code`
  flex-1
  min-w-0
  overflow-x-auto
  whitespace-nowrap
  font-mono
  text-xs
  sm:text-[13px]
  leading-none
  select-all
  [scrollbar-width:none]
  [&::-webkit-scrollbar]:hidden
`;

const CopyButton = tiwi(ButtonBase)`
  shrink-0
  h-8
  gap-1.5
  rounded-lg
  px-2.5
  text-xs
  font-medium
  ${{
    tone: {
      dark: `bg-zinc-800 hover:bg-zinc-700 text-zinc-100`,
      light: `bg-stone-100 hover:bg-stone-200 text-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-100`,
    },
    copied: `bg-emerald-600! text-white! hover:bg-emerald-600!`,
  }}
`;

export const CopyCommand: FC<CopyCommandProps> = ({
  command,
  label,
  tone = "dark",
}) => {
  const {t} = useLingui();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in non-secure contexts
    }
  };

  const box = (
    <Container $tone={tone}>
      <PromptIcon $tone={tone}>
        <Terminal size={15} />
      </PromptIcon>
      <CodeText>{command}</CodeText>
      <CopyButton
        type="button"
        onClick={handleCopy}
        $tone={tone}
        $copied={copied}
        aria-label={t`Copy`}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
        <span>{copied ? <Trans>Copied</Trans> : <Trans>Copy</Trans>}</span>
      </CopyButton>
    </Container>
  );

  if (!label) {
    return box;
  }

  return (
    <div className="min-w-0 w-full space-y-1.5">
      <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</div>
      {box}
    </div>
  );
};
