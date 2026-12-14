import { useEffect, useState } from 'react';

export interface RoundStartedInfo {
  /** Human-readable relative label, e.g. "Started 12s ago", "Started 5m ago", "Started yesterday" */
  label: string;
  /** Ultra-compact label for tight docks, e.g. "12s ago", "5m ago", "Yesterday" */
  shortLabel: string;
  /** Exact local clock/date tooltip, e.g. "Started today at 8:15:42 AM" */
  exactTitle: string;
  /** Machine-readable ISO 8601 timestamp for <time dateTime={...}> */
  iso: string;
  /** True during the first 30 seconds after advancing a round (quick visual confirmation) */
  isFresh: boolean;
}

const FRESH_THRESHOLD_SEC = 30;
/**
 * Across midnight, show hours (e.g. "2h ago") for late-night crocheting sessions
 * under 6 hours, then switch to "yesterday" for overnight gaps.
 */
const OVERNIGHT_YESTERDAY_MIN_HOURS = 6;

interface TemporalLike {
  Now?: {
    timeZoneId?: () => string;
  };
  Instant?: {
    fromEpochMilliseconds?: (ms: number) => {
      toZonedDateTimeISO: (tz: string) => {
        toPlainDate: () => {
          until: (
            other: unknown,
            options: { largestUnit: 'day' }
          ) => { days: number };
        };
      };
    };
  };
}

/**
 * Computes whole local calendar days between `startedAt` and `now`.
 * Uses native Temporal when supported (DST- and calendar-safe), with a local
 * calendar-date UTC fallback for browsers that do not yet ship Temporal.
 */
export function getLocalCalendarDayDiff(startedAt: number, now: number): number {
  const maybeTemporal = (globalThis as { Temporal?: TemporalLike }).Temporal;
  if (
    maybeTemporal?.Now?.timeZoneId &&
    maybeTemporal?.Instant?.fromEpochMilliseconds
  ) {
    try {
      const tz = maybeTemporal.Now.timeZoneId();
      const startDate = maybeTemporal.Instant.fromEpochMilliseconds(startedAt)
        .toZonedDateTimeISO(tz)
        .toPlainDate();
      const nowDate = maybeTemporal.Instant.fromEpochMilliseconds(now)
        .toZonedDateTimeISO(tz)
        .toPlainDate();
      return startDate.until(nowDate, { largestUnit: 'day' }).days;
    } catch {
      // Fall through to Date-based local calendar comparison
    }
  }

  const start = new Date(startedAt);
  const current = new Date(now);
  const startUtcDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const nowUtcDay = Date.UTC(current.getFullYear(), current.getMonth(), current.getDate());
  return Math.round((nowUtcDay - startUtcDay) / 86_400_000);
}

function formatExactStartTitle(startedAt: number, now: number, dayDiff: number): string {
  const startDate = new Date(startedAt);
  const timeText = startDate.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    ...(now - startedAt < 3_600_000 ? { second: '2-digit' } : {}),
  });

  if (dayDiff === 0) {
    return `Started today at ${timeText}`;
  }
  if (dayDiff === 1) {
    return `Started yesterday at ${timeText}`;
  }

  const sameYear = startDate.getFullYear() === new Date(now).getFullYear();
  const dateText = startDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return `Started ${dateText} at ${timeText}`;
}

export function formatRoundStartedInfo(
  startedAt: number,
  now: number = Date.now()
): RoundStartedInfo {
  const elapsedMs = Math.max(0, now - startedAt);
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const dayDiff = Math.max(0, getLocalCalendarDayDiff(startedAt, now));
  const iso = new Date(startedAt).toISOString();
  const exactTitle = formatExactStartTitle(startedAt, now, dayDiff);
  const isFresh = elapsedSec < FRESH_THRESHOLD_SEC;

  // 0–59 seconds
  if (elapsedSec < 60) {
    return {
      label: `Started ${elapsedSec}s ago`,
      shortLabel: `${elapsedSec}s ago`,
      exactTitle,
      iso,
      isFresh,
    };
  }

  // 1–59 minutes
  const elapsedMin = Math.floor(elapsedSec / 60);
  if (elapsedMin < 60) {
    return {
      label: `Started ${elapsedMin}m ago`,
      shortLabel: `${elapsedMin}m ago`,
      exactTitle,
      iso,
      isFresh: false,
    };
  }

  const elapsedHours = Math.floor(elapsedSec / 3600);

  // Same calendar day (or brief late-night session crossing midnight)
  if (dayDiff === 0 || (dayDiff === 1 && elapsedHours < OVERNIGHT_YESTERDAY_MIN_HOURS)) {
    const safeHours = Math.max(1, elapsedHours);
    return {
      label: `Started ${safeHours}h ago`,
      shortLabel: `${safeHours}h ago`,
      exactTitle,
      iso,
      isFresh: false,
    };
  }

  // Previous calendar day
  if (dayDiff === 1) {
    return {
      label: 'Started yesterday',
      shortLabel: 'Yesterday',
      exactTitle,
      iso,
      isFresh: false,
    };
  }

  // 2–6 days ago
  if (dayDiff < 7) {
    return {
      label: `Started ${dayDiff} days ago`,
      shortLabel: `${dayDiff}d ago`,
      exactTitle,
      iso,
      isFresh: false,
    };
  }

  // 7+ days ago
  const startDate = new Date(startedAt);
  const sameYear = startDate.getFullYear() === new Date(now).getFullYear();
  const dateText = startDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });

  return {
    label: `Started ${dateText}`,
    shortLabel: dateText,
    exactTitle,
    iso,
    isFresh: false,
  };
}

/**
 * Returns the delay in ms until the displayed relative time label will next change,
 * keeping battery/CPU usage minimal while still ticking every second during 0–59s.
 */
export function getNextRoundTimeRefreshMs(startedAt: number, now: number = Date.now()): number {
  const elapsedMs = Math.max(0, now - startedAt);
  if (elapsedMs < 60_000) {
    return Math.max(200, 1000 - (elapsedMs % 1000) + 20);
  }
  if (elapsedMs < 3_600_000) {
    return Math.max(1000, 60_000 - (elapsedMs % 60_000) + 50);
  }
  if (elapsedMs < 86_400_000) {
    const toNextHour = 3_600_000 - (elapsedMs % 3_600_000);
    return Math.max(5000, Math.min(toNextHour, 600_000) + 50);
  }
  return 3_600_000;
}

/**
 * React hook returning live-updating relative time info for a round's start timestamp.
 * Does not schedule any timers when `startedAt` is undefined.
 */
export function useRoundStartedInfo(startedAt?: number): RoundStartedInfo | null {
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (startedAt === undefined || !Number.isFinite(startedAt)) return;

    const tickNow = Date.now();
    setNow(tickNow);

    let timerId: number | null = null;
    const schedule = (current: number) => {
      const delay = getNextRoundTimeRefreshMs(startedAt, current);
      timerId = window.setTimeout(() => {
        const next = Date.now();
        setNow(next);
        schedule(next);
      }, delay);
    };

    schedule(tickNow);

    const handleWake = () => {
      if (document.visibilityState === 'hidden') return;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      const next = Date.now();
      setNow(next);
      schedule(next);
    };

    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);

    return () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
    };
  }, [startedAt]);

  if (startedAt === undefined || !Number.isFinite(startedAt)) {
    return null;
  }

  return formatRoundStartedInfo(startedAt, now);
}
