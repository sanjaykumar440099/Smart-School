import { createDecipheriv } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open as openFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from 'dotenv';

const scriptDirectory = fileURLToPath(new URL('.', import.meta.url));
const projectRoot = resolve(scriptDirectory, '..');
config({ path: resolve(projectRoot, '.env') });

const [backupArgument, targetDatabase] = process.argv.slice(2);
if (!backupArgument || !/^restore_[a-z0-9_]{1,54}$/.test(targetDatabase ?? '')) {
  throw new Error('Usage: pnpm db:restore <backups/file.ssbak> <restore_database_name>');
}
const backupPath = resolve(projectRoot, backupArgument);
const backupRoot = resolve(projectRoot, 'backups') + (process.platform === 'win32' ? '\\' : '/');
if (!backupPath.toLowerCase().startsWith(backupRoot.toLowerCase()) || !backupPath.endsWith('.ssbak')) {
  throw new Error('Backup files must be inside the ignored backups directory.');
}

const username = process.env.POSTGRES_USER;
const encodedKey = process.env.BACKUP_ENCRYPTION_KEY;
const key = encodedKey ? Buffer.from(encodedKey, 'base64') : Buffer.alloc(0);
if (!username) throw new Error('POSTGRES_USER is required in the root .env file.');
if (key.byteLength !== 32) throw new Error('BACKUP_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');

const file = await openFile(backupPath, 'r');
let sourceDatabase;
let headerLength;
let decipher;
try {
  const fixedHeader = Buffer.alloc(7);
  const fixedRead = await file.read(fixedHeader, 0, fixedHeader.length, 0);
  if (fixedRead.bytesRead !== fixedHeader.length || fixedHeader.subarray(0, 5).toString('ascii') !== 'SSBK1') {
    throw new Error('Backup file header is invalid.');
  }
  const nameLength = fixedHeader.readUInt16BE(5);
  const rest = Buffer.alloc(nameLength + 12);
  const restRead = await file.read(rest, 0, rest.length, 7);
  if (restRead.bytesRead !== rest.length) throw new Error('Backup file header is truncated.');
  sourceDatabase = rest.subarray(0, nameLength).toString('ascii');
  if (!/^(?:smart_school_platform|smart_school_template|ss_[a-f0-9]{32})$/.test(sourceDatabase)) {
    throw new Error('Backup source database name is invalid.');
  }
  const iv = rest.subarray(nameLength);
  headerLength = 7 + rest.length;
  decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(sourceDatabase, 'ascii'));
} finally {
  await file.close();
}

const docker = process.platform === 'win32' ? 'docker.exe' : 'docker';
const runDocker = (args) => new Promise((resolvePromise, reject) => {
  const child = spawn(docker, ['compose', 'exec', '-T', 'platform-db', ...args], {
    cwd: projectRoot,
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  });
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
  child.once('error', reject);
  child.once('close', (code) => code === 0 ? resolvePromise() : reject(new Error(`Docker restore command failed: ${stderr.trim()}`)));
});

await runDocker(['createdb', '-U', username, targetDatabase]);
const restore = spawn(docker, [
  'compose', 'exec', '-T', 'platform-db', 'pg_restore', '-U', username,
  '-d', targetDatabase, '--exit-on-error', '--no-owner', '--no-privileges',
], { cwd: projectRoot, stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
let restoreError = '';
restore.stderr.setEncoding('utf8');
restore.stderr.on('data', (chunk) => { restoreError = (restoreError + chunk).slice(-4000); });
const restoreExit = new Promise((resolvePromise, reject) => {
  restore.once('error', reject);
  restore.once('close', (code) => resolvePromise(code));
});
let tail = Buffer.alloc(0);
const decrypt = new Transform({
  transform(chunk, _encoding, callback) {
    const input = Buffer.concat([tail, chunk]);
    if (input.length <= 16) {
      tail = input;
      callback();
      return;
    }
    const encryptedLength = input.length - 16;
    tail = input.subarray(encryptedLength);
    try { callback(null, decipher.update(input.subarray(0, encryptedLength))); } catch (error) { callback(error); }
  },
  flush(callback) {
    try {
      if (tail.length !== 16) throw new Error('Backup authentication tag is missing.');
      decipher.setAuthTag(tail);
      this.push(decipher.final());
      callback();
    } catch (error) { callback(error); }
  },
});

try {
  await pipeline(createReadStream(backupPath, { start: headerLength }), decrypt, restore.stdin);
  const code = await restoreExit;
  if (code !== 0) throw new Error(`pg_restore failed with exit code ${String(code)}: ${restoreError.trim()}`);
  console.log(`Restored encrypted ${sourceDatabase} backup into new database ${targetDatabase}.`);
} catch (error) {
  restore.kill();
  try {
    await runDocker(['dropdb', '-U', username, targetDatabase]);
  } catch (cleanupError) {
    throw new AggregateError([error, cleanupError], `Restore failed and the partial database ${targetDatabase} could not be removed.`);
  }
  throw error;
}
