import {Trans, useLingui} from "@lingui/react/macro";
import {Link} from "@tanstack/react-router";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Play,
  Terminal,
  X,
} from "lucide-react";
import {type FC, useEffect, useId, useRef, useState} from "react";
import tiwi from "tiwi";
import {
  formatFlatpakInstallCommand,
  formatFlatpakRemoteAddCommand,
  useUserInstallMode,
} from "../lib/installPreference";
import {CopyCommand} from "./CopyCommand";
import {Button, ButtonBase} from "./ui/Button";
import {
  CollapsiblePanel,
  CollapsibleRoot,
  CollapsibleTrigger,
} from "./ui/Collapsible";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/Dialog";
import {
  MenuItem,
  MenuPopup,
  MenuPortal,
  MenuPositioner,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "./ui/Menu";
import {Switch} from "./ui/Switch";

interface InstallSplitButtonProps {
  readonly app: {
    readonly id: string;
    readonly slug: string;
    readonly name: string;
    readonly flatpakref_path: string;
  };
}

type CopiedKind = "install" | "run" | "id" | null;

const Wrapper = tiwi.div`
  relative
  inline-flex
  shrink-0
`;

const SplitGroup = tiwi.div`
  relative
  inline-flex
  h-10
  items-stretch
  overflow-hidden
  rounded-[7px]
  bg-coral-600
  dark:bg-coral-500
  shadow-[0_1px_1px_rgb(74_25_6/10%)]
  after:pointer-events-none
  after:absolute
  after:inset-0
  after:rounded-[7px]
  after:shadow-[inset_0_0_0_1px_rgb(74_25_6/12%),inset_0_2px_rgb(255_255_255/18%)]
  max-md:w-full
`;

const PrimaryHalf = tiwi(ButtonBase)`
  action-primary
  h-full
  flex-1
  gap-2
  rounded-l-[7px]
  shadow-none!
  active:shadow-[inset_0_1px_3px_rgb(74_25_6/22%)]!
  px-5
  text-[13px]
  font-semibold
  whitespace-nowrap
  [&_svg]:shrink-0
`;

const SplitDivider = tiwi.span`
  w-px
  self-stretch
  bg-white/25
  dark:bg-black/22
`;

const ChevronHalf = tiwi(ButtonBase)`
  action-primary
  h-full
  w-10
  rounded-r-[7px]
  shadow-none!
  active:shadow-[inset_0_1px_3px_rgb(74_25_6/22%)]!
  data-popup-open:bg-[#d44e3b]!
  data-popup-open:shadow-[inset_0_1px_3px_rgb(74_25_6/22%)]!
  dark:data-popup-open:bg-coral-400!
`;

const ChevronIcon = tiwi(ChevronDown)`
  transition-transform
  duration-150
  [[data-popup-open]_&]:rotate-180
`;

const FeedbackTooltip = tiwi.span`
  pointer-events-none
  absolute
  top-full
  left-0
  md:left-auto
  md:right-0
  z-40
  mt-2
  inline-flex
  items-center
  gap-1.5
  whitespace-nowrap
  rounded-lg
  bg-zinc-900
  px-2.5
  py-1.5
  text-xs
  font-medium
  text-white
  shadow-md
  dark:bg-zinc-100
  dark:text-zinc-950
`;

const ToggleRow = tiwi.div`
  flex
  items-center
  justify-between
  gap-4
  py-2
`;

const DrawerCard = tiwi.div`
  well p-3
`;

const DrawerTrigger = tiwi(CollapsibleTrigger)`
  w-full
  justify-between
  text-xs
  sm:text-sm
`;

export const InstallSplitButton: FC<InstallSplitButtonProps> = ({app}) => {
  const {t} = useLingui();
  const [userOnly, setUserOnly] = useUserInstallMode();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [remoteDrawerOpen, setRemoteDrawerOpen] = useState(false);
  const [copiedKind, setCopiedKind] = useState<CopiedKind>(null);
  const timeoutRef = useRef<number | null>(null);
  const toggleId = useId();

  useEffect(() => {
    setDialogOpen(false);
    setRemoteDrawerOpen(false);
    setCopiedKind(null);
  }, [app.id]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const appName = app.name;
  const installCommand = formatFlatpakInstallCommand(app.id, userOnly);
  const runCommand = `flatpak run ${app.id}`;
  const remoteAddCommand = formatFlatpakRemoteAddCommand(userOnly);

  const copyText = async (text: string, kind: Exclude<CopiedKind, null>) => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      // Fallback below for non-secure (HTTP) or restricted clipboard contexts
    }
    if (!copied) {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedKind(kind);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => {
        setCopiedKind(null);
      }, 2200);
    }
  };

  const feedbackText =
    copiedKind === "install"
      ? t`Install command copied`
      : copiedKind === "run"
        ? t`Run command copied`
        : copiedKind === "id"
          ? t`App ID copied`
          : null;

  return (
    <>
      <Wrapper>
        <SplitGroup>
          <PrimaryHalf
            render={
              <a
                href={app.flatpakref_path}
                download={`${app.slug.toLowerCase()}.flatpakref`}
              />
            }
          >
            <Download size={15} />
            <span>
              <Trans>Install</Trans>
            </span>
          </PrimaryHalf>

          <SplitDivider aria-hidden="true" />

          <MenuRoot modal={false}>
            <MenuTrigger
              render={
                <ChevronHalf
                  aria-label={t`More install options`}
                  title={t`More install options`}
                />
              }
            >
              <ChevronIcon size={15} />
            </MenuTrigger>

            <MenuPortal>
              <MenuPositioner side="bottom" align="end" sideOffset={8}>
                <MenuPopup>
                  <MenuItem
                    onClick={() => {
                      void copyText(installCommand, "install");
                    }}
                  >
                    {copiedKind === "install" ? (
                      <Check size={14} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Terminal size={14} className="text-zinc-400 dark:text-zinc-500" />
                    )}
                    <span>
                      <Trans>Copy install command</Trans>
                    </span>
                  </MenuItem>

                  <MenuItem
                    onClick={() => {
                      void copyText(runCommand, "run");
                    }}
                  >
                    {copiedKind === "run" ? (
                      <Check size={14} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Play size={14} className="text-zinc-400 dark:text-zinc-500" />
                    )}
                    <span>
                      <Trans>Copy run command</Trans>
                    </span>
                  </MenuItem>

                  <MenuItem
                    onClick={() => {
                      void copyText(app.id, "id");
                    }}
                  >
                    {copiedKind === "id" ? (
                      <Check size={14} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy size={14} className="text-zinc-400 dark:text-zinc-500" />
                    )}
                    <span>
                      <Trans>Copy App ID</Trans>
                    </span>
                  </MenuItem>

                  <MenuSeparator />

                  <MenuItem onClick={() => setDialogOpen(true)}>
                    <Terminal size={14} className="text-muted" />
                    <span>
                      <Trans>Terminal install instructions…</Trans>
                    </span>
                  </MenuItem>
                </MenuPopup>
              </MenuPositioner>
            </MenuPortal>
          </MenuRoot>
        </SplitGroup>

        {feedbackText ? (
          <FeedbackTooltip role="status" aria-live="polite">
            <Check size={13} />
            <span>{feedbackText}</span>
          </FeedbackTooltip>
        ) : null}
      </Wrapper>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogHeader>
          <div className="flex items-center gap-2.5 min-w-0">
            <Terminal size={18} className="shrink-0 text-muted" />
            <DialogTitle>
              <Trans>Install {appName} via Terminal</Trans>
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
                Run this command in your terminal to install directly from the Flatport repository.
              </Trans>
            </DialogDescription>

            <CopyCommand command={installCommand} />

            <ToggleRow>
              <label htmlFor={toggleId} className="cursor-pointer min-w-0">
                <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  <Trans>Current user only (--user)</Trans>
                </div>
                <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  <Trans>Install for your account without administrator privileges.</Trans>
                </div>
              </label>
              <Switch
                id={toggleId}
                checked={userOnly}
                onCheckedChange={(checked) => setUserOnly(checked)}
              />
            </ToggleRow>

            <DrawerCard>
              <CollapsibleRoot
                open={remoteDrawerOpen}
                onOpenChange={setRemoteDrawerOpen}
              >
                <DrawerTrigger>
                  <span>
                    <Trans>First time? Add Flatport remote</Trans>
                  </span>
                  {remoteDrawerOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </DrawerTrigger>

                <CollapsiblePanel>
                  <div className="mt-3 space-y-3 pt-3 border-t border-rule">
                    <CopyCommand command={remoteAddCommand} />
                    <div className="flex justify-end">
                      <Link
                        to="/setup"
                        onClick={() => setDialogOpen(false)}
                        className="text-xs font-medium text-coral-600 hover:text-coral-700 dark:text-coral-400 dark:hover:text-coral-300 transition-colors"
                      >
                        <Trans>Setup Guide</Trans> →
                      </Link>
                    </div>
                  </div>
                </CollapsiblePanel>
              </CollapsibleRoot>
            </DrawerCard>
          </div>
        </DialogBody>

        <DialogFooter>
          <DialogClose>
            <Trans>Close</Trans>
          </DialogClose>
        </DialogFooter>
      </Dialog>
    </>
  );
};
