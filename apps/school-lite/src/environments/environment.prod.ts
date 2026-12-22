export const environment = {
  mapsBrowserKey: '',
  production: true,
  apiUrl: 'https://203.57.85.245/api/v1',
  // Leave blank to derive the tenant from the browser hostname. Set this only
  // when the deployed API host differs from the tenant's public hostname.
  tenantHost: '',
} as const;
