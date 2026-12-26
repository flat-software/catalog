import {isDefined} from "../helpers/type.ts";
import db from "./db.json";
import {Image, Index, Repository} from "./model.ts";

export interface DbRequest {
  repository?: ReadonlyArray<string>;
  tag?: ReadonlyArray<string>;
  os?: ReadonlyArray<string>;
  architecture?: ReadonlyArray<string>;
  label?: Record<string, ReadonlyArray<string>>;
  hasLabel?: ReadonlyArray<string>;
}

const LATEST_TAG = "latest";
const FLATPAK_REF_LABEL = "org.flatpak.ref";
const FLATPAK_TIMESTAMP_LABEL = "org.flatpak.timestamp";

export function filterDb(request: DbRequest): Index {
  // The "latest" tag is special: instead of matching images whose OCI tags
  // include "latest", return the most recent image per org.flatpak.ref so
  // that every branch (stable, beta, ...) exposes its current version.
  const wantsLatest = request.tag?.includes(LATEST_TAG) ?? false;
  const otherTags = request.tag?.filter(t => t !== LATEST_TAG);

  function isImageMatch(image: Image) {
    // Tag (excluding the special "latest" handling).
    if (otherTags && otherTags.length > 0) {
      if (!otherTags.some(t => image.Tags.includes(t))) {
        return false;
      }
    } else if (request.tag && !wantsLatest) {
      return false;
    }

    // OS.
    if (request.os && !request.os.includes(image.OS)) {
      return false;
    }

    // Architecture.
    if (
      request.architecture &&
      !request.architecture.includes(image.Architecture)
    ) {
      return false;
    }

    // Labels.
    function hasLabel(
      labels: Record<string, ReadonlyArray<string>>,
      label: string
    ) {
      const values = labels[label];
      if (!values) {
        return true;
      }

      const value = image.Labels[label];
      if (!isDefined(value)) {
        return false;
      }

      return values.includes(value);
    }

    const labels = request.label;
    if (labels && !Object.keys(labels).every(l => hasLabel(labels, l))) {
      return false;
    }

    // Required labels.
    if (
      request.hasLabel &&
      !request.hasLabel.every(l => Object.hasOwn(image.Labels, l))
    ) {
      return false;
    }

    return true;
  }

  function pickLatestPerRef(
    images: ReadonlyArray<Image>
  ): ReadonlyArray<Image> {
    const latestByRef = new Map<string, Image>();
    for (const image of images) {
      const ref = image.Labels[FLATPAK_REF_LABEL];
      if (!ref) {
        continue;
      }
      const ts = Number(image.Labels[FLATPAK_TIMESTAMP_LABEL] ?? 0);
      const current = latestByRef.get(ref);
      const currentTs = current
        ? Number(current.Labels[FLATPAK_TIMESTAMP_LABEL] ?? 0)
        : -Infinity;
      if (!current || ts > currentTs) {
        latestByRef.set(ref, image);
      }
    }
    return [...latestByRef.values()];
  }

  function mapRepository(repository: Repository): Repository | undefined {
    if (request.repository && !request.repository.includes(repository.Name)) {
      return undefined;
    }

    const filtered = repository.Images.filter(isImageMatch);
    const images = wantsLatest ? pickLatestPerRef(filtered) : filtered;

    return {
      Name: repository.Name,
      Lists: repository.Lists,
      Images: images,
    };
  }

  return {
    GeneratedAt: new Date().toISOString(),
    Registry: db.Registry,
    Results: db.Results.map(mapRepository).filter(isDefined),
  };
}
