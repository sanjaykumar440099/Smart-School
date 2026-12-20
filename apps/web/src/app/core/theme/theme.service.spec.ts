import { describe, expect, it } from 'vitest';
import { resolveTheme } from './theme.service';

describe('ERP appearance', () => {
  it('respects enforcement without erasing the preference', () => {
    const policy = {locked:true,mode:'DARK',preference:'LIGHT'} as const;
    expect(resolveTheme(policy,false)).toBe('dark');
    expect(resolveTheme({...policy,locked:false},true)).toBe('light');
  });
  it('tracks system changes only when the chosen mode is system', () => {
    const policy = {locked:false,mode:'LIGHT',preference:'SYSTEM'} as const;
    expect(resolveTheme(policy,false)).toBe('light');
    expect(resolveTheme(policy,true)).toBe('dark');
    expect(resolveTheme({...policy,preference:'DEFAULT'},true)).toBe('light');
  });
});
