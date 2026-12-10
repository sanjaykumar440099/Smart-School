import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as SchoolPrismaClient } from '@smart-school/database-clients/school';
import { LocalEncryptedSecretStore } from '@smart-school/secret-store';
import { Client } from 'pg';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';

interface ProvisioningSchool {
  id: string;
  databaseName: string;
  databaseSecretRef: string;
}

@Injectable()
export class DatabaseProvisionerService {
  private readonly secrets = new LocalEncryptedSecretStore();

  constructor(private readonly platformPrisma: PlatformPrismaService) {}

  async provision(school: ProvisioningSchool, jobId: string): Promise<void> {
    const credentials = await this.createDatabase(school);
    await this.secrets.put(school.databaseSecretRef, credentials);
    await this.deploySchoolSchema(credentials.connectionString);
    await this.writeInitialMetadata(school.id, jobId, credentials.connectionString);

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
        data: { status: 'SUCCEEDED', heartbeatAt: null, finishedAt: new Date(), errorCode: null, errorMessage: null },
      }),
    ]);
  }

  private async createDatabase(school: ProvisioningSchool) {
    const adminUrl = process.env.PLATFORM_DB_ADMIN_URL;
    if (!adminUrl) throw new Error('PLATFORM_DB_ADMIN_URL is required.');

    const roleName = `ss_app_${school.id.replaceAll('-', '').slice(0, 24)}`;
    const password = randomBytes(36).toString('base64url');
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    try {
      const role = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [roleName]);
      if (role.rowCount) {
        await admin.query(`ALTER ROLE ${this.quoteIdentifier(roleName)} LOGIN PASSWORD ${this.quoteLiteral(password)}`);
      } else {
        await admin.query(`CREATE ROLE ${this.quoteIdentifier(roleName)} LOGIN PASSWORD ${this.quoteLiteral(password)}`);
      }

      const database = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [school.databaseName]);
      if (!database.rowCount) {
        await admin.query(
          `CREATE DATABASE ${this.quoteIdentifier(school.databaseName)} OWNER ${this.quoteIdentifier(roleName)}`,
        );
      } else {
        await admin.query(
          `ALTER DATABASE ${this.quoteIdentifier(school.databaseName)} OWNER TO ${this.quoteIdentifier(roleName)}`,
        );
      }
    } finally {
      await admin.end();
    }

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

  private async deploySchoolSchema(connectionString: string): Promise<void> {
    const root = resolve(process.cwd(), '../..');
    const prismaCli = resolve(root, 'node_modules/prisma/build/index.js');
    await new Promise<void>((resolvePromise, reject) => {
      let diagnostic = '';
      const child = spawn(process.execPath, [prismaCli, 'migrate', 'deploy', '--config', 'prisma.school.config.ts'], {
          cwd: root,
          env: { ...process.env, SCHOOL_DATABASE_URL: connectionString },
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        });
      const collectDiagnostic = (chunk: Buffer) => {
        diagnostic = `${diagnostic}${chunk.toString('utf8')}`.slice(-4_000);
      };
      child.stdout?.on('data', collectDiagnostic);
      child.stderr?.on('data', collectDiagnostic);
      child.once('error', reject);
      child.once('close', (code) => {
        if (code === 0) resolvePromise();
        else {
          const ansiEscape = new RegExp(String.fromCharCode(27) + '\\[[0-?]*[ -/]*[@-~]', 'g');
          const detail = diagnostic
            .replace(ansiEscape, '')
            .replace(/postgres(?:ql)?:\/\/[^\s/@]+:[^\s/@]+@/gi, 'postgresql://[redacted]@')
            .replace(/password\s*[=:]\s*[^,\s]+/gi, 'password=[redacted]')
            .replace(/[\r\n\t]+/g, ' ')
            .trim()
            .slice(-2_000);
          reject(new Error(`School migration exited with code ${String(code)}.${detail ? ` ${detail}` : ''}`));
        }
      });
    });
  }

  private async writeInitialMetadata(schoolId: string, jobId: string, connectionString: string): Promise<void> {
    const school = new SchoolPrismaClient({ adapter: new PrismaPg({ connectionString }) });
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
