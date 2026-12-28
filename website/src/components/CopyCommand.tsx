import {Check, Copy, Terminal} from "lucide-react";
import {type FC, useState} from "react";
import tiwi from "tiwi";

interface CopyCommandProps {
  command: string;
  label?: string;
  tone?: "dark" | "light";
}

const Container = tiwi.div`
  flex
  items-center
  gap-3
  rounded-xl
  px-3.5
  py-2.5
  border
  ${{
    tone: {
      dark: `bg-zinc-950 border-zinc-800 text-zinc-100`,
      light: `bg-white border-stone-200 text-zinc-900 shadow-xs`,
    },
  }}
`;

const PromptIcon = tiwi.span`
  shrink-0
  ${{
    tone: {
      dark: `text-coral-500`,
      light: `text-coral-600`,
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
  select-all
`;

const CopyButton = tiwi.button`
  shrink-0
  inline-flex
  items-center
  gap-1.5
  rounded-lg
  px-2.5
  py-1.5
  text-xs
  font-medium
  cursor-pointer
  transition-colors
  ${{
    tone: {
      dark: `bg-zinc-800 hover:bg-zinc-700 text-zinc-100`,
      light: `bg-stone-100 hover:bg-stone-200 text-zinc-800`,
    },
    copied: `bg-emerald-600! text-white! hover:bg-emerald-600!`,
  }}
`;

export const CopyCommand: FC<CopyCommandProps> = ({
  command,
  label,
  tone = "dark",
}) => {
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

  return (
    <div className="space-y-1.5">
      {label ? (
        <div className="text-xs font-medium text-zinc-500">{label}</div>
      ) : null}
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
          aria-label="Copy command"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </CopyButton>
      </Container>
    </div>
  );
};
