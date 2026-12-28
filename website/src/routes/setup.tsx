import {createFileRoute} from "@tanstack/react-router";
import {Download, KeyRound, Server} from "lucide-react";
import tiwi from "tiwi";
import {CopyCommand} from "../components/CopyCommand";
import {useLocale} from "../lib/i18n";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/setup")({
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: [
      {title: "Install Flatport — Setup Guide"},
      {
        name: "description",
        content:
          "Add the Flatport Flatpak repository to your Linux desktop in one command or download repo.flatpakrepo.",
      },
    ],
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
  gap-3
  sm:grid-cols-[minmax(0,1fr)_auto]
  sm:items-center
`;

const DownloadBtn = tiwi.a`
  inline-flex
  h-11
  items-center
  justify-center
  gap-2
  rounded-xl
  border
  border-coral-700/70
  bg-coral-600
  px-4
  text-sm
  font-medium
  text-white
  hover:bg-coral-700
  dark:border-coral-400/50
  dark:bg-coral-600
  dark:hover:bg-coral-500
  transition-colors
  whitespace-nowrap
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
  const {t} = useLocale();

  return (
    <Page>
      <Title>{t.setupPage.title}</Title>
      <Lead>{t.setupPage.lead(stats.total)}</Lead>

      <Card>
        <StepHeading>
          <StepBadge>1</StepBadge>
          <span>{t.setupPage.step1Title}</span>
        </StepHeading>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
          {t.setupPage.step1BodyPrefix}
          <a
            href="/repo.flatpakrepo"
            download="flatport.flatpakrepo"
            className="font-medium text-coral-600 underline decoration-coral-300 underline-offset-2 hover:text-coral-700 dark:text-coral-400 dark:decoration-coral-500/50"
          >
            flatport.flatpakrepo
          </a>
          {t.setupPage.step1BodySuffix}
        </p>

        <div className="mt-4 space-y-1.5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {t.setupPage.step1CmdLabel}
          </div>
          <CommandRow>
            <CopyCommand command="flatpak remote-add --if-not-exists flatport https://flatport.org/repo.flatpakrepo" />
            <DownloadBtn href="/repo.flatpakrepo" download="flatport.flatpakrepo">
              <Download size={15} />
              <span>{t.setupPage.downloadManifest}</span>
            </DownloadBtn>
          </CommandRow>
        </div>
      </Card>

      <Card>
        <StepHeading>
          <StepBadge>2</StepBadge>
          <span>{t.setupPage.step2Title}</span>
        </StepHeading>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{t.setupPage.step2Body}</p>

        <div className="mt-4 space-y-3">
          <CopyCommand
            label={t.setupPage.step2ExampleLabel}
            command="flatpak install flatport net.imput.helium"
          />
          <CopyCommand
            label={t.setupPage.step2UpdateLabel}
            command="flatpak update"
            tone="light"
          />
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
          <KeyRound size={16} className="text-coral-600 dark:text-coral-400" />
          <span>{t.setupPage.endpointsTitle}</span>
        </div>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
          {t.setupPage.endpointsBodyPrefix}
          <a href="/repo.flatpakrepo" className="text-coral-600 hover:underline dark:text-coral-400">
            repo.flatpakrepo
          </a>
          {t.setupPage.endpointsBodySuffix}
        </p>

        <KeyBox>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">{t.setupPage.ostreeRemote} </span>
            <span>{repo_url}</span>
          </div>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">{t.setupPage.repoManifest} </span>
            <span>{repo_manifest_url}</span>
          </div>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">{t.setupPage.catalogJson} </span>
            <span>https://flatport.org/catalog.json</span>
          </div>
          <div className="pt-2 border-t border-stone-200 dark:border-zinc-800">
            <span className="text-zinc-400 dark:text-zinc-500">{t.setupPage.signingKey1} </span>
            <span>063A D7F4 36CD 9766 1C14 999D 4BEA F183 2682 9ECE</span>
          </div>
          <div>
            <span className="text-zinc-400 dark:text-zinc-500">{t.setupPage.signingKey2} </span>
            <span>5EF1 C77C F421 BDF8 BC50 5952 A8B8 1074 D21A ECA6</span>
          </div>
        </KeyBox>

        <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <Server size={13} />
          <span>{t.setupPage.r2Footer}</span>
        </div>
      </Card>
    </Page>
  );
}
