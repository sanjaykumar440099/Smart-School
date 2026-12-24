import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { domainToASCII } from 'node:url';
import { AppModule } from './app.module.js';
import { PlatformPrismaService } from './database/platform-prisma.service.js';
import { parseTrustProxy } from './security/trust-proxy.js';

type CorsOriginCallback = (error: Error | null, allowOrigin?: boolean | string) => void;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true,rawBody:true });
  app.use(helmet());
  app.useBodyParser('json', { limit: '2mb', type: (req) =>
    ['/api/v1/school/website/draft','/api/v1/school/transport/buses','/api/v1/school/transport/driver-profile'].includes(req.url?.split('?')[0]??'') && !!req.headers['content-type']?.startsWith('application/json') });
  app.useBodyParser('json', { limit: '100kb' });
  app.getHttpAdapter().getInstance().set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY, process.env.NODE_ENV));
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    }),
  );
  const configuredCorsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:4200,http://localhost:4300')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const explicitCorsOrigins = new Set([...configuredCorsOrigins,'capacitor://localhost','https://localhost']);
  const platformPrisma = app.get(PlatformPrismaService);
  const tenantOriginCache = new Map<string, { allowed: boolean; expiresAt: number }>();
  const isTenantOrigin = async (origin: string): Promise<boolean> => {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const hostname = domainToASCII(parsed.hostname.trim().replace(/\.$/, '').toLowerCase());
    if (!hostname) return false;
    const cached = tenantOriginCache.get(hostname);
    if (cached && cached.expiresAt > Date.now()) return cached.allowed;

    const domain = await platformPrisma.schoolDomain.findFirst({
      where: { hostname, verifiedAt: { not: null }, school: { status: 'ACTIVE' } },
      select: { id: true },
    });
    const allowed = Boolean(domain);
    tenantOriginCache.set(hostname, { allowed, expiresAt: Date.now() + 60_000 });
    return allowed;
  };
  app.enableCors({
    origin: (origin: string | undefined, callback: CorsOriginCallback) => {
      if (!origin || explicitCorsOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      void isTenantOrigin(origin)
        .then((allowed) => callback(null, allowed))
        .catch(() => callback(null, false));
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Host'],
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Smart School API')
    .setDescription('Smart School platform and school APIs. To test Super Admin routes, sign in using POST /api/v1/auth/platform/login, then paste the returned accessToken into Authorize.')
    .setVersion('1.0')
    .addBearerAuth()
    .addBearerAuth({ type: 'http', scheme: 'bearer', description: 'Token issued when pairing a bus GPS device' }, 'device')
    .build();
  if ( process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      jsonDocumentUrl: 'api/docs/openapi.json',
      customSiteTitle: 'Smart School API Explorer',
      swaggerOptions: { filter: true, docExpansion: 'none', persistAuthorization: false },
    });
  }

  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

await bootstrap();
