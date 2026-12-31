export const Branch = {
  STABLE: "stable",
  BETA: "beta",
} as const;

export type Branch = (typeof Branch)[keyof typeof Branch];

export interface Version {
  major: number;
  minor: number;
  patch: number;
  build: number;
  beta?: number;
  releaseId: string;
  downloadId: string;
}
