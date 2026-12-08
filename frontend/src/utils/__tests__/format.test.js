import { describe, it, expect } from 'vitest';
import { formatSubmittedAt, formatAttendanceAdvice, formatShortDate } from '../format.js';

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

describe('formatShortDate', () => {
  it('formats YYYY-MM-DD as "1 Sep"', () => {
    expect(formatShortDate('2026-09-01')).toBe('1 Sep');
    expect(formatShortDate('2026-12-09T10:00:00Z')).toBe('9 Dec');
  });
});

describe('formatAttendanceAdvice (shared semester-planned helper)', () => {
  it('above target (CS502 16/20, 45 planned, 25 left, buffer 7)', () => {
    expect(
      formatAttendanceAdvice({
        held: 20,
        attendance_pct: 80.0,
        remaining: 25,
        still_need: 18,
        buffer: 7,
        insufficient_data: false,
      })
    ).toBe('Can miss 7 of the 25 classes left');
  });

  it('below target but recoverable (CS503 8/12, 50 planned, 38 left, buffer 8)', () => {
    expect(
      formatAttendanceAdvice({
        held: 12,
        attendance_pct: 66.7,
        remaining: 38,
        still_need: 30,
        buffer: 8,
        insufficient_data: false,
      })
    ).toBe('Attend 30 of the 38 classes left');
  });

  it('below target but recoverable (CS505 11/15, 40 planned, 25 left, buffer 6)', () => {
    expect(
      formatAttendanceAdvice({
        held: 15,
        attendance_pct: 73.3,
        remaining: 25,
        still_need: 19,
        buffer: 6,
        insufficient_data: false,
      })
    ).toBe('Attend 19 of the 25 classes left');
  });

  it('unrecoverable (CS501 34/50, 60 planned, 10 left, buffer -1) never says Can miss or Attend', () => {
    const msg = formatAttendanceAdvice({
      held: 50,
      attendance_pct: 68.0,
      remaining: 10,
      still_need: 11,
      buffer: -1,
      insufficient_data: false,
    });
    expect(msg).toBe("Can't reach 75% this semester");
    expect(msg).not.toMatch(/Can miss|Attend/i);
  });

  it('exactly 75% (15/20, 40 planned, 20 left, buffer 5)', () => {
    expect(
      formatAttendanceAdvice({
        held: 20,
        attendance_pct: 75.0,
        remaining: 20,
        still_need: 15,
        buffer: 5,
        insufficient_data: false,
      })
    ).toBe('Can miss 5 of the 20 classes left');
  });

  it('no classes yet (held=0 / insufficient_data)', () => {
    expect(formatAttendanceAdvice({ held: 0, insufficient_data: true })).toBe('Not enough classes yet');
  });

  it('no classes remaining (remaining=0, buffer=0)', () => {
    expect(
      formatAttendanceAdvice({
        held: 40,
        attendance_pct: 75.0,
        remaining: 0,
        still_need: 0,
        buffer: 0,
        insufficient_data: false,
      })
    ).toBe('Target met · 0 classes left');
  });
});
