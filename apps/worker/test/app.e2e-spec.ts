import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { PlatformPrismaService } from '../src/database/platform-prisma.service.js';
import { AppModule } from './../src/app.module.js';

describe('Worker application (e2e)', () => {
  const recover = vi.fn(async () => ({ count: 0 }));
  const nextJob = vi.fn(async () => null);
  const activeSchools = vi.fn(async () => []);
  let app: INestApplication<App>;

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PlatformPrismaService)
      .useValue({
        provisioningJob: { updateMany: recover, findFirst: nextJob },
        school: { findMany: activeSchools },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET) exposes no HTTP endpoint on the background worker', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(404)
      .expect({ message: 'Cannot GET /', error: 'Not Found', statusCode: 404 });
  });

  it('recovers stale jobs and starts both polling services on initialization', () => {
    expect(recover).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'RUNNING' }),
      data: expect.objectContaining({ status: 'QUEUED', errorCode: 'WORKER_RESTART_RECOVERY' }),
    }));
    expect(nextJob).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: 'QUEUED' }),
    }));
    expect(activeSchools).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'ACTIVE', modules: { some: { moduleCode: 'analytics', enabled: true } } },
    }));
    expect(recover).toHaveBeenCalledBefore(nextJob);
  });

  afterEach(async () => {
    await app.close();
  });
});
