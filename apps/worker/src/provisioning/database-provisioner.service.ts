import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as SchoolPrismaClient } from '@smart-school/database-clients/school';
import { createSecretStore } from '@smart-school/secret-store';
import { Client } from 'pg';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';

interface ProvisioningSchool {
  id: string;
  databaseName: string;
  databaseSecretRef: string;
}

@Injectable()
export class DatabaseProvisionerService {
  private readonly secrets = createSecretStore();

  constructor(private readonly platformPrisma: PlatformPrismaService) {}

  async provision(school: ProvisioningSchool, jobId: string): Promise<void> {
    await this.withSchoolLock(school.id, async () => {
      const credentials = await this.loadOrCreateDatabase(school);
      await this.deploySchoolSchema(credentials.connectionString);
      await this.writeInitialMetadata(
        school.id,
        jobId,
        credentials.connectionString,
      );

      await this.platformPrisma.$transaction([
        this.platformPrisma.school.update({
          where: { id: school.id },
          data: { status: 'ACTIVE' },
        }),
        this.platformPrisma.schoolMembership.updateMany({
          where: { schoolId: school.id, status: 'INVITED' },
          data: { status: 'ACTIVE' },
        }),
        this.platformPrisma.provisioningJob.update({
          where: { id: jobId },
          data: {
            status: 'SUCCEEDED',
            heartbeatAt: null,
            finishedAt: new Date(),
            errorCode: null,
            errorMessage: null,
          },
        }),
      ]);
    });
  }

  private async withSchoolLock<T>(
    schoolId: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    const platformUrl = process.env.PLATFORM_DATABASE_URL;
    if (!platformUrl)
      throw new Error(
        'PLATFORM_DATABASE_URL is required for provisioning locks.',
      );

    const lockKey = BigInt.asIntN(
      64,
      BigInt(
        `0x${createHash('sha256')
          .update(`smart-school:provision:${schoolId}`)
          .digest('hex')
          .slice(0, 16)}`,
      ),
    ).toString();
    const client = new Client({ connectionString: platformUrl });
    await client.connect();
    let acquired = false;
    try {
      await client.query('SELECT pg_advisory_lock($1::bigint)', [lockKey]);
      acquired = true;
      return await operation();
    } finally {
      try {
        if (acquired)
          await client.query('SELECT pg_advisory_unlock($1::bigint)', [
            lockKey,
          ]);
      } finally {
        await client.end();
      }
    }
  }

  private async loadOrCreateDatabase(school: ProvisioningSchool) {
    const pendingReference = `${school.databaseSecretRef}:pending`;
    try {
      const pendingCredentials = await this.secrets.get(pendingReference);
      await this.applyDatabaseCredentials(school, pendingCredentials);
      await this.secrets.put(school.databaseSecretRef, pendingCredentials);
      await this.secrets.delete(pendingReference);
      return pendingCredentials;
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !('code' in error) ||
        error.code !== 'NOT_FOUND'
      )
        throw error;
    }

