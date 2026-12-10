import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { describe, expect, it } from 'vitest';
import { CreateSchoolMemberDto } from './create-school-member.dto.js';

describe('CreateSchoolMemberDto', () => {
  it('requires a first name before the account creation service trims it', async () => {
    const input = Object.assign(new CreateSchoolMemberDto(), {
      email: 'teacher@example.test',
      lastName: 'Sharma',
      initialPassword: 'Correct-Horse-Battery-1!',
      roleCode: 'TEACHER',
    });

    const errors = await validate(input);
    expect(errors.map(({ property }) => property)).toContain('firstName');
  });

  it('rejects a name that becomes blank after trimming', async () => {
    const input = plainToInstance(CreateSchoolMemberDto, {
      email: 'teacher@example.test',
      firstName: '   ',
      lastName: 'Sharma',
      initialPassword: 'Correct-Horse-Battery-1!',
      roleCode: 'TEACHER',
    });

    const errors = await validate(input);
    expect(errors.map(({ property }) => property)).toContain('firstName');
  });

  it('requires a 16-character initial password', async () => {
    const input = Object.assign(new CreateSchoolMemberDto(), {
      email: 'teacher@example.test',
      firstName: 'Asha',
      lastName: 'Sharma',
      initialPassword: 'TooShort-123',
      roleCode: 'TEACHER',
    });

    const errors = await validate(input);
    expect(errors.map(({ property }) => property)).toContain('initialPassword');
  });

  it('allows an empty password so an existing account can be added without resetting credentials', async () => {
    const input = plainToInstance(CreateSchoolMemberDto, {
      email: 'teacher@example.test',
      firstName: 'Asha',
      lastName: 'Sharma',
      initialPassword: '',
      roleCode: 'TEACHER',
    });

    const errors = await validate(input);
    expect(errors.map(({ property }) => property)).not.toContain('initialPassword');
    expect(input.initialPassword).toBeUndefined();
  });
});
