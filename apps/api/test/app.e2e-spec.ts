import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('Public API and website transition (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/health/live (GET)', () => {
    return request(app.getHttpServer())
      .get('/health/live')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('removes assignment routes and protects the content editor', async () => {
    const api = request(app.getHttpServer());
    await api.get('/platform/website/templates').expect(404);
    await api.put('/platform/website/00000000-0000-4000-8000-000000000000').expect(404);
    await api.get('/school/website').expect(401);
  });

  afterEach(async () => {
    await app.close();
  });
});
