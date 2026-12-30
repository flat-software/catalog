import {Trans} from "@lingui/react/macro";
import {createFileRoute} from "@tanstack/react-router";
import {Download, KeyRound} from "lucide-react";
import tiwi from "tiwi";
import {CopyCommand} from "../components/CopyCommand";
import {GuideHeader} from "../components/GuideHeader";
import {Page} from "../components/Page";
import {Button} from "../components/ui/Button";
import {SITE_ORIGIN} from "../data/types";
import {buildOgMeta, getSiteOgImageUrl} from "../lib/og";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/setup")({
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: buildOgMeta({
      title: "Install Flatport — Setup Guide",
      description:
        "Add the Flatport Flatpak repository to your Linux desktop in one command or download repo.flatpakrepo.",
      url: `${SITE_ORIGIN}/setup`,
      imageUrl: getSiteOgImageUrl(),
      imageAlt: "Install Flatport — Setup Guide",
    }),
  }),
  component: SetupPage,
});

const Title = tiwi.h1`
  display-title
`;

const Lead = tiwi.p`
  page-lead
`;

const Card = tiwi.section`
  relative
  surface mt-5 p-5 sm:p-7 sm:pl-20
`;

const StepBadge = tiwi.span`
  shrink-0
  text-accent
  font-medium
  inline-flex size-8 items-center justify-center rounded-lg
  bg-coral-600/10 text-sm tracking-tight
  sm:absolute sm:left-7
  before:content-['0']
`;

const StepHeading = tiwi.h2`
  section-title
  flex
  items-center
  gap-3
`;

const CommandRow = tiwi.div`
  flex
  flex-col
  items-start
  gap-4
  [&>div]:w-full
`;

const KeyBox = tiwi.div`
  well mt-5 p-4
  space-y-3
  text-[13px]
  [overflow-wrap:anywhere]
  text-ink
  [&>div]:grid
  sm:[&>div]:grid-cols-[10rem_1fr]
  [&>div]:gap-1
  [&>div>span:last-child]:font-mono
`;

function SetupPage() {
  const {stats, repo_url, repo_manifest_url} = Route.useLoaderData();
  const totalCount = stats.total;

  return (
    <Page layout="guide">
      <GuideHeader illustration="parcel">
        <Title>
          <Trans>Install Flatport</Trans>
        </Title>
        <Lead>
          <Trans>
            Add Flatport once to install and automatically update all {totalCount} verified apps through your software center or terminal—right alongside Flathub.
          </Trans>
        </Lead>
      </GuideHeader>

      <Card>
        <StepHeading>
          <StepBadge>1</StepBadge>
          <span>
            <Trans>Add the Flatport repository</Trans>
          </span>
        </StepHeading>
        <p className="mt-3 text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          <Trans>
            Download{" "}
            <a
              href="/repo.flatpakrepo"
              download="flatport.flatpakrepo"
              className="font-medium text-accent underline decoration-rule underline-offset-2 hover:text-coral-700 dark:text-coral-400 dark:decoration-coral-500/50"
            >
              flatport.flatpakrepo
            </a>{" "}
            and open it with your software center, or run this single command in your terminal.
          </Trans>
        </p>

        <div className="mt-4 space-y-1.5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <Trans>Terminal command</Trans>
          </div>
          <CommandRow>
            <CopyCommand command="flatpak remote-add --if-not-exists flatport https://flatport.org/repo.flatpakrepo" />
            <Button
              variant="primary"
              size="lg"
              className="gap-2 max-sm:text-[13px]"
              render={<a href="/repo.flatpakrepo" download="flatport.flatpakrepo" />}
            >
              <Download size={15} />
              <span>
                <Trans>Download repo.flatpakrepo</Trans>
              </span>
            </Button>
          </CommandRow>
        </div>
      </Card>

      <Card>
        <StepHeading>
          <StepBadge>2</StepBadge>
          <span>
            <Trans>Install and keep apps updated</Trans>
          </span>
        </StepHeading>
        <p className="mt-3 text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          <Trans>
            Install any app from the catalog, and get fast, verified updates automatically whenever you update your system.
          </Trans>
        </p>

        <div className="mt-4 space-y-3">
          <CopyCommand
            label={<Trans>Example: install Helium Browser</Trans>}
            command="flatpak install flatport net.imput.helium"
          />
          <CopyCommand
            label={<Trans>Update all installed apps</Trans>}
            command="flatpak update"
            tone="light"
          />
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 text-lg tracking-tight font-semibold">
          <KeyRound size={20} className="shrink-0 text-accent sm:absolute sm:left-8" />
          <span>
            <Trans>Technical Details &amp; Signing Keys</Trans>
          </span>
        </div>
        <p className="mt-3 text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">
          <Trans>
            Every release and catalog update on Flatport is signed with two independent keys for seamless key rotation. Both public keys are included in{" "}
            <a href="/repo.flatpakrepo" className="text-accent hover:underline">
              repo.flatpakrepo
            </a>
            .
          </Trans>
        </p>

        <KeyBox>
          <div>
            <span className="text-muted">
              <Trans>OSTree Remote:</Trans>{" "}
            </span>
            <span>{repo_url}</span>
          </div>
          <div>
            <span className="text-muted">
              <Trans>Repo Manifest:</Trans>{" "}
            </span>
            <span>{repo_manifest_url}</span>
          </div>
          <div>
            <span className="text-muted">
              <Trans>Catalog JSON:</Trans>{" "}
            </span>
            <span>https://flatport.org/catalog.json</span>
          </div>
          <div className="pt-2 border-t border-stone-200 dark:border-zinc-800">
            <span className="text-muted">
              <Trans>Signing Key 1:</Trans>{" "}
            </span>
            <span>063A D7F4 36CD 9766 1C14 999D 4BEA F183 2682 9ECE</span>
          </div>
          <div>
            <span className="text-muted">
              <Trans>Signing Key 2:</Trans>{" "}
            </span>
            <span>5EF1 C77C F421 BDF8 BC50 5952 A8B8 1074 D21A ECA6</span>
          </div>
        </KeyBox>
      </Card>
    </Page>
  );
}
