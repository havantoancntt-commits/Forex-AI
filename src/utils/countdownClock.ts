import { useEffect, useState } from 'react';
import { GlobalForexMarketStatus, MarketSessionInfo, Timeframe } from '../types/trading';

/**
 * Wall-clock synchronized 1-second ticker aligned to exact UTC second boundaries (.000ms),
 * automatically re-syncing on tab visibility change so timers never drift or skip seconds.
 */
export function useSyncedSecondNow(enabled: boolean = true): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let isDisposed = false;

    const scheduleNextTick = () => {
      if (isDisposed) return;
      const current = Date.now();
      setNowMs(current);
      const msUntilNextSecond = Math.max(25, 1000 - (current % 1000) + 8);
      timeoutId = setTimeout(scheduleNextTick, msUntilNextSecond);
    };

    scheduleNextTick();

    const handleVisibility = () => {
      if (!document.hidden) {
        if (timeoutId) clearTimeout(timeoutId);
        scheduleNextTick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isDisposed = true;
      if (timeoutId) clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled]);

  return nowMs;
}

export function pad2(n: number): string {
  return Math.max(0, Math.floor(n)).toString().padStart(2, '0');
}

export function formatDurationHMS(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  if (days > 0) {
    return `${days}d ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  }
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

/**
 * Exact Forex 24/5 market open/close check & next weekend boundary in UTC.
 * Forex market schedule: Opens Sunday 21:00 UTC -> Closes Friday 22:00 UTC.
 */
export function getWeekendBoundaryInfo(nowMs: number): {
  isMarketOpen: boolean;
  isWeekend: boolean;
  secondsRemaining: number;
  formattedTime: string;
  eventLabel: string;
  targetUtcTime: string;
  targetTimestampMs: number;
} {
  const now = new Date(nowMs);
  const utcDay = now.getUTCDay();
  const utcHour = now.getUTCHours();

  const isWeekend =
    (utcDay === 5 && utcHour >= 22) ||
    utcDay === 6 ||
    (utcDay === 0 && utcHour < 21);

  const isMarketOpen = !isWeekend;

  // Walk UTC midnight day-by-day to find exact Friday 22:00 UTC or Sunday 21:00 UTC
  const baseMidnightUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0);
  let targetTimestampMs = nowMs;

  if (isWeekend) {
    // Next Sunday 21:00 UTC
    const daysUntilSun = (7 - utcDay) % 7;
    let candidate = baseMidnightUtc + daysUntilSun * 86400000 + 21 * 3600000;
    if (candidate <= nowMs) {
      candidate += 7 * 86400000;
    }
    targetTimestampMs = candidate;
  } else {
    // Next Friday 22:00 UTC
    const daysUntilFri = (5 - utcDay + 7) % 7;
    let candidate = baseMidnightUtc + daysUntilFri * 86400000 + 22 * 3600000;
    if (candidate <= nowMs) {
      candidate += 7 * 86400000;
    }
    targetTimestampMs = candidate;
  }

  const secondsRemaining = Math.max(0, Math.floor((targetTimestampMs - nowMs) / 1000));

  return {
    isMarketOpen,
    isWeekend,
    secondsRemaining,
    formattedTime: formatDurationHMS(secondsRemaining),
    eventLabel: isWeekend ? 'Market Reopen in' : 'Weekend Market Close in',
    targetUtcTime: isWeekend ? 'Sunday 21:00 UTC' : 'Friday 22:00 UTC',
    targetTimestampMs,
  };
}

function isUtcTimeMarketOpen(tsMs: number): boolean {
  const d = new Date(tsMs);
  const day = d.getUTCDay();
  const hour = d.getUTCHours();
  if (day === 5 && hour >= 22) return false;
  if (day === 6) return false;
  if (day === 0 && hour < 21) return false;
  return true;
}

function findNextSessionBoundaryTs(openUtc: number, closeUtc: number, nowMs: number, currentlyOpen: boolean): number {
  const now = new Date(nowMs);
  const baseMidnightUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0);

  if (currentlyOpen) {
    // Closing time is next occurrence of closeUtc:00 UTC (capped by Friday 22:00 UTC)
    for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
      const candidate = baseMidnightUtc + dayOffset * 86400000 + closeUtc * 3600000;
      if (candidate > nowMs) {
        return candidate;
      }
    }
  } else {
    // Opening time: next occurrence of openUtc:00 UTC where Forex market is open (not Sat / Fri>=22 / Sun<21)
    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      const candidate = baseMidnightUtc + dayOffset * 86400000 + openUtc * 3600000;
      if (candidate > nowMs && isUtcTimeMarketOpen(candidate)) {
        return candidate;
      }
    }
  }
  return nowMs;
}

const WORLD_HUBS = [
  { city: 'London', code: 'LON', timezone: 'Europe/London' },
  { city: 'New York', code: 'NYC', timezone: 'America/New_York' },
  { city: 'Tokyo', code: 'TYO', timezone: 'Asia/Tokyo' },
  { city: 'Sydney', code: 'SYD', timezone: 'Australia/Sydney' },
  { city: 'Frankfurt', code: 'FRA', timezone: 'Europe/Berlin' },
  { city: 'Singapore', code: 'SIN', timezone: 'Asia/Singapore' },
];

/**
 * Computes zero-drift real-time Global Forex sessions, countdowns, local clocks, and UTC needle
 * directly from wall-clock `nowMs`, synchronized seamlessly with backend metadata.
 */
export function computeLiveMarketClockState(
  marketSessions: GlobalForexMarketStatus | null,
  nowMs: number
): GlobalForexMarketStatus | null {
  if (!marketSessions) return null;

  const now = new Date(nowMs);
  const utcHour = now.getUTCHours();
  const utcMinute = now.getUTCMinutes();
  const utcSecond = now.getUTCSeconds();
  const currentHourUTC = utcHour + utcMinute / 60 + utcSecond / 3600;

  const weekend = getWeekendBoundaryInfo(nowMs);
  const isMarketOpen = weekend.isMarketOpen;

  let activeCount = 0;
  const activeNames: string[] = [];
  let nextEventSession: GlobalForexMarketStatus['nextSessionEvent'] = {
    sessionName: 'London Session',
    action: 'OPENS',
    secondsRemaining: Number.MAX_SAFE_INTEGER,
    formattedCountdown: '00:00:00',
    label: 'London Session Opens in',
    city: 'London',
  };

  const sessions: MarketSessionInfo[] = (marketSessions.sessions || []).map(sess => {
    const crossesMidnight = sess.openUtc > sess.closeUtc;
    const isOpen = isMarketOpen && (
      crossesMidnight
        ? (currentHourUTC >= sess.openUtc || currentHourUTC < sess.closeUtc)
        : (currentHourUTC >= sess.openUtc && currentHourUTC < sess.closeUtc)
    );

    if (isOpen) {
      activeCount++;
      activeNames.push(sess.name);
    }

    const targetTs = findNextSessionBoundaryTs(sess.openUtc, sess.closeUtc, nowMs, isOpen);
    const secRem = Math.max(0, Math.floor((targetTs - nowMs) / 1000));
    const nextEvent: 'OPENS' | 'CLOSES' = isOpen ? 'CLOSES' : 'OPENS';

    const durationSec = (crossesMidnight ? 24 - sess.openUtc + sess.closeUtc : sess.closeUtc - sess.openUtc) * 3600;
    const progressPercent = isOpen
      ? Math.min(100, Math.max(0, Math.round(((durationSec - secRem) / Math.max(durationSec, 1)) * 100)))
      : 0;

    let status: MarketSessionInfo['status'] = isOpen ? 'OPEN' : 'CLOSED';
    if (isOpen && secRem < 3600) status = 'CLOSING SOON';
    if (!isOpen && secRem < 3600) status = 'OPENING SOON';

    let localTimeStr = sess.localTime;
    try {
      localTimeStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: sess.localTimezone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(now);
    } catch {}

    if (secRem < nextEventSession.secondsRemaining) {
      nextEventSession = {
        sessionName: `${sess.name} Session`,
        action: nextEvent,
        secondsRemaining: secRem,
        formattedCountdown: formatDurationHMS(secRem),
        label: `${sess.name} Session ${nextEvent === 'OPENS' ? 'Opens' : 'Closes'} in`,
        city: sess.city,
      };
    }

    return {
      ...sess,
      isOpen,
      progressPercent,
      status,
      secondsRemaining: secRem,
      formattedCountdown: formatDurationHMS(secRem),
      nextEvent,
      localTime: localTimeStr,
    };
  });

  if (nextEventSession.secondsRemaining === Number.MAX_SAFE_INTEGER) {
    nextEventSession = marketSessions.nextSessionEvent;
  }

  const isLondonNewYorkOverlap = isMarketOpen && currentHourUTC >= 13 && currentHourUTC < 16;
  const isRollover = isMarketOpen && currentHourUTC >= 21 && currentHourUTC < 22;

  let activeSessionName = weekend.isWeekend
    ? 'Weekend Closed'
    : activeNames.length > 0
      ? `${activeNames.join(' & ')} Session`
      : 'Global Off-Peak';
  if (isLondonNewYorkOverlap) {
    activeSessionName = 'London & New York Overlap';
  }

  let marketPhase: GlobalForexMarketStatus['marketPhase'] = marketSessions.marketPhase;
  let marketPhaseLabel = marketSessions.marketPhaseLabel;
  let totalMarketVolatilityScore = marketSessions.totalMarketVolatilityScore;

  if (weekend.isWeekend) {
    marketPhase = 'WEEKEND_CLOSED';
    marketPhaseLabel = 'Forex Weekend Closed (Reopens Sun 21:00 UTC)';
    totalMarketVolatilityScore = 5;
  } else if (isLondonNewYorkOverlap) {
    marketPhase = 'PEAK_OVERLAP';
    marketPhaseLabel = 'Peak Institutional Liquidity (London / NY Overlap)';
    totalMarketVolatilityScore = 92;
  } else if (isRollover) {
    marketPhase = 'ROLLOVER_SPREAD_EXPANSION';
    marketPhaseLabel = 'Rollover Spread Expansion & Settlement Window';
    totalMarketVolatilityScore = 30;
  } else if (activeCount >= 2) {
    marketPhase = 'HIGH_LIQUIDITY';
    marketPhaseLabel = 'High Institutional Liquidity Session Overlap';
    totalMarketVolatilityScore = 82;
  } else if (activeCount === 1) {
    marketPhase = 'MEDIUM_LIQUIDITY';
    marketPhaseLabel = `${activeSessionName} Active`;
    totalMarketVolatilityScore = 68;
  } else {
    marketPhase = 'LOW_LIQUIDITY';
    marketPhaseLabel = 'Off-Peak Interbank Liquidity Window';
    totalMarketVolatilityScore = 40;
  }

  const worldClocks = WORLD_HUBS.map(wc => {
    let timeStr = `${pad2(utcHour)}:${pad2(utcMinute)}:${pad2(utcSecond)}`;
    let dateStr = 'Today';
    let isDay = true;
    try {
      timeStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: wc.timezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).format(now);

      dateStr = new Intl.DateTimeFormat('en-US', {
        timeZone: wc.timezone,
        month: 'short',
        day: 'numeric',
      }).format(now);

      const hourNum = parseInt(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: wc.timezone,
          hour: '2-digit',
          hourCycle: 'h23',
        }).format(now),
        10
      );
      isDay = hourNum >= 7 && hourNum < 19;
    } catch {}

    return {
      city: wc.city,
      code: wc.code,
      timezone: wc.timezone,
      time: timeStr,
      date: dateStr,
      isDay,
    };
  });

  return {
    ...marketSessions,
    isMarketOpen,
    statusText: weekend.isWeekend
      ? 'Weekend Closed'
      : isLondonNewYorkOverlap
        ? 'London & NY Overlap Active'
        : `${activeSessionName} Active`,
    utcTime: `${pad2(utcHour)}:${pad2(utcMinute)}:${pad2(utcSecond)} UTC`,
    utcTimestamp: nowMs,
    isLondonNewYorkOverlap,
    activeSessionName,
    activeSessionsCount: activeCount,
    totalMarketVolatilityScore,
    marketPhase,
    marketPhaseLabel,
    weekendCountdown: {
      isWeekend: weekend.isWeekend,
      secondsRemaining: weekend.secondsRemaining,
      formattedTime: weekend.formattedTime,
      eventLabel: weekend.eventLabel,
      targetUtcTime: weekend.targetUtcTime,
    },
    nextSessionEvent: nextEventSession,
    sessions,
    worldClocks,
  };
}

/**
 * Exact seconds remaining until the current UTC candle closes for a given timeframe.
 */
export function getNextCandleCloseRemainingSec(timeframe: Timeframe, nowMs: number = Date.now()): number {
  const nowSec = Math.floor(nowMs / 1000);
  const periodMap: Record<Timeframe, number> = {
    M1: 60,
    M5: 300,
    M15: 900,
    M30: 1800,
    H1: 3600,
    H4: 14400,
    D1: 86400,
    W1: 604800,
  };

  if (timeframe === 'W1') {
    const d = new Date(nowMs);
    const utcDay = d.getUTCDay(); // 0 = Sun, 1 = Mon
    const daysUntilNextMonday = utcDay === 0 ? 1 : 8 - utcDay;
    const nextMondayUtcMs =
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + daysUntilNextMonday, 0, 0, 0, 0);
    return Math.max(0, Math.floor((nextMondayUtcMs - nowMs) / 1000));
  }

  const period = periodMap[timeframe] || 3600;
  const elapsedInCandle = nowSec % period;
  return period - elapsedInCandle;
}

export function formatCandleCountdown(secondsRemaining: number, timeframe: Timeframe): string {
  const sec = Math.max(0, Math.floor(secondsRemaining));
  if (timeframe === 'W1' || sec >= 86400) {
    return formatDurationHMS(sec);
  }
  if (timeframe === 'H1' || timeframe === 'H4' || timeframe === 'D1' || sec >= 3600) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${pad2(m)}:${pad2(s)}`;
}

/**
 * Exact live economic event countdown & high-impact blackout status.
 */
export function formatNewsLiveCountdown(
  eventTimestampMs: number | undefined,
  fallbackMinutesUntil: number,
  nowMs: number,
  impact: 'HIGH' | 'MEDIUM' | 'LOW' = 'MEDIUM'
): {
  label: string;
  isBlackout: boolean;
  isUpcoming: boolean;
  isImminent: boolean;
} {
  const diffMs =
    typeof eventTimestampMs === 'number' && eventTimestampMs > 0
      ? eventTimestampMs - nowMs
      : fallbackMinutesUntil * 60000;

  const absDiffSec = Math.floor(Math.abs(diffMs) / 1000);
  const isBlackout = impact === 'HIGH' && Math.abs(diffMs) <= 15 * 60 * 1000;

  if (isBlackout) {
    const sign = diffMs >= 0 ? '-' : '+';
    const m = Math.floor(absDiffSec / 60);
    const s = absDiffSec % 60;
    return {
      label: `BLACKOUT ${sign}${pad2(m)}:${pad2(s)}`,
      isBlackout: true,
      isUpcoming: diffMs >= 0,
      isImminent: true,
    };
  }

  if (diffMs <= 0) {
    return {
      label: 'Released',
      isBlackout: false,
      isUpcoming: false,
      isImminent: false,
    };
  }

  const secRemaining = Math.floor(diffMs / 1000);
  const isImminent = secRemaining <= 3600;
  return {
    label: secRemaining < 3600 ? `in ${pad2(Math.floor(secRemaining / 60))}:${pad2(secRemaining % 60)}` : `in ${formatDurationHMS(secRemaining)}`,
    isBlackout: false,
    isUpcoming: true,
    isImminent,
  };
}

/**
 * Live 1-second ICT Killzone schedule & countdown parser for UTC ranges like "08:00 - 16:00 UTC".
 */
export function computeKillzoneLiveCountdown(
  timeUtc: string,
  nowMs: number
): {
  status: 'ACTIVE_NOW' | 'UPCOMING' | 'CLOSED';
  secondsRemaining: number;
  formattedCountdown: string;
  progressPercent: number;
  nextActionLabel: 'CLOSES' | 'OPENS';
} {
  const match = String(timeUtc || '').match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
  if (!match) {
    return {
      status: 'CLOSED',
      secondsRemaining: 0,
      formattedCountdown: '00:00:00',
      progressPercent: 0,
      nextActionLabel: 'OPENS',
    };
  }

  const openH = parseInt(match[1], 10) + parseInt(match[2], 10) / 60;
  const closeH = parseInt(match[3], 10) + parseInt(match[4], 10) / 60;
  const crossesMidnight = openH > closeH;

  const now = new Date(nowMs);
  const currentHourUTC = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const isMarketOpen = isUtcTimeMarketOpen(nowMs);

  const isActive = isMarketOpen && (
    crossesMidnight
      ? (currentHourUTC >= openH || currentHourUTC < closeH)
      : (currentHourUTC >= openH && currentHourUTC < closeH)
  );

  const openMinutes = parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
  const closeMinutes = parseInt(match[3], 10) * 60 + parseInt(match[4], 10);
  const baseMidnightUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0);

  let targetTs = nowMs;
  if (isActive) {
    for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
      const candidate = baseMidnightUtc + dayOffset * 86400000 + closeMinutes * 60000;
      if (candidate > nowMs) {
        targetTs = candidate;
        break;
      }
    }
  } else {
    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      const candidate = baseMidnightUtc + dayOffset * 86400000 + openMinutes * 60000;
      if (candidate > nowMs && isUtcTimeMarketOpen(candidate)) {
        targetTs = candidate;
        break;
      }
    }
  }

  const secondsRemaining = Math.max(0, Math.floor((targetTs - nowMs) / 1000));
  const durationSec = (crossesMidnight ? 24 - openH + closeH : closeH - openH) * 3600;
  const progressPercent = isActive
    ? Math.min(100, Math.max(0, Math.round(((durationSec - secondsRemaining) / Math.max(durationSec, 1)) * 100)))
    : 0;

  return {
    status: isActive ? 'ACTIVE_NOW' : secondsRemaining <= 3600 ? 'UPCOMING' : 'CLOSED',
    secondsRemaining,
    formattedCountdown: formatDurationHMS(secondsRemaining),
    progressPercent,
    nextActionLabel: isActive ? 'CLOSES' : 'OPENS',
  };
}

