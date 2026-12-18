import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  createSecretStore,
  LocalEncryptedSecretStore,
  OpenBaoSecretStore,
  validateProductionSecretStore,
} from '@smart-school/secret-store';

function requestUrl(input: Parameters<typeof globalThis.fetch>[0]): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

const credentialFiles: string[] = [];
const originalNodeExtraCaCerts = process.env.NODE_EXTRA_CA_CERTS;
async function store(fetch:typeof globalThis.fetch, extra = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'bao-test-'));
  const roleIdFile = join(directory, 'role');
  const secretIdFile = join(directory, 'secret');
  const caCertificateFile = join(directory, 'ca.crt');
  await writeFile(roleIdFile, 'role-test');
  await writeFile(secretIdFile, 'secret-test');
  await writeFile(
    caCertificateFile,
    '-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----\n',
  );
  credentialFiles.push(directory);
  return new OpenBaoSecretStore({
    address: 'https://bao.test',
    mount: 'smart-school',
    roleIdFile,
    secretIdFile,
    caCertificateFile,
    fetch,
    ...extra,
  });
}
function response(status:number, body = {}) {
  if (status === 204) return new Response(null, { status });
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
afterEach(async () => {
  vi.restoreAllMocks();
  if (originalNodeExtraCaCerts === undefined)
    delete process.env.NODE_EXTRA_CA_CERTS;
  else process.env.NODE_EXTRA_CA_CERTS = originalNodeExtraCaCerts;
  for (const d of credentialFiles.splice(0))
    await rm(d, { recursive: true, force: true });
});
describe('OpenBaoSecretStore', () => {
  it('logs in with AppRole and uses KV v2 with a deterministic hashed path', async () => {
    const calls:[string,RequestInit][] = [];
    const s = await store(async (url, init) => {
      calls.push([requestUrl(url), init??{}]);
      return requestUrl(url).endsWith('/login')
        ? response(200, {
            auth: { client_token: 'token', lease_duration: 3600 },
          })
        : response(200, {
            data: { data: { connectionString: 'postgres://safe' } },
          });
    });
    const ref = 'secret-ref';
    await expect(s.get(ref)).resolves.toEqual({
      connectionString: 'postgres://safe',
    });
    expect(calls[0][1].body).toContain('role-test');
    expect(calls[1][0]).toContain(
      '/v1/smart-school/data/schools/' +
        createHash('sha256').update(ref).digest('hex'),
    );
    expect(new Headers(calls[1][1].headers).get('x-vault-token')).toBe('token');
  });
  it('shares one login across concurrent operations', async () => {
    let logins = 0;
    const s = await store(async (url) => {
      if (requestUrl(url).endsWith('/login')) {
        logins++;
        await new Promise((r) => setTimeout(r, 10));
        return response(200, {
          auth: { client_token: 't', lease_duration: 3600 },
        });
      }
      return response(200, { data: { data: { ok: true } } });
    });
    await Promise.all([s.get('a'), s.get('b'), s.get('c')]);
    expect(logins).toBe(1);
  });
  it('reports rejected AppRole authentication without exposing server details', async () => {
    const s = await store(async () =>
      response(400, { errors: ['secret_id is invalid'] }),
    );

    await expect(s.get('a')).rejects.toMatchObject({
      code: 'AUTHENTICATION_FAILED',
    });
    await expect(s.get('a')).rejects.not.toThrow('secret_id is invalid');
  });
  it('reauthenticates on token expiry response once', async () => {
    let calls = 0;
    const s = await store(async (url) => {
      if (requestUrl(url).endsWith('/login'))
        return response(200, {
          auth: { client_token: 't' + ++calls, lease_duration: 3600 },
        });
      return calls === 1
        ? response(401)
        : response(200, { data: { data: { ok: true } } });
    });
    await expect(s.get('a')).resolves.toEqual({ ok: true });
    expect(calls).toBe(2);
  });
  it('reauthenticates once when an expired OpenBao token returns HTTP 403', async () => {
    let logins = 0;
    let reads = 0;
    const s = await store(async (url) => {
      if (requestUrl(url).endsWith('/login'))
        return response(200, {
          auth: { client_token: `token-${++logins}`, lease_duration: 3600 },
        });
      reads += 1;
      return reads === 1
        ? response(403)
        : response(200, { data: { data: { ok: true } } });
    });

    await expect(s.get('a')).resolves.toEqual({ ok: true });
    expect(logins).toBe(2);
    expect(reads).toBe(2);
  });
  it('preserves genuine permission denial after one refreshed-token attempt', async () => {
    let logins = 0;
    let reads = 0;
    const s = await store(async (url) => {
      if (requestUrl(url).endsWith('/login'))
        return response(200, {
          auth: { client_token: `token-${++logins}`, lease_duration: 3600 },
        });
      reads += 1;
      return response(403, { errors: ['secret-specific policy detail'] });
    });

    await expect(s.get('a')).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    expect(logins).toBe(2);
    expect(reads).toBe(2);
  });
  it('does not blindly retry ambiguous put failures', async () => {
    let writes = 0;
    const s = await store(async (url) => {
      if (requestUrl(url).endsWith('/login'))
        return response(200, {
          auth: { client_token: 't', lease_duration: 3600 },
        });
      writes++;
      throw new Error('socket hang up');
    });
    await expect(s.put('a', { password: 's', databaseName:'demo',username:'demo',connectionString:'postgresql://localhost/demo' })).rejects.toMatchObject({
      code: 'CONNECTION_ERROR',
    });
    expect(writes).toBe(1);
  });
  it('supports soft delete through the KV v2 data endpoint', async () => {
    const paths:[string,string|undefined][] = [];
    const s = await store(async (url, init) => {
      paths.push([requestUrl(url), init?.method]);
      return requestUrl(url).endsWith('/login')
        ? response(200, { auth: { client_token: 't', lease_duration: 3600 } })
        : response(204);
    });
    await s.delete('ref');
    expect(paths[1][0]).toContain('/v1/smart-school/data/schools/');
  });
  it('rejects redirects without following them or forwarding the token', async () => {
    let calls = 0;
    let operationInit:RequestInit|undefined;
    const s = await store(async (url, init) => {
      calls += 1;
      if (requestUrl(url).endsWith('/login'))
        return response(200, {
          auth: { client_token: 'token', lease_duration: 3600 },
        });
      operationInit = init;
      return response(302, {});
    });

    await expect(s.get('a')).rejects.toMatchObject({
      code: 'REDIRECT_REJECTED',
    });
    expect(calls).toBe(2);
    expect(operationInit?.redirect).toBe('manual');
  });
  it('surfaces permission denial without response content', async () => {
    const s = await store(async (url) =>
      requestUrl(url).endsWith('/login')
        ? response(200, { auth: { client_token: 't', lease_duration: 3600 } })
        : response(403, { errors: ['secret leakage'] }),
    );
    await expect(s.get('a')).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(s.get('a')).rejects.not.toThrow('secret leakage');
  });
  it('sanitizes TLS failures and does not retry them', async () => {
    let calls = 0;
    const s = await store(async () => {
      calls++;
      const e = new Error('bad certificate');
      e.cause = { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' };
      throw e;
    });
    await expect(s.get('a')).rejects.toMatchObject({ code: 'TLS_ERROR' });
    expect(calls).toBe(1);
  });
  it('reports bounded request timeouts', async () => {
    const s = await store(
      async () => {
        const e = new Error('request timeout');
        e.name = 'TimeoutError';
        throw e;
      },
      { maxRetries: 0 },
    );
    await expect(s.get('a')).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
  it('fails clearly for missing credential files', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'bao-test-ca-'));
    credentialFiles.push(directory);
    const caCertificateFile = join(directory, 'ca.crt');
    await writeFile(
      caCertificateFile,
      '-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----\n',
    );
    process.env.NODE_EXTRA_CA_CERTS = caCertificateFile;
    const s = new OpenBaoSecretStore({
      address: 'https://bao.test',
      roleIdFile: 'missing-role-file',
      secretIdFile: 'missing-secret-file',
      caCertificateFile,
    });
    await expect(s.get('a')).rejects.toMatchObject({
      code: 'MISSING_CREDENTIALS',
    });
  });
  it('rejects an unavailable CA file and disabled TLS verification', async () => {
    await expect(
      store(async () => response(200), {
        caCertificateFile: join(tmpdir(), 'missing-openbao-ca.crt'),
      }),
    ).rejects.toMatchObject({ code: 'CA_CERTIFICATE_UNAVAILABLE' });
    await expect(
      store(async () => response(200), {
        env: { NODE_TLS_REJECT_UNAUTHORIZED: '0' },
      }),
    ).rejects.toMatchObject({ code: 'INSECURE_TLS_CONFIGURATION' });
  });
  it('disallows injected HTTP transports in production', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'bao-test-transport-'));
    credentialFiles.push(directory);
    const caCertificateFile = join(directory, 'ca.crt');
    await writeFile(
      caCertificateFile,
      '-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----\n',
    );
    const previousNodeExtraCaCerts = process.env.NODE_EXTRA_CA_CERTS;
    process.env.NODE_EXTRA_CA_CERTS = caCertificateFile;
    try {
      expect(
        () =>
          new OpenBaoSecretStore({
            address: 'https://bao.test',
            roleIdFile: 'role',
            secretIdFile: 'secret',
            caCertificateFile,
            fetch: async () => response(200),
            env: { NODE_ENV: 'production' },
          }),
      ).toThrow(/Custom HTTP transports are disabled/);
    } finally {
      if (previousNodeExtraCaCerts === undefined)
        delete process.env.NODE_EXTRA_CA_CERTS;
      else process.env.NODE_EXTRA_CA_CERTS = previousNodeExtraCaCerts;
    }
  });
  it('enforces production OpenBao configuration and retains local development', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'bao-test-prod-'));
    credentialFiles.push(directory);
    const caCertificateFile = join(directory, 'ca.crt');
    await writeFile(
      caCertificateFile,
      '-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----\n',
    );
    process.env.NODE_EXTRA_CA_CERTS = caCertificateFile;
    expect(
      createSecretStore({
        env: {
          NODE_ENV: 'test',
          SECRET_STORE_DRIVER: 'local',
          DATABASE_SECRET_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
        },
      }),
    ).toBeInstanceOf(LocalEncryptedSecretStore);
    expect(() =>
      validateProductionSecretStore({
        NODE_ENV: 'production',
        SECRET_STORE_DRIVER: 'local',
      }),
    ).toThrow(/Production requires/);
    expect(() =>
      validateProductionSecretStore({
        NODE_ENV: 'production',
        SECRET_STORE_DRIVER: 'openbao',
        OPENBAO_ADDR: 'http://bao',
        OPENBAO_ROLE_ID_FILE: 'r',
        OPENBAO_SECRET_ID_FILE: 's',
        NODE_EXTRA_CA_CERTS: caCertificateFile,
      }),
    ).toThrow(/HTTPS/);
    expect(() =>
      validateProductionSecretStore({
        NODE_ENV: 'production',
        SECRET_STORE_DRIVER: 'openbao',
        OPENBAO_ADDR: 'https://bao',
        OPENBAO_ROLE_ID_FILE: 'r',
        OPENBAO_SECRET_ID_FILE: 's',
        NODE_EXTRA_CA_CERTS: caCertificateFile,
      }),
    ).not.toThrow();
    expect(() =>
      validateProductionSecretStore({
        NODE_ENV: 'production',
        SECRET_STORE_DRIVER: 'openbao',
        OPENBAO_ADDR: 'https://bao',
        OPENBAO_ROLE_ID_FILE: 'r',
        OPENBAO_SECRET_ID_FILE: 's',
      }),
    ).toThrow(/NODE_EXTRA_CA_CERTS/);
  });
  it('refreshes token when within the safety expiry window', async () => {
    let now = 1000,
      login = 0;
    const s = await store(
      async (url) =>
        requestUrl(url).endsWith('/login')
          ? response(200, {
              auth: { client_token: 't' + ++login, lease_duration: 3600 },
            })
          : response(200, { data: { data: {} } }),
      { now: () => now },
    );
    await s.get('ref');
    expect(login).toBe(1);
    now += 3571_000;
    await s.get('ref');
    expect(login).toBe(2);
  });
});
