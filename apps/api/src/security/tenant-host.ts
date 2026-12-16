import type { Request } from 'express';

/**
 * Resolves the tenant hostname for browser clients that call the API directly.
 *
 * Same-origin proxy deployments naturally preserve request.hostname. Direct
 * cross-origin deployments call the API by IP/CDN hostname, so School Lite
 * sends the browser tenant hostname in X-Tenant-Host. The downstream services
 * still normalize and verify this value against the platform database.
 */
export function requestTenantHost(request: Request, fallback?: string): string {
  const forwardedTenantHost = request.get('x-tenant-host')?.trim();
  if (forwardedTenantHost) return forwardedTenantHost;
  if (fallback?.trim()) return fallback.trim();

  // Direct browser-to-API calls use the API hostname (for example an IP), so
  // fall back to the browser origin when a client cannot send X-Tenant-Host.
  for (const header of ['origin', 'referer']) {
    const value = request.get(header);
    if (!value) continue;
    try {
      const hostname = new URL(value).hostname.trim();
      if (hostname) return hostname;
    } catch {
      // Ignore malformed browser headers and continue to the request hostname.
    }
  }
  return request.hostname;
}
