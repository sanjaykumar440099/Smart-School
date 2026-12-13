import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalEncryptedSecretStore } from '@smart-school/secret-store';

describe('LocalEncryptedSecretStore', () => {
  let directory: string;
  let store: LocalEncryptedSecretStore;
  const secretReference =
    'local-secret://school/6f0bbdc6-7738-4e48-aad6-8a89adf8e7ae';
  const credentials = {
    connectionString:
      'postgresql://school_user:private-password@localhost:55432/school_db',
    databaseName: 'school_db',
    username: 'school_user',
    password: 'private-password',
  };

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'smart-school-secrets-'));
    store = new LocalEncryptedSecretStore({
      directory,
      key: randomBytes(32).toString('base64'),
    });
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('encrypts connection data at rest and decrypts it for a matching reference', async () => {
    await store.put(secretReference, credentials);
    const filename =
      createHash('sha256').update(secretReference).digest('hex') + '.json';
    const encryptedFile = await readFile(join(directory, filename), 'utf8');

    expect(encryptedFile).not.toContain('private-password');
    expect(await store.get(secretReference)).toEqual(credentials);
  });

  it('rejects a tampered encrypted envelope', async () => {
    await store.put(secretReference, credentials);
    const filename =
      createHash('sha256').update(secretReference).digest('hex') + '.json';
    const envelope = JSON.parse(
      await readFile(join(directory, filename), 'utf8'),
    );
    envelope.ciphertext = Buffer.alloc(40, 65).toString('base64url');
    await writeFile(
      join(directory, filename),
      JSON.stringify(envelope),
      'utf8',
    );

    await expect(store.get(secretReference)).rejects.toThrow();
  });

  it('normalizes a missing local secret to NOT_FOUND', async () => {
    await expect(store.get(secretReference)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('refuses to use the local secret store in production', () => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      expect(
        () =>
          new LocalEncryptedSecretStore({
            directory,
            key: randomBytes(32).toString('base64'),
          }),
      ).toThrow(/disabled in production/i);
    } finally {
      if (previousEnvironment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment;
    }
  });
});
