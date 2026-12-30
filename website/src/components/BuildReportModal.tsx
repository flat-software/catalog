import {Trans, useLingui} from "@lingui/react/macro";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import {type FC, useEffect, useState} from "react";
import tiwi from "tiwi";
import {type CatalogApp, formatByteSize} from "../data/types";
import {useLocale} from "../lib/i18n";
import {Button, ButtonBase} from "./ui/Button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/Dialog";

interface BuildReportModalProps {
  readonly app: CatalogApp;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

const ArchSection = tiwi.div`
  border-t
  border-rule
  pt-5
`;

const ArchHeader = tiwi.div`
  flex
  flex-wrap
  items-center
  justify-between
  gap-2
`;

const ArchTitleGroup = tiwi.div`
  flex
  items-center
  gap-2
`;

const ArchLabel = tiwi.span`
  inline-flex
  items-center
  gap-2
  font-mono
  text-sm
  font-semibold
`;

const Status = tiwi.span`
  inline-flex items-center gap-1 text-xs font-medium
  ${{
    tone: {
      pass: `text-emerald-800 dark:text-emerald-300`,
      warn: `text-amber-900 dark:text-amber-200`,
      fail: `text-rose-800 dark:text-rose-300`,
    },
  }}
`;

const CheckedDate = tiwi.span`
  text-xs
  text-zinc-500
  dark:text-zinc-400
`;

const MetaList = tiwi.dl`
  mt-3
  divide-y
  divide-rule
  text-[13px]
`;

const MetaRow = tiwi.div`
  flex
  flex-wrap
  items-center
  justify-between
  gap-x-3
  gap-y-1
  py-2.5
`;

const MetaTerm = tiwi.dt`
  shrink-0
  text-muted
`;

const MetaVal = tiwi.dd`
  ml-auto
  flex
  max-w-full
  items-center
  gap-2
  font-medium
`;

const CopyCommitBtn = tiwi(ButtonBase)`
  shrink-0
  gap-1
  rounded-md
  bg-stone-100
  px-1.5
  py-0.5
  text-[11px]
  font-medium
  text-zinc-700
  hover:bg-stone-200
  dark:bg-zinc-800
  dark:text-zinc-300
  dark:hover:bg-zinc-700
  ${{
    copied: `bg-emerald-600! text-white! hover:bg-emerald-600!`,
  }}
`;

const SupportStatus = tiwi.span`
  shrink-0 text-xs font-medium
  ${{
    eol: `text-amber-800 dark:text-amber-300`,
    ok: `text-muted`,
  }}
`;

const CheckBanner = tiwi.div`
  mt-3
  flex
  items-center
  gap-2
  text-[13px]
  font-medium
  text-emerald-800
  dark:text-emerald-300
`;

const FindingsBox = tiwi.div`
  mt-3
  space-y-2
  rounded-lg
  border
  p-3
  text-xs
  ${{
    tone: {
      warn: `border-amber-200 bg-amber-50/60 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200`,
      fail: `border-rose-200 bg-rose-50/60 text-rose-950 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200`,
    },
  }}
`;

const ArtifactLinks = tiwi.div`
  mt-3
  flex
  flex-wrap
  items-center
  gap-x-5
  gap-y-2
`;

const ArtifactLink = tiwi.a`
  inline-flex
  items-center
  gap-1.5
  whitespace-nowrap
  py-1
  text-xs
  font-medium
  text-ink
  hover:text-accent
  transition-colors
`;

function formatVerifiedDate(raw: string, locale: string): string {
  if (!raw) return "";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return raw.slice(0, 10);
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(parsed);
  } catch {
    return raw.slice(0, 10);
  }
}

