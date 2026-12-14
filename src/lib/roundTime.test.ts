import { describe, expect, it } from 'vitest';
import {
  formatRoundStartedInfo,
  getLocalCalendarDayDiff,
  getNextRoundTimeRefreshMs,
} from './roundTime';

describe('roundTime formatting', () => {
  it('formats 0 to 59 seconds cleanly and marks < 30s as fresh', () => {
    const base = new Date(2026, 11, 14, 14, 30, 0, 0).getTime();

    const atZero = formatRoundStartedInfo(base, base);
    expect(atZero.label).toBe('Started 0s ago');
    expect(atZero.shortLabel).toBe('0s ago');
    expect(atZero.isFresh).toBe(true);
    expect(atZero.iso).toBe(new Date(base).toISOString());

    const at14 = formatRoundStartedInfo(base, base + 14_900);
    expect(at14.label).toBe('Started 14s ago');
    expect(at14.isFresh).toBe(true);

    const at30 = formatRoundStartedInfo(base, base + 30_000);
    expect(at30.label).toBe('Started 30s ago');
    expect(at30.isFresh).toBe(false);

    const at59 = formatRoundStartedInfo(base, base + 59_999);
    expect(at59.label).toBe('Started 59s ago');
    expect(at59.shortLabel).toBe('59s ago');
    expect(at59.isFresh).toBe(false);
  });

  it('clamps future timestamps safely to 0s ago', () => {
    const now = new Date(2026, 11, 14, 14, 30, 0, 0).getTime();
    const res = formatRoundStartedInfo(now + 5_000, now);
    expect(res.label).toBe('Started 0s ago');
    expect(res.isFresh).toBe(true);
  });

  it('formats 1 to 59 minutes', () => {
    const base = new Date(2026, 11, 14, 14, 0, 0, 0).getTime();

    expect(formatRoundStartedInfo(base, base + 60_000).label).toBe('Started 1m ago');
    expect(formatRoundStartedInfo(base, base + 60_000).shortLabel).toBe('1m ago');
    expect(formatRoundStartedInfo(base, base + 12 * 60_000 + 45_000).label).toBe('Started 12m ago');
    expect(formatRoundStartedInfo(base, base + 59 * 60_000 + 59_000).label).toBe('Started 59m ago');
  });

  it('formats same-day hours and handles midnight crossover cleanly', () => {
    // Same day: 3 hours later
    const morning = new Date(2026, 11, 14, 9, 0, 0, 0).getTime();
    const noon = new Date(2026, 11, 14, 12, 15, 0, 0).getTime();
    expect(formatRoundStartedInfo(morning, noon).label).toBe('Started 3h ago');
    expect(formatRoundStartedInfo(morning, noon).shortLabel).toBe('3h ago');

    // Brief midnight crossover: 11:50 PM -> 12:05 AM (15 min) should still be 15m ago
    const lateNight = new Date(2026, 11, 13, 23, 50, 0, 0).getTime();
    const justAfterMidnight = new Date(2026, 11, 14, 0, 5, 0, 0).getTime();
    expect(formatRoundStartedInfo(lateNight, justAfterMidnight).label).toBe('Started 15m ago');

    // Late-night session: 11:00 PM -> 1:30 AM (2.5 hours) stays "2h ago"
    const nightStart = new Date(2026, 11, 13, 23, 0, 0, 0).getTime();
    const nightLater = new Date(2026, 11, 14, 1, 30, 0, 0).getTime();
    expect(formatRoundStartedInfo(nightStart, nightLater).label).toBe('Started 2h ago');

    // Overnight sleep gap: 10:00 PM -> 8:00 AM next day (10 hours) becomes "yesterday"
    const lastNight = new Date(2026, 11, 13, 22, 0, 0, 0).getTime();
    const nextMorning = new Date(2026, 11, 14, 8, 0, 0, 0).getTime();
    expect(formatRoundStartedInfo(lastNight, nextMorning).label).toBe('Started yesterday');
    expect(formatRoundStartedInfo(lastNight, nextMorning).shortLabel).toBe('Yesterday');
  });

  it('formats multi-day and week+ timestamps', () => {
    const now = new Date(2026, 11, 14, 10, 0, 0, 0).getTime();
    const threeDaysAgo = new Date(2026, 11, 11, 15, 0, 0, 0).getTime();
    const tenDaysAgo = new Date(2026, 11, 4, 15, 0, 0, 0).getTime();

    expect(getLocalCalendarDayDiff(threeDaysAgo, now)).toBe(3);
    expect(formatRoundStartedInfo(threeDaysAgo, now).label).toBe('Started 3 days ago');
    expect(formatRoundStartedInfo(threeDaysAgo, now).shortLabel).toBe('3d ago');

    const older = formatRoundStartedInfo(tenDaysAgo, now);
    expect(older.label).toMatch(/^Started /);
    expect(older.label).not.toContain('days ago');
  });

  it('schedules efficient refresh intervals aligned to display boundaries', () => {
    const base = 1_700_000_000_000;
    // During 0–59s: ticks ~every second
    const secDelay = getNextRoundTimeRefreshMs(base, base + 5_200);
    expect(secDelay).toBeGreaterThanOrEqual(200);
    expect(secDelay).toBeLessThanOrEqual(1_050);

    // During 1–59m: ticks at next minute boundary
    const minDelay = getNextRoundTimeRefreshMs(base, base + 125_000); // 2m 5s -> ~55s left
    expect(minDelay).toBeGreaterThanOrEqual(54_000);
    expect(minDelay).toBeLessThanOrEqual(56_000);

    // Over 24h: ticks once an hour
    expect(getNextRoundTimeRefreshMs(base, base + 2 * 86_400_000)).toBe(3_600_000);
  });
});
