import { afterEach, describe, expect, it, vi } from 'vitest';
import { DatabaseProvisionerService } from './database-provisioner.service.js';

const advisoryLocks = vi.hoisted(() => ({
  tails: new Map<string, Promise<void>>(),
}));

vi.mock('pg', () => ({
  Client: class {
    private releaseLock?: () => void;

    async connect() {}

    async query(query: string, values: string[]) {
      if (query.includes('pg_advisory_lock')) {
        const key = values[0];
        const previous = advisoryLocks.tails.get(key) ?? Promise.resolve();
        let release!: () => void;
        const current = new Promise<void>((resolve) => {
          release = resolve;
        });
        advisoryLocks.tails.set(key, current);
        await previous;
        this.releaseLock = release;
      } else if (query.includes('pg_advisory_unlock')) {
        this.releaseLock?.();
      }
      return { rows: [] };
    }

    async end() {}
  },
}));

const school = {
  id: '4aa6e310-4f6f-4fd5-8911-b96e0983bc6d',
  databaseName: 'ss_4aa6e3104f6f4fd58911b96e0983bc6d',
  databaseSecretRef: 'school-db-secret',
};

function notFound() {
  return Object.assign(new Error('missing'), { code: 'NOT_FOUND' });
}

function serviceWith(secretStore: object, applyDatabaseCredentials = vi.fn()) {
  const service = Object.create(
    DatabaseProvisionerService.prototype,
  ) as DatabaseProvisionerService;
  Object.defineProperty(service, 'secrets', {
    value: secretStore,
    configurable: true,
  });
  Object.defineProperty(service, 'applyDatabaseCredentials', {
    value: applyDatabaseCredentials,
    configurable: true,
  });
  return { service, applyDatabaseCredentials };
}

describe('DatabaseProvisionerService secret persistence', () => {
  const previousAdminUrl = process.env.PLATFORM_DB_ADMIN_URL;
  const previousPlatformUrl = process.env.PLATFORM_DATABASE_URL;

  afterEach(() => {
    if (previousAdminUrl === undefined)
      delete process.env.PLATFORM_DB_ADMIN_URL;
    else process.env.PLATFORM_DB_ADMIN_URL = previousAdminUrl;
    if (previousPlatformUrl === undefined)
      delete process.env.PLATFORM_DATABASE_URL;
    else process.env.PLATFORM_DATABASE_URL = previousPlatformUrl;
    vi.restoreAllMocks();
  });

  it('reuses stable credentials without changing the database role', async () => {
    const credentials = {
      connectionString: 'postgresql://school:old@localhost:5432/school',
      databaseName: school.databaseName,
      username: 'ss_app_school',
      password: 'old',
    };
    const get = vi
      .fn()
      .mockRejectedValueOnce(notFound())
      .mockResolvedValueOnce(credentials);
    const put = vi.fn();
    const remove = vi.fn();
    const { service, applyDatabaseCredentials } = serviceWith({
      get,
      put,
      delete: remove,
    });

    await expect(
      (service as any).loadOrCreateDatabase(school),
    ).resolves.toEqual(credentials);

    expect(applyDatabaseCredentials).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });

  it('stores pending credentials before changing PostgreSQL and promotes them afterward', async () => {
    process.env.PLATFORM_DB_ADMIN_URL =
      'postgresql://admin:secret@localhost:5432/postgres';
    const events: string[] = [];
    const get = vi.fn().mockRejectedValue(notFound());
    const put = vi.fn(async (reference: string) => {
      events.push(`put:${reference}`);
    });
    const remove = vi.fn(async (reference: string) => {
      events.push(`delete:${reference}`);
    });
    const applyDatabaseCredentials = vi.fn(async () => {
      events.push('apply-database');
    });
    const { service } = serviceWith(
      { get, put, delete: remove },
      applyDatabaseCredentials,
    );

    const credentials = await (service as any).loadOrCreateDatabase(school);

    expect(credentials.username).toBe(
      `ss_app_${school.id.replaceAll('-', '').slice(0, 24)}`,
    );
    expect(events).toEqual([
      `put:${school.databaseSecretRef}:pending`,
      'apply-database',
      `put:${school.databaseSecretRef}`,
      `delete:${school.databaseSecretRef}:pending`,
    ]);
  });

  it('replays a pending change and promotes it before cleanup on retry', async () => {
    const credentials = {
      connectionString: 'postgresql://school:pending@localhost:5432/school',
      databaseName: school.databaseName,
      username: 'ss_app_school',
      password: 'pending',
    };
    const events: string[] = [];
    const get = vi.fn().mockResolvedValue(credentials);
    const put = vi.fn(async (reference: string) => {
      events.push(`put:${reference}`);
    });
    const remove = vi.fn(async (reference: string) => {
      events.push(`delete:${reference}`);
    });
    const applyDatabaseCredentials = vi.fn(async () => {
      events.push('apply-database');
    });
    const { service } = serviceWith(
      { get, put, delete: remove },
      applyDatabaseCredentials,
    );

    await expect(
      (service as any).loadOrCreateDatabase(school),
    ).resolves.toEqual(credentials);

    expect(get).toHaveBeenCalledTimes(1);
    expect(events).toEqual([
      'apply-database',
      `put:${school.databaseSecretRef}`,
      `delete:${school.databaseSecretRef}:pending`,
    ]);
  });

  it('does not change PostgreSQL when pending persistence fails', async () => {
    process.env.PLATFORM_DB_ADMIN_URL =
      'postgresql://admin:secret@localhost:5432/postgres';
    const get = vi.fn().mockRejectedValue(notFound());
    const put = vi.fn().mockRejectedValue(new Error('store unavailable'));
    const { service, applyDatabaseCredentials } = serviceWith({
      get,
      put,
      delete: vi.fn(),
    });

    await expect((service as any).loadOrCreateDatabase(school)).rejects.toThrow(
      'store unavailable',
    );

    expect(applyDatabaseCredentials).not.toHaveBeenCalled();
  });

  it('serializes concurrent provisioning work for the same school across workers', async () => {
    process.env.PLATFORM_DATABASE_URL =
      'postgresql://platform:secret@localhost:5432/platform';
    const { service } = serviceWith({});
    let active = 0;
    let peakActive = 0;
    const operation = async () => {
      active += 1;
      peakActive = Math.max(peakActive, active);
      await new Promise((resolve) => setTimeout(resolve, 15));
      active -= 1;
    };

    await Promise.all([
      (service as any).withSchoolLock(school.id, operation),
      (service as any).withSchoolLock(school.id, operation),
    ]);

    expect(peakActive).toBe(1);
  });
});
