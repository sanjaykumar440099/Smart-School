import 'reflect-metadata';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { AdmissionUpdateDto } from './dto/admission.dto.js';

describe('Admission validation', () => {
  it.each([true, false])('allows availability %s', async (value) => {
    const errors = await validate(Object.assign(new CreateStudentDto(), { aadhaarAvailable: value }));
    expect(errors.some((e) => e.property === 'aadhaarAvailable')).toBe(false);
  });
  it.each([undefined, null, 'true', 'false', 0, 1])('rejects non-boolean availability %s', async (value) => {
    const errors = await validate(Object.assign(new CreateStudentDto(), { aadhaarAvailable: value }));
    expect(errors.some((e) => e.property === 'aadhaarAvailable')).toBe(true);
  });
  it.each([
    [true, '234567890123', true],
    [true, undefined, false],
    [true, '23456789012', false],
    [true, '23456789012x', false],
    [true, '123456789012', false],
    [false, '234567890123', false],
    [false, undefined, true],
  ] as const)('checks number entry when available=%s, value=%s', async (aadhaarAvailable, aadhaarNumber, valid) => {
    const errors = await validate(Object.assign(new CreateStudentDto(), { aadhaarAvailable, aadhaarNumber }));
    expect(errors.some((e) => e.property === 'aadhaarNumber')).toBe(!valid);
  });
  it('rejects Aadhaar numbers without availability', async () => {
    const errors = await validate(Object.assign(new CreateStudentDto(), { aadhaarNumber: '123456789012' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.some((e) => e.property === 'aadhaarNumber')).toBe(true);
  });
  it('reserves admitted status for completed registration', async () => {
    const errors = await validate(
      Object.assign(new AdmissionUpdateDto(), {
        status: 'ADMITTED',
        remarks: '',
      }),
    );
    expect(errors.some((e) => e.property === 'status')).toBe(true);
  });
});
