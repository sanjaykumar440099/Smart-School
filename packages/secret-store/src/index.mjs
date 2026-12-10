import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export class LocalEncryptedSecretStore {
  constructor(options = {}) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('LocalEncryptedSecretStore is disabled in production; configure a managed secret-store adapter.');
    }
    this.directory = resolve(options.directory ?? process.env.LOCAL_SECRET_DIRECTORY ?? resolve(process.cwd(), '../../.local-secrets'));
    const encodedKey = options.key ?? process.env.DATABASE_SECRET_ENCRYPTION_KEY;
    const key = encodedKey ? Buffer.from(encodedKey, 'base64') : Buffer.alloc(0);
    if (key.byteLength !== 32) {
      throw new Error('DATABASE_SECRET_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
    }
    this.key = key;
  }

  async put(secretReference, value) {
    const target = this.filePath(secretReference);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(Buffer.from(secretReference, 'utf8'));
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(value), 'utf8'),
      cipher.final(),
    ]);
    const envelope = JSON.stringify({
      version: 1,
      iv: iv.toString('base64url'),
      tag: cipher.getAuthTag().toString('base64url'),
      ciphertext: encrypted.toString('base64url'),
    });
    const temporary = `${target}.${randomBytes(8).toString('hex')}.tmp`;
    try {
      await writeFile(temporary, envelope, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async get(secretReference) {
    const envelope = JSON.parse(await readFile(this.filePath(secretReference), 'utf8'));
    if (envelope.version !== 1) throw new Error('Unsupported encrypted secret format.');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(envelope.iv, 'base64url'),
    );
    decipher.setAAD(Buffer.from(secretReference, 'utf8'));
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64url'));
    const cleartext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    return JSON.parse(cleartext);
  }

  async delete(secretReference) {
    await rm(this.filePath(secretReference), { force: true });
  }

  filePath(secretReference) {
    const id = createHash('sha256').update(secretReference).digest('hex');
    return resolve(this.directory, `${id}.json`);
  }
}
