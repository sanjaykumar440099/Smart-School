export type TrustProxySetting = false | true | number | string[];

export function parseTrustProxy(value: string | undefined, nodeEnvironment: string | undefined): TrustProxySetting {
  const setting = value?.trim();
  if (!setting || setting.toLowerCase() === 'false' || setting === '0') return false;

  if (setting.toLowerCase() === 'true') {
    if (nodeEnvironment === 'production') {
      throw new Error('TRUST_PROXY=true is unsafe in production; provide explicit trusted proxy IPs or CIDRs.');
    }
    return true;
  }

  if (/^[1-9]\d*$/.test(setting)) {
    if (nodeEnvironment === 'production') {
      throw new Error('Numeric TRUST_PROXY hop counts are unsafe in production; provide explicit trusted proxy IPs or CIDRs.');
    }
    return Number(setting);
  }

  const proxies = setting.split(',').map((proxy) => proxy.trim());
  if (proxies.some((proxy) => !proxy)) {
    throw new Error('TRUST_PROXY must contain a comma-separated list of trusted proxy IPs, CIDRs, or Express proxy names.');
  }
  return proxies;
}
