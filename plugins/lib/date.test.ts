import { describe, expect, it } from 'vitest';
import { formatPostDate } from './date.ts';

describe('formatPostDate', () => {
  it('formats an ISO date without depending on the host locale data', () => {
    expect(formatPostDate('2026-05-21')).toBe('21 May 2026');
    expect(formatPostDate('2024-01-02')).toBe('2 January 2024');
    expect(formatPostDate('2024-12-31')).toBe('31 December 2024');
  });

  it('passes anything it cannot parse straight through', () => {
    expect(formatPostDate('soon')).toBe('soon');
    expect(formatPostDate('2024-13-01')).toBe('2024-13-01');
  });
});
