import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { available, settings, localName, SearchResult } from './settings.js';

describe('Online results', () => {
  it('keeps new schools private and settings independent', () => {
    const config = settings(null);
    expect(available(config)).toBe(false);
    config.exams.push('other');
    expect(settings(null).exams).toEqual([]);
  });
  it('uses an inclusive start and exclusive expiry', () => {
    const config = settings({
      enabled: true,
      from: '2026-12-01T00:00:00Z',
      until: '2026-12-03T00:00:00Z',
    });
    expect(available(config, Date.parse(config.from) - 1)).toBe(false);
    expect(available(config, Date.parse(config.from))).toBe(true);
    expect(available(config, Date.parse(config.until!))).toBe(false);
  });
  it('rejects unverified login modes and external signature URLs', async () => {
    const errors = await validate(
      settings({ verification: 'roll', signature: 'https://example.test' }),
    );
    expect(errors.map((e) => e.property).sort()).toEqual([
      'signature',
      'verification',
    ]);
  });
  it('requires child identity and nonblank admission or roll number', async () => {
    const errors = await validate(
      Object.assign(new SearchResult(), { identifier: '   ' }),
    );
    expect(errors.map((e) => e.property)).toEqual(
      expect.arrayContaining([
        'studentId',
        'identifier',
        'sectionId',
        'examId',
        'classId',
        'yearId',
      ]),
    );
  });
  it('uses Hindi labels and preserves custom subject names', () => {
    expect(localName('Mathematics', true)).toBe('गणित');
    expect(localName('Music', true)).toBe('Music');
  });
});
