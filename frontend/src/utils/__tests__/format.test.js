import { describe, it, expect } from 'vitest';
import { formatSubmittedAt } from '../format.js';

describe('formatSubmittedAt', () => {
  it('formats a valid UTC ISO string in Asia/Kolkata (IST)', () => {
    // 2026-11-24T12:16:28.636700Z == 24 Nov 2026, 5:46 PM IST (+05:30)
    const result = formatSubmittedAt('2026-11-24T12:16:28.636700Z');
    expect(result).toBe('24 Nov 2026, 5:46 PM IST');
  });

  it('treats naive SQLite timestamps without Z as UTC', () => {
    const result = formatSubmittedAt('2026-11-24 12:16:28');
    expect(result).toBe('24 Nov 2026, 5:46 PM IST');
  });

  it('returns "Time not recorded" for null, undefined, empty, or invalid inputs', () => {
    expect(formatSubmittedAt(null)).toBe('Time not recorded');
    expect(formatSubmittedAt(undefined)).toBe('Time not recorded');
    expect(formatSubmittedAt('')).toBe('Time not recorded');
    expect(formatSubmittedAt('not-a-date')).toBe('Time not recorded');
  });
});
