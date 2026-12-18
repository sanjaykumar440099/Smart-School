import { PrismaClient as SchoolPrismaClient } from '@smart-school/database-clients/school';
import { LocalEncryptedSecretStore } from '@smart-school/secret-store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantDatabaseClientManager } from './tenant-database-client-manager.service.js';

describe('TenantDatabaseClientManager', () => {
  const previousEnvironment = new Map<string, string | undefined>();
  const activeClients = new Set<SchoolPrismaClient>();
  let peakConnections = 0;
  let manager: TenantDatabaseClientManager;
  let connectSpy: ReturnType<typeof vi.spyOn>;
  let disconnectSpy: ReturnType<typeof vi.spyOn>;
  let secretSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    for (const [name, value] of Object.entries({
      NODE_ENV: 'test',
      DATABASE_SECRET_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
      TENANT_DB_CLIENT_LIMIT: '2',
    })) {
      previousEnvironment.set(name, process.env[name]);
      process.env[name] = value;
    }
    activeClients.clear();
    peakConnections = 0;
    connectSpy = vi.spyOn(SchoolPrismaClient.prototype, '$connect').mockImplementation(async function (this: SchoolPrismaClient) {
      await new Promise((resolve) => setTimeout(resolve, 2));
      activeClients.add(this);
      peakConnections = Math.max(peakConnections, activeClients.size);
    });
    disconnectSpy = vi.spyOn(SchoolPrismaClient.prototype, '$disconnect').mockImplementation(async function (this: SchoolPrismaClient) {
      activeClients.delete(this);
    });
    secretSpy = vi.spyOn(LocalEncryptedSecretStore.prototype, 'get').mockResolvedValue({databaseName:'school',username:'school',password:'secret', connectionString: 'postgresql://school:secret@localhost:5432/school' });
    const platform = {
      school: {
        findFirst: vi.fn(async ({ where }: { where: { id: string } }) => ({ databaseSecretRef: `local-secret://school/${where.id}` })),
      },
    };
    manager = new TenantDatabaseClientManager(platform as never);
  });

  afterEach(async () => {
    await manager.onModuleDestroy();
    vi.restoreAllMocks();
    for (const [name, previous] of previousEnvironment) {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    }
    previousEnvironment.clear();
  });

  it('allows connections up to the configured bound during concurrent tenant opens', async () => {
    let releaseOperations!: () => void;
    const holdOperations = new Promise<void>((resolve) => { releaseOperations = resolve; });
    const outcomesPromise = Promise.allSettled(['school-a', 'school-b', 'school-c'].map((schoolId) =>
      manager.withSchoolClient(schoolId, async () => {
        await holdOperations;
        return schoolId;
      }),
    ));
    expect((manager as unknown as { maximumClients: number }).maximumClients).toBe(2);
    const pending = (manager as unknown as { pending: Map<string, unknown> }).pending;
    const clients = (manager as unknown as { clients: Map<string, unknown> }).clients;
    try {
      for (let attempt = 0; attempt < 50 && (pending.has('school-c') || clients.size < 2); attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      expect(pending.has('school-c')).toBe(false);
      expect(connectSpy).toHaveBeenCalledTimes(2);
      expect([...clients.keys()].sort()).toEqual(['school-a', 'school-b']);
    } finally {
      releaseOperations();
    }
    const outcomes = await outcomesPromise;

    expect(outcomes.filter(({ status }) => status === 'fulfilled')).toHaveLength(2);
    const rejected = outcomes.filter((outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.reason).toMatchObject({ response: { code: 'TENANT_CONNECTION_LIMIT' } });
    expect(peakConnections).toBe(2);
    expect(connectSpy).toHaveBeenCalledTimes(2);
    expect(secretSpy).toHaveBeenCalledTimes(2);
    await manager.onModuleDestroy();
    expect(disconnectSpy).toHaveBeenCalledTimes(2);
  });

  it('shares one opening tenant client among concurrent requests for that school', async () => {
    const outcomes = await Promise.all(['school-a', 'school-a'].map(() =>
      manager.withSchoolClient('school-a', async (client) => {
        await new Promise((resolve) => setTimeout(resolve, 4));
        return client;
      }),
    ));

    expect(outcomes[0]).toBe(outcomes[1]);
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(peakConnections).toBe(1);
  });
});
