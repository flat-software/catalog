/**
 * Formats an upstream version string for compact UI surfaces (app cards, header
 * metadata, recently-updated chips) without losing the full string for tooltips
 * and detailed release notes.
 *
 * Examples:
 * - "1.3.4.258.gc60b10b0946a" -> "1.3.4"
 * - "159.0.8154.112"          -> "159.0"
 * - "26.1218.51550"           -> "26.1218"
 * - "2026.1223.1-lazer"       -> "2026.1223"
 * - "3.3.4.5118"              -> "3.3.4"
 * - "1.0.0.87"                -> "1.0.0"
 * - "0.1.0-beta.2"            -> "0.1.0-b2"
 * - "0.1.0-beta4"             -> "0.1.0-b4"
 */
export function formatShortVersion(raw: string): string {
  let v = raw.trim().replace(/^v/i, "");

  // Strip build metadata (+...) and git commit suffixes (.g<hex> or -g<hex>)
  v = v.replace(/\+.*$/, "").replace(/[.-]g[0-9a-f]{7,}$/i, "");

  // Compact standard prerelease tags (e.g. -beta.2 -> -b2, -alpha4 -> -a4, -rc.1 -> -rc1)
  v = v
    .replace(/-beta\.?(\d+)$/i, "-b$1")
    .replace(/-alpha\.?(\d+)$/i, "-a$1")
    .replace(/-rc\.(\d+)$/i, "-rc$1");

  // Strip non-prerelease flavor/edition suffixes (e.g. -lazer, -stable, -linux)
  if (!/-(?:a|b|rc)\d+$/i.test(v)) {
    v = v.replace(/-[a-z][a-z0-9._-]*$/i, "");
  }

  // Collapse 4+ segment dotted numeric build versions (e.g. 1.3.4.258, 159.0.8154.112)
  const fourPart = v.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)(?:\.\d+)*$/);
  if (fourPart) {
    const [, major, minor, patch] = fourPart;
    return Number(patch) >= 1000 ? `${major}.${minor}` : `${major}.${minor}.${patch}`;
  }

  // Collapse 3-segment CalVer YYYY.MMDD.patch (e.g. 2026.1223.1 -> 2026.1223)
  const calVer = v.match(/^(\d{4})\.(\d{4})\.\d+$/);
  if (calVer) {
    return `${calVer[1]}.${calVer[2]}`;
  }

  // Collapse 3-segment versions whose patch is a 5+ digit build number (e.g. 26.1218.51550)
  const hugePatch = v.match(/^(\d+)\.(\d+)\.(\d{5,})$/);
  if (hugePatch) {
    return `${hugePatch[1]}.${hugePatch[2]}`;
  }

  return v;
}
