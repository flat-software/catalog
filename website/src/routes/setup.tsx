import {createFileRoute} from "@tanstack/react-router";
import {Download, KeyRound, Server} from "lucide-react";
import tiwi from "tiwi";
import {CopyCommand} from "../components/CopyCommand";
import {getCatalogIndex} from "../server/catalogFns";

export const Route = createFileRoute("/setup")({
  loader: () => getCatalogIndex(),
  head: () => ({
    meta: [
      {title: "Install FlatPort — Setup Guide"},
      {
        name: "description",
        content:
          "Add the FlatPort Flatpak repository to your Linux desktop in one command or download repo.flatpakrepo.",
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
`;

const Lead = tiwi.p`
  mt-3
  text-base
  sm:text-lg
  leading-relaxed
  text-zinc-600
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
`;

const StepHeading = tiwi.h2`
  flex
  items-center
  gap-2.5
  text-lg
  font-semibold
  text-zinc-950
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
`;

function SetupPage() {
  const {stats, repo_url, repo_manifest_url} = Route.useLoaderData();

  return (
    <Page>
      <Title>Install FlatPort</Title>
      <Lead>
        FlatPort is a standard signed Flatpak OSTree repository. Add it once to
        install and update all {stats.total} verified apps alongside Flathub.
      </Lead>

      <Card>
        <StepHeading>
          <StepBadge>1</StepBadge>
          <span>Add the FlatPort repository</span>
        </StepHeading>
        <p className="mt-2 text-sm text-zinc-600">
          Run this command in your terminal, or download the{" "}
          <a
            href="/repo.flatpakrepo"
            download="flatport.flatpakrepo"
            className="font-medium text-coral-600 underline decoration-coral-300 underline-offset-2 hover:text-coral-700"
          >
            flatport.flatpakrepo
          </a>{" "}
          manifest and open it with your software center.
        </p>

        <div className="mt-4 space-y-3">
          <CopyCommand
            label="Add system-wide or user remote"
            command="flatpak remote-add --if-not-exists flatport https://flatport.org/repo.flatpakrepo"
          />
          <div>
            <a
              href="/repo.flatpakrepo"
              download="flatport.flatpakrepo"
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
            >
              <Download size={15} />
              <span>Download repo.flatpakrepo</span>
            </a>
          </div>
        </div>
      </Card>

      <Card>
        <StepHeading>
          <StepBadge>2</StepBadge>
          <span>Install and keep apps updated</span>
        </StepHeading>
        <p className="mt-2 text-sm text-zinc-600">
          Install any app by its ID, and receive signed binary delta updates automatically with standard Flatpak updates.
        </p>

        <div className="mt-4 space-y-3">
          <CopyCommand
            label="Example: install Helium Browser"
            command="flatpak install flatport net.imput.helium"
          />
          <CopyCommand
            label="Update all installed apps"
            command="flatpak update"
            tone="light"
          />
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
          <KeyRound size={16} className="text-coral-600" />
          <span>Repository Endpoints & Dual-Key GPG Signing</span>
        </div>
        <p className="mt-2 text-sm text-zinc-600">
          Every commit, AppStream catalog, and OSTree summary on FlatPort is
          signed with two independent RSA-4096 keys for zero-downtime key
          rotation. Both public keys are embedded in{" "}
          <a href="/repo.flatpakrepo" className="text-coral-600 hover:underline">
            repo.flatpakrepo
          </a>
          .
        </p>

        <KeyBox>
          <div>
            <span className="text-zinc-400">OSTree Remote: </span>
            <span>{repo_url}</span>
          </div>
          <div>
            <span className="text-zinc-400">Repo Manifest: </span>
            <span>{repo_manifest_url}</span>
          </div>
          <div>
            <span className="text-zinc-400">Catalog JSON:  </span>
            <span>https://flatport.org/catalog.json</span>
          </div>
          <div className="pt-2 border-t border-stone-200">
            <span className="text-zinc-400">Signing Key 1: </span>
            <span>063A D7F4 36CD 9766 1C14 999D 4BEA F183 2682 9ECE</span>
          </div>
          <div>
            <span className="text-zinc-400">Signing Key 2: </span>
            <span>5EF1 C77C F421 BDF8 BC50 5952 A8B8 1074 D21A ECA6</span>
          </div>
        </KeyBox>

        <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500">
          <Server size={13} />
          <span>Served globally over Cloudflare R2 with immutable content-addressed OSTree objects and static deltas.</span>
        </div>
      </Card>
    </Page>
  );
}
