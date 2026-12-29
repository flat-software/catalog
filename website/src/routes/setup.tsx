import {Trans} from "@lingui/react/macro";
import {createFileRoute} from "@tanstack/react-router";
import {Download, KeyRound} from "lucide-react";
import tiwi from "tiwi";
import {CopyCommand} from "../components/CopyCommand";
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

const Page = tiwi.div`
  mx-auto
  max-w-4xl
  px-4
  pt-12
  sm:px-6
`;

const Title = tiwi.h1`
  text-3xl
  sm:text-4xl
  font-bold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

const Lead = tiwi.p`
  mt-3
  text-base
  sm:text-lg
  leading-relaxed
  text-zinc-600
  dark:text-zinc-300
`;

const Card = tiwi.section`
  mt-6
  rounded-2xl
  border
  border-stone-200/90
  bg-white
  p-6
  sm:p-7
  shadow-2xs
  dark:border-zinc-800/90
  dark:bg-zinc-900/80
`;

const StepBadge = tiwi.span`
  inline-flex
  size-6
  items-center
  justify-center
  rounded-full
  bg-coral-50
  text-xs
  font-bold
  text-coral-700
  ring-1
  ring-coral-500/20
  dark:bg-coral-500/15
  dark:text-coral-400
  dark:ring-coral-500/30
`;

const StepHeading = tiwi.h2`
  flex
  items-center
  gap-2.5
  text-lg
  font-semibold
  text-zinc-950
  dark:text-zinc-50
`;

const CommandRow = tiwi.div`
  grid
  grid-cols-1
  gap-3
  sm:grid-cols-[minmax(0,1fr)_auto]
  sm:items-center
`;

const KeyBox = tiwi.div`
  mt-3
  rounded-xl
  border
  border-stone-200
  bg-stone-50
  p-4
  font-mono
  text-xs
  text-zinc-700
  space-y-2
  overflow-x-auto
  dark:border-zinc-800
  dark:bg-zinc-950/70
  dark:text-zinc-300
`;

function SetupPage() {
  const {stats, repo_url, repo_manifest_url} = Route.useLoaderData();
  const totalCount = stats.total;

  return (
    <Page>
      <Title>
        <Trans>Install Flatport</Trans>
      </Title>
      <Lead>
        <Trans>
          Add Flatport once to install and automatically update all {totalCount} verified apps through your software center or terminal—right alongside Flathub.
        </Trans>
      </Lead>

      <Card>
        <StepHeading>
          <StepBadge>1</StepBadge>
          <span>
            <Trans>Add the Flatport repository</Trans>
          </span>
        </StepHeading>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
          <Trans>
            Download{" "}
            <a
              href="/repo.flatpakrepo"
              download="flatport.flatpakrepo"
              className="font-medium text-coral-600 underline decoration-coral-300 underline-offset-2 hover:text-coral-700 dark:text-coral-400 dark:decoration-coral-500/50"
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
              className="gap-2"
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
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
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
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
          <KeyRound size={16} className="text-coral-600 dark:text-coral-400" />
          <span>
            <Trans>Technical Details &amp; Signing Keys</Trans>
          </span>
        </div>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
          <Trans>
            Every release and catalog update on Flatport is signed with two independent keys for seamless key rotation. Both public keys are included in{" "}
            <a href="/repo.flatpakrepo" className="text-coral-600 hover:underline dark:text-coral-400">
              repo.flatpakrepo
            </a>
            .
          </Trans>
        </p>

        <KeyBox>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">
              <Trans>OSTree Remote:</Trans>{" "}
            </span>
            <span>{repo_url}</span>
          </div>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">
              <Trans>Repo Manifest:</Trans>{" "}
            </span>
            <span>{repo_manifest_url}</span>
          </div>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">
              <Trans>Catalog JSON:</Trans>{" "}
            </span>
            <span>https://flatport.org/catalog.json</span>
          </div>
          <div className="pt-2 border-t border-stone-200 dark:border-zinc-800">
            <span className="text-zinc-400 dark:text-zinc-500">
              <Trans>Signing Key 1:</Trans>{" "}
            </span>
            <span>063A D7F4 36CD 9766 1C14 999D 4BEA F183 2682 9ECE</span>
          </div>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">
              <Trans>Signing Key 2:</Trans>{" "}
            </span>
            <span>5EF1 C77C F421 BDF8 BC50 5952 A8B8 1074 D21A ECA6</span>
          </div>
        </KeyBox>
      </Card>
    </Page>
  );
}
