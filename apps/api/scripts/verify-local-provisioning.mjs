import { randomBytes, randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as PlatformPrismaClient } from '@smart-school/database-clients/platform';
import { PrismaClient as SchoolPrismaClient } from '@smart-school/database-clients/school';
import { LocalEncryptedSecretStore } from '@smart-school/secret-store';
import { Client } from 'pg';
import sharp from 'sharp';

const scriptDirectory = fileURLToPath(new URL('.', import.meta.url));
config({ path: resolve(scriptDirectory, '../../../.env') });

const platformUrl = process.env.PLATFORM_DATABASE_URL;
const adminUrl = process.env.PLATFORM_DB_ADMIN_URL;
if (!platformUrl || !adminUrl) throw new Error('Platform and admin database URLs are required.');

const platform = new PlatformPrismaClient({ adapter: new PrismaPg({ connectionString: platformUrl }) });
const secretStore = new LocalEncryptedSecretStore();
const id = randomUUID();
const suffix = id.slice(0, 8);
const email = `provisioning-check-${suffix}@example.test`;
const superAdminPassword = randomBytes(32).toString('base64url');
const schoolAdminPassword = randomBytes(32).toString('base64url');
const schoolAdminEmail = `school-admin-${id.slice(0, 8)}@example.test`;
const slug = `provisioning-check-${suffix}`;
const hostname = `${slug}.smart-school.test`;
let databaseName;
let secretReference;
let schoolId;
let jobId;
let platformUserId;
let schoolAdminUserId;
let logoObjectKey;
let shouldCleanup = true;

const quoteIdentifier = (value) => `"${value.replaceAll('"', '""')}"`;
const requestJson = (method, pathname, body, host, accessToken) =>
  new Promise((resolvePromise, reject) => {
    const headers = { host };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (accessToken) headers.authorization = `Bearer ${accessToken}`;
    const request = httpRequest(
      {
        hostname: '127.0.0.1',
        port: 3000,
        path: pathname,
        method,
        headers,
      },
      (response) => {
        let responseBody = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (responseBody += chunk));
        response.on('end', () => resolvePromise({ status: response.statusCode ?? 0, body: JSON.parse(responseBody || '{}') }));
      },
    );
    request.on('error', reject);
    request.end(body === undefined ? undefined : JSON.stringify(body));
  });
