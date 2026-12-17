import { describe, it, expect } from 'vitest';
import { MobileLoginPage } from './login.page';
describe('password validation', () => {
  it('requires 8 characters and matching confirmation', () => {
    const page: MobileLoginPage = Object.create(MobileLoginPage.prototype);
    page.password = 'temporary';
    page.newPassword = '1234567';
    expect(page.passwordIssue).toBe('length');
    page.newPassword = '12345678';
    page.confirm = '123456789';
    expect(page.passwordIssue).toBe('mismatch');
    page.confirm = page.newPassword;
    expect(page.passwordIssue).toBe('');
  });
});
