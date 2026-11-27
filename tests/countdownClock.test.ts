import { describe, it, expect } from 'vitest';
import {
  formatDurationHMS,
  getWeekendBoundaryInfo,
  computeLiveMarketClockState,
  getNextCandleCloseRemainingSec,
  formatCandleCountdown,
  formatNewsLiveCountdown,
  computeKillzoneLiveCountdown,
} from '../src/utils/countdownClock';
import { calculateMarketSessions } from '../server/domain/market/marketAnalytics';

describe('Global Market Clock, Countdowns & Candle Timers', () => {
  it('detects weekend market closure & exact reopen/close timestamps cleanly across Friday-Monday', () => {
    // Friday 2026-11-27 21:55:00 UTC -> 5 minutes before Friday 22:00 UTC close
    const friBeforeClose = Date.UTC(2026, 10, 27, 21, 55, 0);
    const openInfo = getWeekendBoundaryInfo(friBeforeClose);
    expect(openInfo.isMarketOpen).toBe(true);
    expect(openInfo.isWeekend).toBe(false);
    expect(openInfo.secondsRemaining).toBe(300);
    expect(openInfo.formattedTime).toBe('00:05:00');
    expect(openInfo.targetUtcTime).toBe('Friday 22:00 UTC');

    // Saturday 2026-11-28 12:00:00 UTC -> 33 hours before Sunday 21:00 UTC reopen
    const saturdayNoon = Date.UTC(2026, 10, 28, 12, 0, 0);
    const satInfo = getWeekendBoundaryInfo(saturdayNoon);
    expect(satInfo.isMarketOpen).toBe(false);
    expect(satInfo.isWeekend).toBe(true);
    expect(satInfo.secondsRemaining).toBe(33 * 3600);
    expect(satInfo.formattedTime).toBe('1d 09:00:00');
    expect(satInfo.targetUtcTime).toBe('Sunday 21:00 UTC');

    // Sunday 2026-11-29 21:05:00 UTC -> market just reopened
    const sunReopened = Date.UTC(2026, 10, 29, 21, 5, 0);
    const sunInfo = getWeekendBoundaryInfo(sunReopened);
    expect(sunInfo.isMarketOpen).toBe(true);
    expect(sunInfo.isWeekend).toBe(false);
    expect(sunInfo.targetUtcTime).toBe('Friday 22:00 UTC');
  });

  it('synchronizes backend calculateMarketSessions and frontend computeLiveMarketClockState with zero negative countdowns on weekends', () => {
    // Saturday 2026-11-28 14:30:00 UTC
    const satMs = Date.UTC(2026, 10, 28, 14, 30, 0);
    const backendState = calculateMarketSessions(new Date(satMs));
    const frontendState = computeLiveMarketClockState(backendState, satMs)!;

    expect(backendState.isMarketOpen).toBe(false);
    expect(frontendState.isMarketOpen).toBe(false);
    expect(backendState.marketPhase).toBe('WEEKEND_CLOSED');
    expect(frontendState.marketPhase).toBe('WEEKEND_CLOSED');

    for (const sess of backendState.sessions) {
      expect(sess.isOpen).toBe(false);
      expect(sess.secondsRemaining).toBeGreaterThan(0);
      expect(sess.nextEvent).toBe('OPENS');
    }

    for (const sess of frontendState.sessions) {
      expect(sess.isOpen).toBe(false);
      expect(sess.secondsRemaining).toBeGreaterThan(0);
      expect(sess.nextEvent).toBe('OPENS');
    }

    // Sydney opens Sunday 21:00 UTC -> 30h 30m = 109,800s from Saturday 14:30 UTC
    const sydneyBackend = backendState.sessions.find(s => s.name === 'Sydney')!;
    const sydneyFrontend = frontendState.sessions.find(s => s.name === 'Sydney')!;
    expect(sydneyBackend.secondsRemaining).toBe(30 * 3600 + 30 * 60);
    expect(sydneyFrontend.secondsRemaining).toBe(sydneyBackend.secondsRemaining);
  });

  it('identifies London/NY Overlap (13-16 UTC), Rollover (21-22 UTC), and formats UTC midnight as 00:xx not 24:xx', () => {
    // Wednesday 2026-11-25 14:15:30 UTC -> London + New York overlap
    const overlapMs = Date.UTC(2026, 10, 25, 14, 15, 30);
    const base = calculateMarketSessions(new Date(overlapMs));
    const live = computeLiveMarketClockState(base, overlapMs)!;

    expect(live.isLondonNewYorkOverlap).toBe(true);
    expect(live.marketPhase).toBe('PEAK_OVERLAP');
    expect(live.activeSessionName).toBe('London & New York Overlap');

    // Thursday 2026-11-26 21:10:00 UTC -> Rollover window (21:00 - 22:00 UTC)
    const rolloverMs = Date.UTC(2026, 10, 26, 21, 10, 0);
    const rolloverBase = calculateMarketSessions(new Date(rolloverMs));
    const rolloverLive = computeLiveMarketClockState(rolloverBase, rolloverMs)!;
    expect(rolloverLive.marketPhase).toBe('ROLLOVER_SPREAD_EXPANSION');

    // Midnight UTC check -> London/Frankfurt should format 00:xx instead of 24:xx
    const midnightLonMs = Date.UTC(2026, 10, 25, 0, 15, 5);
    const midnightBase = calculateMarketSessions(new Date(midnightLonMs));
    const midnightLive = computeLiveMarketClockState(midnightBase, midnightLonMs)!;
    expect(midnightLive.utcTime).toBe('00:15:05 UTC');
    for (const clk of midnightLive.worldClocks) {
      expect(clk.time.startsWith('24:')).toBe(false);
    }
  });

  it('computes exact UTC bar close countdown across M1, M5, M15, H1, H4, D1, and W1', () => {
    // 2026-11-25 (Wednesday) 13:22:15 UTC
    const nowMs = Date.UTC(2026, 10, 25, 13, 22, 15);

    expect(getNextCandleCloseRemainingSec('M1', nowMs)).toBe(45);
    expect(formatCandleCountdown(45, 'M1')).toBe('00:45');

    // M5 closes at 13:25:00 -> 2m 45s = 165s
    expect(getNextCandleCloseRemainingSec('M5', nowMs)).toBe(165);
    expect(formatCandleCountdown(165, 'M5')).toBe('02:45');

    // M15 closes at 13:30:00 -> 7m 45s = 465s
    expect(getNextCandleCloseRemainingSec('M15', nowMs)).toBe(465);
    expect(formatCandleCountdown(465, 'M15')).toBe('07:45');

    // H1 closes at 14:00:00 -> 37m 45s = 2265s
    expect(getNextCandleCloseRemainingSec('H1', nowMs)).toBe(2265);
    expect(formatCandleCountdown(2265, 'H1')).toBe('00:37:45');

    // H4 closes at 16:00:00 -> 2h 37m 45s = 9465s
    expect(getNextCandleCloseRemainingSec('H4', nowMs)).toBe(9465);
    expect(formatCandleCountdown(9465, 'H4')).toBe('02:37:45');

    // D1 closes at 00:00:00 next day -> 10h 37m 45s
    expect(getNextCandleCloseRemainingSec('D1', nowMs)).toBe(10 * 3600 + 37 * 60 + 45);

    // W1 closes next Monday 00:00 UTC -> Wed 13:22:15 to Mon 00:00:00 = 4d 10h 37m 45s
    const w1Sec = getNextCandleCloseRemainingSec('W1', nowMs);
    expect(w1Sec).toBe((4 * 86400) + 10 * 3600 + 37 * 60 + 45);
    expect(formatCandleCountdown(w1Sec, 'W1')).toBe('4d 10:37:45');
  });

  it('computes live news blackout and upcoming countdown strings cleanly', () => {
    const nowMs = Date.UTC(2026, 10, 25, 13, 20, 0);

    // High impact event in 10m 05s -> BLACKOUT -10:05
    const preBlackout = formatNewsLiveCountdown(nowMs + (10 * 60 + 5) * 1000, 10, nowMs, 'HIGH');
    expect(preBlackout.isBlackout).toBe(true);
    expect(preBlackout.label).toBe('BLACKOUT -10:05');

    // High impact event 4m 30s ago -> BLACKOUT +04:30
    const postBlackout = formatNewsLiveCountdown(nowMs - (4 * 60 + 30) * 1000, -4, nowMs, 'HIGH');
    expect(postBlackout.isBlackout).toBe(true);
    expect(postBlackout.label).toBe('BLACKOUT +04:30');

    // Medium impact event in 25m 12s -> in 25:12
    const upcomingMed = formatNewsLiveCountdown(nowMs + (25 * 60 + 12) * 1000, 25, nowMs, 'MEDIUM');
    expect(upcomingMed.isBlackout).toBe(false);
    expect(upcomingMed.isUpcoming).toBe(true);
    expect(upcomingMed.label).toBe('in 25:12');

    // Past event > 15m ago -> Released
    const released = formatNewsLiveCountdown(nowMs - 30 * 60000, -30, nowMs, 'HIGH');
    expect(released.isBlackout).toBe(false);
    expect(released.label).toBe('Released');
  });

  it('computes ICT Killzone live countdown & active progress accurately', () => {
    // Wednesday 08:30:00 UTC -> London 08:00 - 16:00 UTC is active for 30m of 480m
    const nowMs = Date.UTC(2026, 10, 25, 8, 30, 0);
    const lonKz = computeKillzoneLiveCountdown('08:00 - 16:00 UTC', nowMs);
    expect(lonKz.status).toBe('ACTIVE_NOW');
    expect(lonKz.nextActionLabel).toBe('CLOSES');
    expect(lonKz.formattedCountdown).toBe('07:30:00');
    expect(lonKz.progressPercent).toBe(6);

    // Format helper check
    expect(formatDurationHMS(3661)).toBe('01:01:01');
  });
});
