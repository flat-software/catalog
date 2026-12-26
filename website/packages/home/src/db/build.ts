import * as fs from "node:fs/promises";
import * as path from "node:path";
import {fileURLToPath} from "node:url";
import {isDefined} from "../helpers/type.ts";
import {Constants} from "./constants.ts";
import type {Image, Index, Repository} from "./model.ts";
import {
  getConfig,
  getManifest,
  listRepositories,
  listRepositoryTags,
} from "./registry.ts";

//
// Model builders.
//

async function buildImage(
  repositoryName: string,
  tag: string
): Promise<Image | undefined> {
  const result = await getManifest(repositoryName, tag);
  if (!result) {
    return undefined;
  }

  const [digest, manifest] = result;
  const config = await getConfig(repositoryName, manifest);
  if (!config) {
    return undefined;
  }

  return {
    Tags: [tag],
    Digest: digest,
    MediaType: "application/vnd.oci.image.manifest.v1+json",
    OS: config.os,
    Architecture: config.architecture,
    Annotations: {},
    Labels: config.config.Labels,
  };
}

async function buildRepository(repositoryName: string): Promise<Repository> {
  const tags = await listRepositoryTags(repositoryName);
  const images = await Promise.all(
    tags.map(t => buildImage(repositoryName, t))
  );

  const uniqueImages = images.filter(isDefined).reduce((result, image) => {
    // New digest.
    const existingImage = result.get(image.Digest);
    if (!existingImage) {
      result.set(image.Digest, image);
      return result;
    }

    // Existing digest.
    result.set(image.Digest, {
      ...existingImage,
      Tags: [...existingImage.Tags, ...image.Tags],
    });

    return result;
  }, new Map<string, Image>());

  return {
    Name: repositoryName,
    Images: [...uniqueImages.values()],
    Lists: [],
  };
}

async function buildIndex(): Promise<Index> {
  const repositoryNames = await listRepositories();
  const flatpakRepositoryNames = repositoryNames.filter(r =>
    r.startsWith(Constants.repositoryPrefix)
  );

  const repositories = await Promise.all(
    flatpakRepositoryNames.map(buildRepository)
  );

  return {
    Registry: `https://${Constants.domain}/`,
    Results: repositories,
  };
}

//
// Build index and save as JSON.
//

const index = await buildIndex();
const indexJson = JSON.stringify(index, null, 2);

const dirname = fileURLToPath(new URL(".", import.meta.url));
const filePath = path.join(dirname, "./db.json");
await fs.writeFile(filePath, indexJson);
