import { describe, expect, it } from 'vitest';
import { SchoolTextPipe } from './school-text.pipe';

describe('School-authored content', () => {
  const pipe = new SchoolTextPipe();
  const translations = [{ language: 'hi', title: 'अवकाश', body: null }];

  it('switches between the original and the saved Hindi text', () => {
    expect(pipe.transform('Holiday', translations, 'hi', 'title')).toBe('अवकाश');
    expect(pipe.transform('Holiday', translations, 'en', 'title')).toBe('Holiday');
  });

  it('falls back per field and supports records created before localization', () => {
    expect(pipe.transform('School closed', translations, 'hi', 'body')).toBe('School closed');
    expect(pipe.transform('Homework', undefined, 'hi', 'title')).toBe('Homework');
  });
});