const postJson = (pathname, body, host) => requestJson('POST', pathname, body, host);
const postImage = (pathname, image, host, accessToken) =>
  new Promise((resolvePromise, reject) => {
    const boundary = `----SmartSchool${randomUUID().replaceAll('-', '')}`;
    const prefix = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="school-logo.png"\r\nContent-Type: image/png\r\n\r\n`,
    );
    const suffix = Buffer.from(`\r\n--${boundary}--\r\n`);
    const body = Buffer.concat([prefix, image, suffix]);
    const request = httpRequest(
      {
        hostname: '127.0.0.1',
        port: 3000,
        path: pathname,
        method: 'POST',
        headers: {
          host,
          authorization: `Bearer ${accessToken}`,
          'content-type': `multipart/form-data; boundary=${boundary}`,
          'content-length': body.length,
        },
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolvePromise({ status: response.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') }));
      },
    );
    request.on('error', reject);
    request.end(body);
  });
const getBinary = (pathname, host) =>
  new Promise((resolvePromise, reject) => {
    const request = httpRequest(
      { hostname: '127.0.0.1', port: 3000, path: pathname, method: 'GET', headers: { host } },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolvePromise({ status: response.statusCode ?? 0, contentType: response.headers['content-type'], body: Buffer.concat(chunks) }));
      },
    );
    request.on('error', reject);
    request.end();
  });

try {
  await platform.$connect();
  const passwordHash = await argon2.hash(superAdminPassword, { type: argon2.argon2id, memoryCost: 65_536, timeCost: 3, parallelism: 1 });
  const user = await platform.platformUser.create({
    data: { email, passwordHash, firstName: 'Temporary', lastName: 'Verifier', platformRole: 'SUPER_ADMIN' },
    select: { id: true },
  });
  platformUserId = user.id;

  const login = await fetch('http://127.0.0.1:3000/api/v1/auth/platform/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: superAdminPassword }),
  });
  if (!login.ok) throw new Error(`Super Admin login smoke check failed with HTTP ${login.status}.`);
  const { accessToken } = await login.json();

  const registration = await fetch('http://127.0.0.1:3000/api/v1/platform/schools', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
      'idempotency-key': randomUUID(),
    },
    body: JSON.stringify({
      name: 'Provisioning Smoke Check',
      slug,
      hostname,
      adminEmail: schoolAdminEmail,
      adminFirstName: 'School',
      adminLastName: 'Admin',
      adminInitialPassword: schoolAdminPassword,
    }),
  });
  if (!registration.ok) throw new Error(`School registration smoke check failed with HTTP ${registration.status}.`);
  const created = await registration.json();
  schoolId = created.schoolId;
  databaseName = `ss_${schoolId.replaceAll('-', '')}`;
  secretReference = `local-secret://school/${schoolId}`;
  schoolAdminUserId = (await platform.platformUser.findUniqueOrThrow({
    where: { email: schoolAdminEmail },
    select: { id: true },
  })).id;
  jobId = created.provisioningJobId;

  const deadline = Date.now() + 180_000;
  let job;
  while (Date.now() < deadline) {
    job = await platform.provisioningJob.findUnique({ where: { id: jobId }, select: { status: true, errorCode: true, errorMessage: true } });
    if (job?.status === 'SUCCEEDED' || job?.status === 'FAILED') break;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 1_000));
  }
  if (job?.status !== 'SUCCEEDED') {
    const state = job?.status ?? 'MISSING';
    throw new Error(`School provisioning did not succeed; final job state: ${state}, code: ${job?.errorCode ?? 'none'}, detail: ${job?.errorMessage ?? 'none'}.`);
  }

  const school = await platform.school.findUniqueOrThrow({
    where: { id: schoolId },
    select: { status: true, databaseName: true, databaseSecretRef: true },
  });
  const domain = await platform.schoolDomain.findFirstOrThrow({ where: { schoolId, isPrimary: true }, select: { id: true } });
  await platform.schoolDomain.update({ where: { id: domain.id }, data: { verifiedAt: new Date(), verificationTokenHash: null } });

  const schoolLogin = await postJson(
    '/api/v1/auth/school/login',
    {
      email: schoolAdminEmail,
      password: schoolAdminPassword,
    },
    hostname,
  );
  if (schoolLogin.status !== 200 || !schoolLogin.body.accessToken) {
    throw new Error(`School Admin login smoke check failed with HTTP ${schoolLogin.status}.`);
  }
  const schoolSession = await postJson(
    '/api/v1/auth/school/session',
    {},
    hostname,
  );
  // A session request also requires the minted bearer token.
  const authorizedSession = await requestJson(
    'POST',
    '/api/v1/auth/school/session',
    {},
    hostname,
    schoolLogin.body.accessToken,
  );
  if (schoolSession.status !== 401) throw new Error('School session route accepted a request without a bearer token.');
  if (authorizedSession.status !== 200 || authorizedSession.body.user.schoolId !== schoolId) {
    throw new Error(`School session verification failed with HTTP ${authorizedSession.status}.`);
  }
  const crossTenantSession = await requestJson(
    'POST',
    '/api/v1/auth/school/session',
    {},
    'other.smart-school.test',
    schoolLogin.body.accessToken,
  );
  if (crossTenantSession.status !== 401) throw new Error('School access token was accepted on a different school hostname.');

  const dashboard = await requestJson(
    'GET',
    '/api/v1/school/dashboard',
    undefined,
    hostname,
    schoolLogin.body.accessToken,
  );
  if (dashboard.status !== 200 || dashboard.body.school.id !== schoolId) {
    throw new Error(`School dashboard authorization failed with HTTP ${dashboard.status}.`);
  }
  const brandingUpdate = await requestJson(
    'PATCH',
    '/api/v1/school/branding',
    { primaryColor: '#4b62d2', defaultLanguage: 'HI', themeMode: 'DARK' },
    hostname,
    schoolLogin.body.accessToken,
  );
  if (brandingUpdate.status !== 200) throw new Error(`School branding update failed with HTTP ${brandingUpdate.status}.`);

  const logoPng = await sharp({ create: { width: 32, height: 16, channels: 4, background: '#4267d5' } }).png().toBuffer();
  const upload = await postImage('/api/v1/school/branding/logo', logoPng, hostname, schoolLogin.body.accessToken);
  if (upload.status !== 201 || !upload.body.objectKey?.startsWith(`schools/${schoolId}/branding/logo-`)) {
    throw new Error(`School logo upload failed with HTTP ${upload.status}.`);
  }
  logoObjectKey = upload.body.objectKey;
  const fileName = logoObjectKey.split('/').at(-1);
  const assetPath = `/api/v1/public/assets/${schoolId}/${encodeURIComponent(fileName)}`;
  const logoAsset = await getBinary(assetPath, hostname);
  if (logoAsset.status !== 200 || logoAsset.contentType !== 'image/webp' || (await sharp(logoAsset.body).metadata()).format !== 'webp') {
    throw new Error(`Public school logo retrieval failed with HTTP ${logoAsset.status}.`);
  }
  const crossHostAsset = await getBinary(assetPath, 'other.smart-school.test');
  if (crossHostAsset.status !== 404) throw new Error('A school logo was served on a different school hostname.');

  const publicConfig = await requestJson('GET', '/api/v1/public/tenant-config', undefined, hostname);
  if (publicConfig.status !== 200 || publicConfig.body.branding.primaryColor !== '#4b62d2'
    || !publicConfig.body.branding.logoUrl?.includes(encodeURIComponent(fileName))) {
    throw new Error('Updated school branding was not available from the public tenant endpoint.');
  }

  const credentials = await secretStore.get(school.databaseSecretRef);
  const schoolClient = new SchoolPrismaClient({ adapter: new PrismaPg({ connectionString: credentials.connectionString }) });
  try {
    const metadata = await schoolClient.schoolDatabaseMetadata.findUnique({ where: { schoolId } });
    const expectedDatabaseName = `ss_${schoolId.replaceAll('-', '')}`;
    if (school.status !== 'ACTIVE' || school.databaseName !== expectedDatabaseName || !metadata || metadata.provisioningJobId !== jobId) {
      throw new Error('Provisioned school database metadata did not match the platform record.');
    }
  } finally {
    await schoolClient.$disconnect();
  }
  console.log('PASS: Super Admin and School Admin login, verified-host tenant binding, school registration, separate database migration, encrypted secret storage, activation, and school-scoped logo upload.');
} finally {
  if (jobId) {
    let currentJob = await platform.provisioningJob.findUnique({ where: { id: jobId }, select: { status: true } }).catch(() => null);
    if (currentJob?.status === 'QUEUED') {
      await platform.provisioningJob.updateMany({
        where: { id: jobId, status: 'QUEUED' },
        data: { status: 'FAILED', finishedAt: new Date(), errorCode: 'SMOKE_TEST_CLEANUP' },
      });
      currentJob = await platform.provisioningJob.findUnique({ where: { id: jobId }, select: { status: true } }).catch(() => null);
    }
    if (currentJob?.status === 'RUNNING') {
      shouldCleanup = false;
      console.error(`Cleanup skipped because test provisioning job ${jobId} is still running.`);
    }
  }

  if (shouldCleanup) {
    if (schoolId) {
      if (logoObjectKey && (process.env.ASSET_STORAGE_DRIVER ?? 'local') === 'local') {
        const projectRoot = resolve(scriptDirectory, '../../..');
        const assetPath = resolve(projectRoot, '.local-assets', ...logoObjectKey.split('/'));
        await unlink(assetPath).catch((error) => {
          if (error.code !== 'ENOENT') throw error;
        });
      }
      await secretStore.delete(secretReference).catch(() => undefined);
      const admin = new Client({ connectionString: adminUrl });
      try {
        await admin.connect();
        await admin.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(databaseName)} WITH (FORCE)`);
        const roleId = schoolId.replaceAll('-', '').slice(0, 24);
        await admin.query(`DROP ROLE IF EXISTS ${quoteIdentifier(`ss_app_${roleId}`)}`);
      } finally {
        await admin.end().catch(() => undefined);
      }
      await platform.school.deleteMany({ where: { id: schoolId } });
    }
    if (schoolAdminUserId) await platform.platformUser.deleteMany({ where: { id: schoolAdminUserId } });
    else if (schoolAdminEmail) await platform.platformUser.deleteMany({ where: { email: schoolAdminEmail } });
    if (platformUserId) await platform.platformUser.deleteMany({ where: { id: platformUserId } });
  }
  await platform.$disconnect();
}
