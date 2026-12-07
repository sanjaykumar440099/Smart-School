import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@smart-school/database-clients/platform';

const scriptDirectory = fileURLToPath(new URL('.', import.meta.url));
config({ path: resolve(scriptDirectory, '../../../.env') });

const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SUPER_ADMIN_PASSWORD;
const connectionString = process.env.PLATFORM_DATABASE_URL;

if (!email || !password || !connectionString) {
  throw new Error('Set SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, and PLATFORM_DATABASE_URL in the root .env file.');
}
if (password.length < 16 || password.length > 256) {
  throw new Error('SUPER_ADMIN_PASSWORD must contain between 16 and 256 characters.');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

try {
  const existing = await prisma.platformUser.findUnique({ where: { email } });
  if (existing) {
    if (existing.platformRole !== 'SUPER_ADMIN') {
      throw new Error('That email is already used by an account without the Super Admin role.');
    }
    console.log('A Super Admin account already exists for this email; no changes made.');
  } else {
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
      salt: randomBytes(16),
    });
    await prisma.platformUser.create({
      data: {
        email,
        passwordHash,
        firstName: 'Platform',
        lastName: 'Administrator',
        platformRole: 'SUPER_ADMIN',
      },
    });
    console.log(`Created the initial Super Admin account for ${email}.`);
  }
} finally {
  await prisma.$disconnect();
}
