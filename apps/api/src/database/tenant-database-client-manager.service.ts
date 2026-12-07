import { Injectable, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as SchoolPrismaClient } from '@smart-school/database-clients/school';
import { LocalEncryptedSecretStore } from '@smart-school/secret-store';
import { PlatformPrismaService } from './platform-prisma.service.js';

interface CachedClient {
  client: SchoolPrismaClient;
  lastUsedAt: number;
  activeUses: number;
}

@Injectable()
export class TenantDatabaseClientManager implements OnModuleInit, OnModuleDestroy {
  private readonly secrets = new LocalEncryptedSecretStore();
  private readonly clients = new Map<string, CachedClient>();
  private readonly pending = new Map<string, Promise<CachedClient>>();
  private readonly maximumClients = this.readPositiveInteger('TENANT_DB_CLIENT_LIMIT', 10);
  private readonly idleTimeoutMilliseconds = this.readPositiveInteger('TENANT_DB_IDLE_TIMEOUT_MS', 600_000);
  private cleanupTimer?: NodeJS.Timeout;

  constructor(private readonly platformPrisma: PlatformPrismaService) {}

  onModuleInit(): void {
    this.cleanupTimer = setInterval(() => void this.cleanupIdleClients(), 60_000);
    this.cleanupTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    await Promise.all([...this.clients.values()].map(({ client }) => client.$disconnect()));
    this.clients.clear();
  }

  async withSchoolClient<T>(schoolId: string, operation: (client: SchoolPrismaClient) => Promise<T>): Promise<T> {
    const entry = await this.acquire(schoolId);
    try {
      return await operation(entry.client);
    } finally {
      entry.activeUses -= 1;
      entry.lastUsedAt = Date.now();
    }
  }

  private async acquire(schoolId: string): Promise<CachedClient> {
    const cached = this.clients.get(schoolId);
    if (cached) {
      cached.activeUses += 1;
      cached.lastUsedAt = Date.now();
      return cached;
    }

    let opening = this.pending.get(schoolId);
    if (!opening) {
      opening = Promise.resolve().then(() => this.openWithCapacity(schoolId));
      this.pending.set(schoolId, opening);
    }

    try {
      const entry = await opening;
      entry.activeUses += 1;
      entry.lastUsedAt = Date.now();
      return entry;
    } finally {
      if (this.pending.get(schoolId) === opening) this.pending.delete(schoolId);
    }
  }

  private async openWithCapacity(schoolId: string): Promise<CachedClient> {
    try {
      await this.makeCapacity();
      return await this.openSchoolClient(schoolId);
    } finally {
      this.pending.delete(schoolId);
    }
  }

  private async openSchoolClient(schoolId: string): Promise<CachedClient> {
    const school = await this.platformPrisma.school.findFirst({
      where: { id: schoolId, status: 'ACTIVE' },
      select: { databaseSecretRef: true },
    });
    if (!school) throw new ServiceUnavailableException({ code: 'SCHOOL_DATABASE_UNAVAILABLE', message: 'The school database is unavailable.' });

    const credentials = await this.secrets.get(school.databaseSecretRef);
    const client = new SchoolPrismaClient({
      adapter: new PrismaPg({
        connectionString: credentials.connectionString,
        max: 5,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      }),
    });
    try {
      await client.$connect();
    } catch {
      await client.$disconnect().catch(() => undefined);
      throw new ServiceUnavailableException({ code: 'SCHOOL_DATABASE_UNAVAILABLE', message: 'The school database is unavailable.' });
    }

    const entry: CachedClient = { client, lastUsedAt: Date.now(), activeUses: 0 };
    this.clients.set(schoolId, entry);
    return entry;
  }

  private async makeCapacity(): Promise<void> {
    while (this.clients.size + this.pending.size > this.maximumClients) {
      const idle = [...this.clients.entries()]
        .filter(([, entry]) => entry.activeUses === 0)
        .sort((left, right) => left[1].lastUsedAt - right[1].lastUsedAt)[0];
      if (!idle) {
        throw new ServiceUnavailableException({ code: 'TENANT_CONNECTION_LIMIT', message: 'The tenant database connection limit has been reached.' });
      }
      const [schoolId, entry] = idle;
      this.clients.delete(schoolId);
      await entry.client.$disconnect();
    }
  }

  private async cleanupIdleClients(): Promise<void> {
    const idleBefore = Date.now() - this.idleTimeoutMilliseconds;
    const expired = [...this.clients.entries()].filter(([, entry]) => entry.activeUses === 0 && entry.lastUsedAt < idleBefore);
    for (const [schoolId, entry] of expired) {
      if (this.clients.get(schoolId) !== entry) continue;
      this.clients.delete(schoolId);
      await entry.client.$disconnect().catch(() => undefined);
    }
  }

  private readPositiveInteger(name: string, fallback: number): number {
    const value = Number(process.env[name]);
    return Number.isInteger(value) && value > 0 ? value : fallback;
  }
}
