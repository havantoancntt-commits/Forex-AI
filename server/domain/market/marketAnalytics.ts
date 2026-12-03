import { marketDataProvider } from './marketDataProvider';
import { DataMode } from './types';

export interface MarketSessionInfo {
  name: string;
  city: string;
  country: string;
  openUtc: number; // hour in UTC (0-24)
  closeUtc: number; // hour in UTC (0-24)
  isOpen: boolean;
  progressPercent: number;
  volatilityMultiplier: number;
  status: 'OPEN' | 'CLOSED' | 'CLOSING SOON' | 'OPENING SOON';
  secondsRemaining: number;
  formattedCountdown: string;
  nextEvent: 'OPENS' | 'CLOSES';
  optimalPairs: string[];
  bestStrategies: string[];
  localTime: string;
  localTimezone: string;
  characteristic: string;
}

export interface GlobalForexMarketStatus {
  isMarketOpen: boolean;
  statusText: string;
  utcTime: string;
  utcTimestamp: number;
  isLondonNewYorkOverlap: boolean;
  activeSessionName: string;
  activeSessionsCount: number;
  totalMarketVolatilityScore: number;
  marketPhase: 'HIGH_LIQUIDITY' | 'PEAK_OVERLAP' | 'MEDIUM_LIQUIDITY' | 'LOW_LIQUIDITY' | 'WEEKEND_CLOSED' | 'ROLLOVER_SPREAD_EXPANSION';
  marketPhaseLabel: string;
  weekendCountdown: {
    isWeekend: boolean;
    secondsRemaining: number;
    formattedTime: string;
    eventLabel: string;
    targetUtcTime: string;
  };
  nextSessionEvent: {
    sessionName: string;
    action: 'OPENS' | 'CLOSES';
    secondsRemaining: number;
    formattedCountdown: string;
    label: string;
    city: string;
  };
  sessions: MarketSessionInfo[];
  worldClocks: {
    city: string;
    code: string;
    timezone: string;
    time: string;
    date: string;
    isDay: boolean;
  }[];
}

export interface EconomicNewsItem {
  id: string;
  time: string;
  currency: string;
  event: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  actual?: string;
  forecast?: string;
  previous?: string;
}

export const ECONOMIC_NEWS_CALENDAR: EconomicNewsItem[] = [
  { id: 'N1', time: '13:30 UTC', currency: 'USD', event: 'Non-Farm Employment Change (NFP)', impact: 'HIGH', forecast: '185K', previous: '175K' },
  { id: 'N2', time: '13:30 UTC', currency: 'USD', event: 'Unemployment Rate', impact: 'HIGH', forecast: '4.1%', previous: '4.1%' },
  { id: 'N3', time: '19:00 UTC', currency: 'USD', event: 'FOMC Meeting Minutes', impact: 'HIGH', forecast: '-', previous: '-' },
  { id: 'N4', time: '07:00 UTC', currency: 'EUR', event: 'German Flash Manufacturing PMI', impact: 'MEDIUM', forecast: '43.2', previous: '42.5' },
  { id: 'N5', time: '08:30 UTC', currency: 'GBP', event: 'CPI YoY', impact: 'HIGH', forecast: '2.2%', previous: '2.0%' },
];

function isUtcMarketOpenAt(tsMs: number): boolean {
  const d = new Date(tsMs);
  const day = d.getUTCDay();
  const hour = d.getUTCHours();
  if (day === 5 && hour >= 22) return false;
  if (day === 6) return false;
  if (day === 0 && hour < 21) return false;
  return true;
}

function nextSessionBoundaryMs(openUtc: number, closeUtc: number, nowMs: number, currentlyOpen: boolean): number {
  const now = new Date(nowMs);
  const baseMidnightUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0);

  if (currentlyOpen) {
    for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
      const candidate = baseMidnightUtc + dayOffset * 86400000 + closeUtc * 3600000;
      if (candidate > nowMs) return candidate;
    }
  } else {
    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      const candidate = baseMidnightUtc + dayOffset * 86400000 + openUtc * 3600000;
      if (candidate > nowMs && isUtcMarketOpenAt(candidate)) return candidate;
    }
  }
  return nowMs;
}

