const GA_MEASUREMENT_ID_RE = /^G-[A-Z0-9]{6,20}$/i;

/**
 * Validates Google Analytics 4 Measurement IDs (e.g. G-XXXXXXXXXX) before injecting gtag.js.
 */
export function isValidGaMeasurementId(raw: string | undefined | null): raw is string {
  if (!raw) return false;
  return GA_MEASUREMENT_ID_RE.test(raw.trim());
}

/**
 * Redacts private share tokens, incident tokens, invitation tokens, workspace IDs,
 * and strips query strings / hashes so sensitive identifiers never leak to Google Analytics.
 */
export function sanitizeAnalyticsPath(rawPath: string | undefined | null): string {
  if (!rawPath) return '/';
  const withoutHash = rawPath.split('#')[0] ?? '/';
  const withoutQuery = withoutHash.split('?')[0] ?? '/';
  const trimmed = withoutQuery.trim();
  if (!trimmed || !trimmed.startsWith('/')) return '/';

  return trimmed
    .replace(/^(\/incidents\/)[^/]+/i, '$1:token')
    .replace(/^(\/share\/)[^/]+/i, '$1:token')
    .replace(/^(\/invitations\/)[^/]+/i, '$1:token')
    .replace(/^(\/workspaces\/)[^/]+/i, '$1:workspaceId');
}
