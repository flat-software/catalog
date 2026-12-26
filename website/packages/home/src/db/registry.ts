import type {DockerResponse, ManifestOCI} from "oci-registry-client";
import {RegistryClientV2} from "oci-registry-client";
import {Constants} from "./constants.ts";

//
// Catalog.
//

interface CatalogResponse {
  repositories: ReadonlyArray<string>;
}

export async function listRepositories(): Promise<ReadonlyArray<string>> {
  const response = await fetch(`https://${Constants.domain}/v2/_catalog/`);
  const catalog: CatalogResponse = await response.json();
  return catalog.repositories;
}

//
// Tags.
//

export async function listRepositoryTags(
  repository: string
): Promise<ReadonlyArray<string>> {
  const client = new RegistryClientV2({
    name: `${Constants.domain}/${repository}`,
  });

  const response = await client.listTags();
  return response.tags;
}

//
// Manifest.
//

type Test = DockerResponse;

export async function getManifest(
  repository: string,
  tag: string
): Promise<[string, ManifestOCI] | undefined> {
  const client = new RegistryClientV2({
    name: `${Constants.domain}/${repository}`,
  });

  const {manifest, resp} = await client.getManifest({ref: tag});
  const {headers} = resp;
  const digest = headers.get("Docker-Content-Digest");

  if (
    !digest ||
    manifest.mediaType !== "application/vnd.oci.image.manifest.v1+json"
  ) {
    return undefined;
  }

  return [digest, manifest];
}

//
// Config.
//

interface ConfigResponseConfig {
  Memory: number;
  MemorySwap: number;
  CpuShares: number;
  Labels: Record<string, string>;
}

interface ConfigResponse {
  created: string;
  architecture: string;
  os: string;
  config: ConfigResponseConfig;
}

export async function getConfig(
  repository: string,
  manifest: ManifestOCI
): Promise<ConfigResponse | undefined> {
  const client = new RegistryClientV2({
    name: `${Constants.domain}/${repository}`,
  });

  const [response] = await client._headOrGetBlob("GET", manifest.config.digest);
  if (!response) {
    return undefined;
  }

  return (await response.dockerJson()) as ConfigResponse;
}