export const BuildReportModal: FC<BuildReportModalProps> = ({
  app,
  open,
  onOpenChange,
}) => {
  const {locale} = useLocale();
  const {t} = useLingui();
  const [copiedCommit, setCopiedCommit] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCopiedCommit(null);
    }
  }, [open]);

  const reports = app.build_reports ?? [];
  const appName = app.name;

  const handleCopyCommit = async (commit: string) => {
    try {
      await navigator.clipboard.writeText(commit);
      setCopiedCommit(commit);
      window.setTimeout(() => {
        setCopiedCommit((current) => (current === commit ? null : current));
      }, 1800);
    } catch {
      // Clipboard API unavailable in non-secure contexts
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <div className="flex items-center gap-2.5 min-w-0">
          <FileCheck2 size={18} className="shrink-0 text-muted" />
          <DialogTitle>
            <Trans>Build &amp; security report</Trans>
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
              Automated build verification, SBOM, and provenance details for {appName}.
            </Trans>
          </DialogDescription>

          {reports.length > 0 ? (
            reports.map((report) => {
              const archLabel = report.arch === "aarch64" ? "ARM64" : report.arch;
              const shortCommit = report.ostree_commit.slice(0, 12);
              const verifiedDate = formatVerifiedDate(report.checked_at, locale);
              const hasErrors = !report.passed || report.errors.length > 0;
              const hasWarnings =
                report.warnings.length > 0 || report.unstripped_updaters.length > 0;
              const statusTone = hasErrors ? "fail" : hasWarnings ? "warn" : "pass";
              const isCopied = copiedCommit === report.ostree_commit;
              const reportInstallSize = formatByteSize(report.installed_size);
              const reportDownloadSize = formatByteSize(report.download_size);

              return (
                <ArchSection key={`${report.arch}-${report.ostree_commit}`}>
                  <ArchHeader>
                    <ArchTitleGroup>
                      <ArchLabel>
                        <Cpu size={12} />
                        <span>{archLabel}</span>
                      </ArchLabel>
                      <Status $tone={statusTone}>
                        {statusTone === "pass" ? (
                          <>
                            <CheckCircle2 size={12} />
                            <span>
                              <Trans>Passed</Trans>
                            </span>
                          </>
                        ) : statusTone === "warn" ? (
                          <>
                            <AlertTriangle size={12} />
                            <span>
                              <Trans>Warnings</Trans>
                            </span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert size={12} />
                            <span>
                              <Trans>Issues</Trans>
                            </span>
                          </>
                        )}
                      </Status>
                    </ArchTitleGroup>
                    {verifiedDate ? (
                      <CheckedDate>
                        <Trans>Verified {verifiedDate}</Trans>
                      </CheckedDate>
                    ) : null}
                  </ArchHeader>

                  <MetaList>
                    <MetaRow>
                      <MetaTerm>
                        <Trans>OSTree commit</Trans>
                      </MetaTerm>
                      <MetaVal>
                        <code
                          className="font-mono text-xs text-zinc-800 dark:text-zinc-200"
                          title={report.ostree_commit}
                        >
                          {shortCommit}
                        </code>
                        <CopyCommitBtn
                          type="button"
                          onClick={() => handleCopyCommit(report.ostree_commit)}
                          $copied={isCopied}
                          aria-label={t`Copy commit hash`}
                          title={report.ostree_commit}
                        >
                          {isCopied ? <Check size={11} /> : <Copy size={11} />}
                          <span>{isCopied ? t`Copied` : t`Copy`}</span>
                        </CopyCommitBtn>
                      </MetaVal>
                    </MetaRow>

                    <MetaRow>
                      <MetaTerm>
                        <Trans>Runtime</Trans>
                      </MetaTerm>
                      <MetaVal>
                        <span className="truncate font-mono text-xs">{report.runtime}</span>
                        <SupportStatus $eol={report.runtime_eol} $ok={!report.runtime_eol}>
                          {report.runtime_eol ? (
                            <Trans>EOL</Trans>
                          ) : (
                            <Trans>Supported</Trans>
                          )}
                        </SupportStatus>
                      </MetaVal>
                    </MetaRow>

                    {report.electron_version ? (
                      <MetaRow>
                        <MetaTerm>Electron</MetaTerm>
                        <MetaVal>
                          <span className="font-mono text-xs">v{report.electron_version}</span>
                          <SupportStatus $eol={report.electron_eol} $ok={!report.electron_eol}>
                            {report.electron_eol ? (
                              <Trans>EOL</Trans>
                            ) : (
                              <Trans>Supported</Trans>
                            )}
                          </SupportStatus>
                        </MetaVal>
                      </MetaRow>
                    ) : null}

                    {reportInstallSize ? (
                      <MetaRow>
                        <MetaTerm>
                          <Trans>Install size</Trans>
                        </MetaTerm>
                        <MetaVal>
                          <span className="font-mono text-xs">{reportInstallSize}</span>
                        </MetaVal>
                      </MetaRow>
                    ) : null}

                    {reportDownloadSize ? (
                      <MetaRow>
                        <MetaTerm>
                          <Trans>Download size</Trans>
                        </MetaTerm>
                        <MetaVal>
                          <span className="font-mono text-xs">{reportDownloadSize}</span>
                        </MetaVal>
                      </MetaRow>
                    ) : null}
                  </MetaList>

                  {!hasErrors && !hasWarnings ? (
                    <CheckBanner>
                      <ShieldCheck size={14} className="shrink-0" />
                      <span>
                        <Trans>All automated checks passed</Trans>
                      </span>
                    </CheckBanner>
                  ) : null}

                  {report.errors.length > 0 ? (
                    <FindingsBox $tone="fail">
                      <div className="font-semibold">
                        <Trans>Errors</Trans>
                      </div>
                      <ul className="list-disc pl-4 space-y-1">
                        {report.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    </FindingsBox>
                  ) : null}

                  {hasWarnings ? (
                    <FindingsBox $tone="warn">
                      <div className="font-semibold">
                        <Trans>Warnings</Trans>
                      </div>
                      <ul className="list-disc pl-4 space-y-1">
                        {report.warnings.map((warn, i) => (
                          <li key={`w-${i}`}>{warn}</li>
                        ))}
                        {report.unstripped_updaters.map((updater, i) => (
                          <li key={`u-${i}`} className="font-mono text-[11px] break-all">
                            {updater}
                          </li>
                        ))}
                      </ul>
                    </FindingsBox>
                  ) : null}

                  <ArtifactLinks>
                    {report.audit_url ? (
                      <ArtifactLink href={report.audit_url} target="_blank" rel="noreferrer">
                        <span>
                          <Trans>Audit report (JSON)</Trans>
                        </span>
                        <ExternalLink size={12} className="text-zinc-400" />
                      </ArtifactLink>
                    ) : null}
                    {report.sbom_url ? (
                      <ArtifactLink href={report.sbom_url} target="_blank" rel="noreferrer">
                        <span>
                          <Trans>SBOM (CycloneDX)</Trans>
                        </span>
                        <ExternalLink size={12} className="text-zinc-400" />
                      </ArtifactLink>
                    ) : null}
                    {report.attestations_url ? (
                      <ArtifactLink
                        href={report.attestations_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span>
                          <Trans>GitHub Attestations</Trans>
                        </span>
                        <ExternalLink size={12} className="text-zinc-400" />
                      </ArtifactLink>
                    ) : null}
                  </ArtifactLinks>
                </ArchSection>
              );
            })
          ) : (
            <ArchSection>
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                <ShieldCheck size={16} className="shrink-0 text-muted" />
                <span>
                  <Trans>Build report pending</Trans>
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                <Trans>
                  Automated build checks and SBOM artifacts for {appName} will appear here after the next published build.
                </Trans>
              </p>
              <ArtifactLinks>
                <ArtifactLink
                  href="https://github.com/flatport/catalog/attestations"
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    <Trans>GitHub Attestations</Trans>
                  </span>
                  <ExternalLink size={12} className="text-zinc-400" />
                </ArtifactLink>
                <ArtifactLink
                  href={`https://github.com/flatport/catalog/tree/main/apps/${app.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>
                    <Trans>View Manifest on GitHub</Trans>
                  </span>
                  <ExternalLink size={12} className="text-zinc-400" />
                </ArtifactLink>
              </ArtifactLinks>
            </ArchSection>
          )}
        </div>
      </DialogBody>

      <DialogFooter>
        <DialogClose>
          <Trans>Close</Trans>
        </DialogClose>
      </DialogFooter>
    </Dialog>
  );
};