    try {
      return await this.secrets.get(school.databaseSecretRef);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !('code' in error) ||
        error.code !== 'NOT_FOUND'
      )
        throw error;
    }

    const credentials = this.createDatabaseCredentials(school);
    // Persist a recoverable intent before changing a PostgreSQL password. If either
    // subsequent write has an ambiguous outcome, a retry can safely replay this value.
    await this.secrets.put(pendingReference, credentials);
    await this.applyDatabaseCredentials(school, credentials);
    await this.secrets.put(school.databaseSecretRef, credentials);
    await this.secrets.delete(pendingReference);
    return credentials;
  }

  private createDatabaseCredentials(school: ProvisioningSchool) {
    const adminUrl = process.env.PLATFORM_DB_ADMIN_URL;
    if (!adminUrl) throw new Error('PLATFORM_DB_ADMIN_URL is required.');

    const roleName = `ss_app_${school.id.replaceAll('-', '').slice(0, 24)}`;
    const password = randomBytes(36).toString('base64url');
    const connection = new URL(adminUrl);
    connection.username = roleName;
    connection.password = password;
    connection.pathname = `/${school.databaseName}`;
    connection.search = '';
    return {
      connectionString: connection.toString(),
      databaseName: school.databaseName,
      username: roleName,
      password,
    };
  }

  private async applyDatabaseCredentials(
    school: ProvisioningSchool,
    credentials: { username: string; password: string; databaseName: string },
  ): Promise<void> {
    const adminUrl = process.env.PLATFORM_DB_ADMIN_URL;
    if (!adminUrl) throw new Error('PLATFORM_DB_ADMIN_URL is required.');
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    try {
      const role = await admin.query(
        'SELECT 1 FROM pg_roles WHERE rolname = $1',
        [credentials.username],
      );
      if (role.rowCount) {
        await admin.query(
          `ALTER ROLE ${this.quoteIdentifier(credentials.username)} LOGIN PASSWORD ${this.quoteLiteral(credentials.password)}`,
        );
      } else {
        await admin.query(
          `CREATE ROLE ${this.quoteIdentifier(credentials.username)} LOGIN PASSWORD ${this.quoteLiteral(credentials.password)}`,
        );
      }

      const database = await admin.query(
        'SELECT 1 FROM pg_database WHERE datname = $1',
        [school.databaseName],
      );
      if (!database.rowCount) {
        await admin.query(
          `CREATE DATABASE ${this.quoteIdentifier(school.databaseName)} OWNER ${this.quoteIdentifier(credentials.username)}`,
        );
      } else {
        await admin.query(
          `ALTER DATABASE ${this.quoteIdentifier(school.databaseName)} OWNER TO ${this.quoteIdentifier(credentials.username)}`,
        );
      }
    } finally {
      await admin.end();
    }
  }

  private async deploySchoolSchema(connectionString: string): Promise<void> {
    const root = resolve(process.cwd(), '../..');
    const prismaCli = resolve(root, 'node_modules/prisma/build/index.js');
    await new Promise<void>((resolvePromise, reject) => {
      let diagnostic = '';
      const child = spawn(
        process.execPath,
        [prismaCli, 'migrate', 'deploy', '--config', 'prisma.school.config.ts'],
        {
          cwd: root,
          env: { ...process.env, SCHOOL_DATABASE_URL: connectionString },
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        },
      );
      const collectDiagnostic = (chunk: Buffer) => {
        diagnostic = `${diagnostic}${chunk.toString('utf8')}`.slice(-4_000);
      };
      child.stdout?.on('data', collectDiagnostic);
      child.stderr?.on('data', collectDiagnostic);
      child.once('error', reject);
      child.once('close', (code) => {
        if (code === 0) resolvePromise();
        else {
          const ansiEscape = new RegExp(
            String.fromCharCode(27) + '\\[[0-?]*[ -/]*[@-~]',
            'g',
          );
          const detail = diagnostic
            .replace(ansiEscape, '')
            .replace(
              /postgres(?:ql)?:\/\/[^\s/@]+:[^\s/@]+@/gi,
              'postgresql://[redacted]@',
            )
            .replace(/password\s*[=:]\s*[^,\s]+/gi, 'password=[redacted]')
            .replace(/[\r\n\t]+/g, ' ')
            .trim()
            .slice(-2_000);
          reject(
            new Error(
              `School migration exited with code ${String(code)}.${detail ? ` ${detail}` : ''}`,
            ),
          );
        }
      });
    });
  }

  private async writeInitialMetadata(
    schoolId: string,
    jobId: string,
    connectionString: string,
  ): Promise<void> {
    const school = new SchoolPrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
    try {
      await school.$connect();
      await school.schoolDatabaseMetadata.upsert({
        where: { schoolId },
        create: { schoolId, provisioningJobId: jobId, schemaVersion: '1.0.0' },
        update: { provisioningJobId: jobId, schemaVersion: '1.0.0' },
      });
    } finally {
      await school.$disconnect();
    }
  }

  private quoteIdentifier(value: string): string {
    return `"${value.replaceAll('"', '""')}"`;
  }

  private quoteLiteral(value: string): string {
    return `'${value.replaceAll("'", "''")}'`;
  }
}
