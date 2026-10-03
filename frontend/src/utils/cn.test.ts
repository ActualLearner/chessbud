import { describe, it, expect } from 'vitest';
import { clsx, cn } from './cn';

describe('cn & clsx utilities', () => {
  it('joins nested conditionals and arrays cleanly', () => {
    expect(
      clsx('px-2', ['py-1', { 'bg-amber-500': true, hidden: false }], null, undefined)
    ).toBe('px-2 py-1 bg-amber-500');
  });

  it('resolves conflicting Tailwind utilities keeping the later override', () => {
    expect(cn('px-2 py-1 text-xs bg-slate-800', 'px-4 bg-amber-500 text-sm')).toBe(
      'py-1 px-4 bg-amber-500 text-sm'
    );
  });

  it('preserves distinct responsive/hover variant prefixes separately', () => {
    expect(cn('bg-slate-900 hover:bg-slate-800', 'bg-amber-500')).toBe(
      'hover:bg-slate-800 bg-amber-500'
    );
  });
});
