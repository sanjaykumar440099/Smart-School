import { describe, expect, it, vi } from 'vitest';
import * as argon2 from 'argon2';
import { validateSync } from 'class-validator';
import { SchoolLoginDto } from './dto/login.dto.js';
import { AuthService } from './auth.service.js';

describe('teacher first login', () => {
  it.each([7, 8, 128, 129])('validates a new password of length %i', (length) => {
    const login = Object.assign(new SchoolLoginDto(), {
      email: 'teacher@example.org', password: 'temporary-test-password', newPassword: 'a'.repeat(length),
    });
    const invalid = validateSync(login).some(error => error.property === 'newPassword');
    expect(invalid).toBe(length < 8 || length > 128);
  });

  it('withholds tokens, rejects reuse, then consumes the temporary password once', async () => {
    const password = 'temporary-test-password';
    const newPassword = 'personal-test-password';
    const user = { id: 'teacher', isActive: true, mustChangePassword: true, passwordHash: await argon2.hash(password) };
    const create = vi.fn();
    const updateMany = vi.fn(({ data }) => {
      Object.assign(user, data);
      return { count: 1 };
    });
    const db = {
      platformUser: { findUnique: () => user, updateMany, update: vi.fn() },
      schoolDomain: { findFirst: () => ({ schoolId: 'school' }) },
      schoolMembership: { findFirst: () => ({ role: { code: 'TEACHER' } }) },
      refreshToken: { create, updateMany: vi.fn() },
      platformAuditLog: { create: vi.fn() },
      $transaction: (arg: unknown) => typeof arg === 'function' ? arg(db) : arg,
    };
    const service = new AuthService(db as never, { signAsync: async () => 'jwt' } as never, { getOrThrow: () => 'secret' } as never);
    const login = (current: string, next?: string) => service.schoolLogin({
      email: 'teacher@example.org', password: current, newPassword: next,
    }, 'school.example.org', { requestId: 'test' });
    await expect(login(password)).rejects.toMatchObject({ response: { code: 'PASSWORD_CHANGE_REQUIRED' } });
    await expect(login(password, password)).rejects.toMatchObject({ response: { code: 'PASSWORD_REUSED' } });
    expect(create).not.toHaveBeenCalled();
    await expect(login(password, newPassword)).resolves.toMatchObject({ accessToken: 'jwt' });
    expect(user.mustChangePassword).toBe(false);
    await expect(login(password)).rejects.toMatchObject({ response: { code: 'INVALID_CREDENTIALS' } });
    await expect(login(newPassword)).resolves.toMatchObject({ accessToken: 'jwt' });
  });
});
