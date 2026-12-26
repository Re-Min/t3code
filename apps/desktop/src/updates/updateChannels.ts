// Preview builds share nightly branding but ship without an update feed.
const PRERELEASE_VERSION_PATTERN = /^[^-+]+-(?:nightly|preview)\.\d{8}\.\d+$/;
const BETA_VERSION_PATTERN = /^[^-+]+-beta(?:\.\d+)+$/;

export function isNightlyDesktopVersion(version: string): boolean {
  return PRERELEASE_VERSION_PATTERN.test(version);
}

export function isBetaDesktopVersion(version: string): boolean {
  return BETA_VERSION_PATTERN.test(version);
}
