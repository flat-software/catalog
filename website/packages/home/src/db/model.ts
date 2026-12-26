export interface Image {
  Tags: ReadonlyArray<string>;
  Digest: string;
  MediaType: string;
  OS: string;
  Architecture: string;
  Annotations: Record<string, string>;
  Labels: Record<string, string>;
}

export interface ImageList {
  Tags: ReadonlyArray<string>;
  Digest: string;
  MediaType: string;
  Images: ReadonlyArray<Image>;
}

export interface Repository {
  Name: string;
  Images: ReadonlyArray<Image>;
  Lists: ReadonlyArray<ImageList>;
}

export interface Index {
  GeneratedAt?: string;
  Registry: string;
  Results: ReadonlyArray<Repository>;
}
