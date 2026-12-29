import { describe, it, expect } from 'vitest';
import { menuPermissions } from './module-menu-access.js';

describe('school module menu grants', () => {
  it('uses registered route permissions rather than the module name', () => {
    expect(menuPermissions('examinations')).toEqual(['school:exams:read']);
    expect(menuPermissions('admissions').sort()).toEqual(['school:students:manage', 'school:students:read']);
  });

  it('does not grant unrelated or platform-wide permissions', () => {
    for (const code of ['', 'portal', 'website', 'unknown']) expect(menuPermissions(code)).toEqual([]);
    expect(menuPermissions('fees')).not.toContain('school:fees:refund:approve');
  });
});
