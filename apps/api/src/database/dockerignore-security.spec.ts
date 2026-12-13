import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Docker build-context security exclusions', () => {
  const projectRoot = resolve(process.cwd(), '../..');
  const dockerignore = readFileSync(
    resolve(projectRoot, '.dockerignore'),
    'utf8',
  );

  it('excludes credentials, private keys, recovery material, and OpenBao runtime data', () => {
    for (const pattern of [
      '.env*',
      '!.env.example',
      '**/*.pem',
      '**/*.key',
      '**/*.p12',
      '**/*.pfx',
      '**/*role-id*',
      '**/*secret-id*',
      '**/*credentials*',
      '**/*unseal*',
      '**/*unseal-key*',
      '**/*unseal_key*',
      '**/*recovery*',
      '**/*recovery-key*',
      '**/*recovery_key*',
      '**/*root-token*',
      '**/.vault-token',
      '**/*vault-token*',
      'infrastructure/openbao/',
      '**/openbao/data/',
      '**/openbao/storage/',
      '**/openbao/raft/',
      '**/openbao/audit/',
      '**/openbao/logs/',
    ]) {
      expect(dockerignore).toContain(pattern);
    }
  });

  it('keeps API and Worker credential bind mounts separate and read only', () => {
    const compose = readFileSync(
      resolve(projectRoot, 'docker-compose.prod.yml'),
      'utf8',
    );
    for (const mount of [
      '/srv/smart-school/infrastructure/openbao/tls/ca.crt:/run/secrets/openbao_ca.crt:ro',
      '/etc/smart-school/secrets/api-role-id:/run/secrets/openbao_api_role_id:ro',
      '/etc/smart-school/secrets/api-secret-id:/run/secrets/openbao_api_secret_id:ro',
      '/etc/smart-school/secrets/worker-role-id:/run/secrets/openbao_worker_role_id:ro',
      '/etc/smart-school/secrets/worker-secret-id:/run/secrets/openbao_worker_secret_id:ro',
    ]) {
      expect(compose).toContain(mount);
    }
  });
});