export function calculateMarketSessions(now = new Date()): GlobalForexMarketStatus {
  const nowMs = now.getTime();
  const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon, ... 5 = Fri, 6 = Sat
  const utcHour = now.getUTCHours();
  const utcMinute = now.getUTCMinutes();
  const utcSecond = now.getUTCSeconds();
  const currentHourUTC = utcHour + utcMinute / 60 + utcSecond / 3600;

  // Forex is open from Sunday 21:00 UTC to Friday 22:00 UTC
  const isWeekend =
    (utcDay === 5 && utcHour >= 22) ||
    utcDay === 6 ||
    (utcDay === 0 && utcHour < 21);

  const baseMidnightUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0);
  let targetWeekendMs = nowMs;
  if (isWeekend) {
    const daysUntilSun = (7 - utcDay) % 7;
    targetWeekendMs = baseMidnightUtc + daysUntilSun * 86400000 + 21 * 3600000;
    if (targetWeekendMs <= nowMs) targetWeekendMs += 7 * 86400000;
  } else {
    const daysUntilFri = (5 - utcDay + 7) % 7;
    targetWeekendMs = baseMidnightUtc + daysUntilFri * 86400000 + 22 * 3600000;
    if (targetWeekendMs <= nowMs) targetWeekendMs += 7 * 86400000;
  }

  const secondsToWeekendEvent = Math.max(0, Math.floor((targetWeekendMs - nowMs) / 1000));
  const weekendEventLabel = isWeekend ? 'Market Reopen in' : 'Weekend Market Close in';
  const targetUtcTime = isWeekend ? 'Sunday 21:00 UTC' : 'Friday 22:00 UTC';
  const isMarketOpen = !isWeekend;

  const pad = (n: number) => n.toString().padStart(2, '0');
  const formatSec = (totalSec: number) => {
    const sec = Math.max(0, Math.floor(totalSec));
    const days = Math.floor(sec / 86400);
    const hours = Math.floor((sec % 86400) / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = Math.floor(sec % 60);
    if (days > 0) return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  };

  const rawSessionsConfig = [
    {
      name: 'London',
      city: 'London',
      country: 'United Kingdom',
      openUtc: 8,
      closeUtc: 16,
      volatilityMultiplier: 1.4,
      optimalPairs: ['EURUSD', 'GBPUSD', 'EURGBP'],
      bestStrategies: ['London Breakout', 'SMC Order Flow'],
      localTimezone: 'Europe/London',
      characteristic: 'High Volume & Tightest Spreads',
    },
    {
      name: 'New York',
      city: 'New York',
      country: 'United States',
      openUtc: 13,
      closeUtc: 22,
      volatilityMultiplier: 1.5,
      optimalPairs: ['EURUSD', 'USDJPY', 'USDCAD', 'XAUUSD'],
      bestStrategies: ['NY Open Momentum', 'Trend Continuation'],
      localTimezone: 'America/New_York',
      characteristic: 'Heavy Institutional Flow & Macro Data Catalysts',
    },
    {
      name: 'Tokyo',
      city: 'Tokyo',
      country: 'Japan',
      openUtc: 0,
      closeUtc: 9,
      volatilityMultiplier: 1.1,
      optimalPairs: ['USDJPY', 'EURJPY', 'AUDJPY'],
      bestStrategies: ['Tokyo Range Scalp', 'Mean Reversion'],
      localTimezone: 'Asia/Tokyo',
      characteristic: 'Controlled Ranges & JPY Liquidity',
    },
    {
      name: 'Sydney',
      city: 'Sydney',
      country: 'Australia',
      openUtc: 21,
      closeUtc: 6,
      volatilityMultiplier: 1.0,
      optimalPairs: ['AUDUSD', 'NZDUSD', 'AUDNZD'],
      bestStrategies: ['Asia-Pac Trend Accumulation'],
      localTimezone: 'Australia/Sydney',
      characteristic: 'Initial Market Open Liquidity & AUD/NZD Crosses',
    },
  ];

  let activeCount = 0;
  const activeNames: string[] = [];
  const processedSessions: MarketSessionInfo[] = [];

  let nextEventSession = {
    sessionName: 'London Session',
    action: 'OPENS' as 'OPENS' | 'CLOSES',
    secondsRemaining: Number.MAX_SAFE_INTEGER,
    formattedCountdown: '00:00:00',
    label: 'London Session Opens in',
    city: 'London',
  };

  for (const s of rawSessionsConfig) {
    const crossesMidnight = s.openUtc > s.closeUtc;
    const isOpen = isMarketOpen && (
      crossesMidnight
        ? (currentHourUTC >= s.openUtc || currentHourUTC < s.closeUtc)
        : (currentHourUTC >= s.openUtc && currentHourUTC < s.closeUtc)
    );

    const nextEv: 'OPENS' | 'CLOSES' = isOpen ? 'CLOSES' : 'OPENS';
    const boundaryMs = nextSessionBoundaryMs(s.openUtc, s.closeUtc, nowMs, isOpen);
    const secRem = Math.max(0, Math.floor((boundaryMs - nowMs) / 1000));

    if (isOpen) {
      activeCount++;
      activeNames.push(s.name);
    }

    const duration = crossesMidnight ? 24 - s.openUtc + s.closeUtc : s.closeUtc - s.openUtc;
    const progressPercent = isOpen
      ? Math.min(100, Math.max(0, Math.round(((duration * 3600 - secRem) / (duration * 3600)) * 100)))
      : 0;

    let status: 'OPEN' | 'CLOSED' | 'CLOSING SOON' | 'OPENING SOON' = isOpen ? 'OPEN' : 'CLOSED';
    if (isOpen && secRem < 3600) status = 'CLOSING SOON';
    if (!isOpen && secRem < 3600) status = 'OPENING SOON';

    let localTimeStr = `${pad(utcHour)}:${pad(utcMinute)}`;
    try {
      localTimeStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: s.localTimezone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(now);
    } catch {
      // fallback
    }

    processedSessions.push({
      ...s,
      isOpen,
      progressPercent,
      status,
      secondsRemaining: secRem,
      formattedCountdown: formatSec(secRem),
      nextEvent: nextEv,
      localTime: localTimeStr,
    });

    if (secRem < nextEventSession.secondsRemaining) {
      nextEventSession = {
        sessionName: `${s.name} Session`,
        action: nextEv,
        secondsRemaining: secRem,
        formattedCountdown: formatSec(secRem),
        label: `${s.name} Session ${nextEv === 'OPENS' ? 'Opens' : 'Closes'} in`,
        city: s.city,
      };
    }
  }

  const isLondonNewYorkOverlap = isMarketOpen && currentHourUTC >= 13 && currentHourUTC < 16;
  const isRollover = isMarketOpen && currentHourUTC >= 21 && currentHourUTC < 22;

  let activeSessionName = isWeekend ? 'Weekend Closed' : activeNames.length > 0 ? activeNames.join(' & ') + ' Session' : 'Global Off-Peak';
  if (isLondonNewYorkOverlap) {
    activeSessionName = 'London & New York Overlap';
  }

  let marketPhase: GlobalForexMarketStatus['marketPhase'] = 'MEDIUM_LIQUIDITY';
  let marketPhaseLabel = 'Active Institutional Market Phase';
  let totalMarketVolatilityScore = 65;

  if (isWeekend) {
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

  const worldCities = [
    { city: 'London', code: 'LON', timezone: 'Europe/London' },
    { city: 'New York', code: 'NYC', timezone: 'America/New_York' },
    { city: 'Tokyo', code: 'TYO', timezone: 'Asia/Tokyo' },
    { city: 'Sydney', code: 'SYD', timezone: 'Australia/Sydney' },
    { city: 'Frankfurt', code: 'FRA', timezone: 'Europe/Berlin' },
    { city: 'Singapore', code: 'SIN', timezone: 'Asia/Singapore' },
  ];

  const worldClocks = worldCities.map(wc => {
    let timeStr = `${pad(utcHour)}:${pad(utcMinute)}:${pad(utcSecond)}`;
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
    } catch {
      // fallback
    }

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
    isMarketOpen,
    statusText: isWeekend ? 'Weekend Closed' : isLondonNewYorkOverlap ? 'London & NY Overlap Active' : `${activeSessionName} Active`,
    utcTime: `${pad(utcHour)}:${pad(utcMinute)}:${pad(utcSecond)} UTC`,
    utcTimestamp: nowMs,
    isLondonNewYorkOverlap,
    activeSessionName,
    activeSessionsCount: activeCount,
    totalMarketVolatilityScore,
    marketPhase,
    marketPhaseLabel,
    weekendCountdown: {
      isWeekend,
      secondsRemaining: secondsToWeekendEvent,
      formattedTime: formatSec(secondsToWeekendEvent),
      eventLabel: weekendEventLabel,
      targetUtcTime,
    },
    nextSessionEvent: nextEventSession,
    sessions: processedSessions,
    worldClocks,
  };
}

export function calculateCurrencyStrengths(mode: DataMode = 'LIVE'): Record<string, number> {
  const quotes = marketDataProvider.getAllQuotes(mode);
  const strengths: Record<string, number> = {
    USD: 50,
    EUR: 50,
    GBP: 50,
    JPY: 50,
    AUD: 50,
    CAD: 50,
    BTC: 50,
    ETH: 50,
  };

  // Derive strength based on real change percentages
  for (const [sym, quote] of Object.entries(quotes)) {
    if (quote.feedStatus !== 'LIVE' && quote.feedStatus !== 'REFERENCE_DATA' && quote.feedStatus !== 'DEMO') continue;
    const delta = quote.change24hPercent || 0;

    if (sym === 'EURUSD') {
      strengths.EUR += delta * 5;
      strengths.USD -= delta * 5;
    } else if (sym === 'GBPUSD') {
      strengths.GBP += delta * 5;
      strengths.USD -= delta * 5;
    } else if (sym === 'USDJPY') {
      strengths.USD += delta * 5;
      strengths.JPY -= delta * 5;
    } else if (sym === 'AUDUSD') {
      strengths.AUD += delta * 5;
      strengths.USD -= delta * 5;
    } else if (sym === 'USDCAD') {
      strengths.USD += delta * 5;
      strengths.CAD -= delta * 5;
    } else if (sym === 'BTCUSD') {
      strengths.BTC += delta * 2;
    } else if (sym === 'ETHUSD') {
      strengths.ETH += delta * 2;
    }
  }

  // Clamp within 0-100
  for (const k of Object.keys(strengths)) {
    strengths[k] = Math.max(5, Math.min(95, Math.round(strengths[k])));
  }

  return strengths;
}
