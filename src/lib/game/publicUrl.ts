// Lovable preview hosts sit behind a Lovable sign-in, so phones scanning the QR
// must be sent to the published site instead.
export const PUBLISHED_ORIGIN = "https://nodbromsen.lovable.app";

export function isPreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  const first = h.split(".")[0] ?? "";
  const suffixOk = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(h);
  if (suffixOk && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(first)) return true;
  if (suffixOk && /^live--[0-9a-f-]{36}(?:-thr_[a-z0-9]+)?$/.test(first)) return true;
  if (/^project--.+-dev\.lovable\.app$/.test(h)) return true;
  return /\.lovableproject(-dev)?\.com$/.test(h);
}

export function playerOrigin(loc: { hostname: string; origin: string }): string {
  return isPreviewHost(loc.hostname) ? PUBLISHED_ORIGIN : loc.origin;
}
