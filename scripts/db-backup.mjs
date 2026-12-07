import { createCipheriv, randomBytes } from 'node:crypto';
import { mkdir, rm, createWriteStream } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { config } from 'dotenv';

const mkdirAsync = promisify(mkdir);
const scriptDirectory = fileURLToPath(new URL('.', import.meta.url));
const projectRoot = resolve(scriptDirectory, '..');
config({ path: resolve(projectRoot, '.env') });

const sourceDatabase = process.argv[2];
const databasePattern = /^(?:smart_school_platform|smart_school_template|ss_[a-f0-9]{32})$/;
if (!sourceDatabase || !databasePattern.test(sourceDatabase)) {
  throw new Error('Usage: pnpm db:backup <smart_school_platform|smart_school_template|ss_<32 hex chars>>');
}

const username = process.env.POSTGRES_USER;
const encodedKey = process.env.BACKUP_ENCRYPTION_KEY;
const key = encodedKey ? Buffer.from(encodedKey, 'base64') : Buffer.alloc(0);
if (!username) throw new Error('POSTGRES_USER is required in the root .env file.');
if (key.byteLength !== 32) throw new Error('BACKUP_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');

const backupDirectory = resolve(projectRoot, 'backups');
await mkdirAsync(backupDirectory, { recursive: true });
const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 17);
const backupPath = resolve(backupDirectory, `${sourceDatabase}-${timestamp}.ssbak`);
const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm', key, iv);
cipher.setAAD(Buffer.from(sourceDatabase, 'ascii'));
const nameBytes = Buffer.from(sourceDatabase, 'ascii');
const header = Buffer.concat([Buffer.from('SSBK1', 'ascii'), Buffer.from([0, nameBytes.length]), nameBytes, iv]);

const docker = process.platform === 'win32' ? 'docker.exe' : 'docker';
const dump = spawn(docker, [
  'compose', 'exec', '-T', 'platform-db', 'pg_dump', '-U', username,
  '-d', sourceDatabase, '-Fc', '--no-owner', '--no-acl',
], { cwd: projectRoot, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let errorOutput = '';
dump.stderr.setEncoding('utf8');
dump.stderr.on('data', (chunk) => { errorOutput = (errorOutput + chunk).slice(-4000); });
const exit = new Promise((resolvePromise, reject) => {
  dump.once('error', reject);
  dump.once('close', (code) => resolvePromise(code));
});
const encrypt = new Transform({
  transform(chunk, _encoding, callback) {
    try { callback(null, cipher.update(chunk)); } catch (error) { callback(error); }
  },
  flush(callback) {
    try {
      this.push(cipher.final());
      this.push(cipher.getAuthTag());
      callback();
    } catch (error) { callback(error); }
  },
});
const output = createWriteStream(backupPath, { flags: 'wx', mode: 0o600 });
output.write(header);

try {
  await pipeline(dump.stdout, encrypt, output);
  const code = await exit;
  if (code !== 0) throw new Error(`pg_dump failed with exit code ${String(code)}: ${errorOutput.trim()}`);
  console.log(`Encrypted backup created: ${backupPath}`);
} catch (error) {
  dump.kill();
  await rm(backupPath, { force: true });
  throw error;
}
