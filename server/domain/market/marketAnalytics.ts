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

export function calculateMarketSessions(now = new Date()): GlobalForexMarketStatus {
  const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon, ... 5 = Fri, 6 = Sat
  const utcHour = now.getUTCHours();
  const utcMinute = now.getUTCMinutes();
  const utcSecond = now.getUTCSeconds();
  const currentHourUTC = utcHour + utcMinute / 60 + utcSecond / 3600;

  // Forex is open from Sunday 21:00 UTC to Friday 22:00 UTC
  // Weekend is Friday 22:00 UTC to Sunday 21:00 UTC
  let isWeekend = false;
  let secondsToWeekendEvent = 0;
  let weekendEventLabel = 'Weekend Market Close in';
  let targetUtcTime = 'Friday 22:00 UTC';

  if (utcDay === 6) {
    // Saturday
    isWeekend = true;
    weekendEventLabel = 'Market Reopen in';
    targetUtcTime = 'Sunday 21:00 UTC';
    const secSatLeft = (24 - utcHour - 1) * 3600 + (60 - utcMinute - 1) * 60 + (60 - utcSecond);
    secondsToWeekendEvent = secSatLeft + 21 * 3600;
  } else if (utcDay === 0) {
    // Sunday
    if (utcHour < 21) {
      isWeekend = true;
      weekendEventLabel = 'Market Reopen in';
      targetUtcTime = 'Sunday 21:00 UTC';
      secondsToWeekendEvent = (21 - utcHour - 1) * 3600 + (60 - utcMinute - 1) * 60 + (60 - utcSecond);
    } else {
      isWeekend = false;
      weekendEventLabel = 'Weekend Market Close in';
      targetUtcTime = 'Friday 22:00 UTC';
      const secSundayLeft = (24 - utcHour - 1) * 3600 + (60 - utcMinute - 1) * 60 + (60 - utcSecond);
      secondsToWeekendEvent = secSundayLeft + (4 * 24 + 22) * 3600;
    }
  } else if (utcDay === 5) {
    // Friday
    if (utcHour >= 22) {
      isWeekend = true;
      weekendEventLabel = 'Market Reopen in';
      targetUtcTime = 'Sunday 21:00 UTC';
      const secFriLeft = (24 - utcHour - 1) * 3600 + (60 - utcMinute - 1) * 60 + (60 - utcSecond);
      secondsToWeekendEvent = secFriLeft + (24 + 21) * 3600;
    } else {
      isWeekend = false;
      weekendEventLabel = 'Weekend Market Close in';
      targetUtcTime = 'Friday 22:00 UTC';
      secondsToWeekendEvent = (22 - utcHour - 1) * 3600 + (60 - utcMinute - 1) * 60 + (60 - utcSecond);
    }
  } else {
    // Mon (1), Tue (2), Wed (3), Thu (4)
    isWeekend = false;
    weekendEventLabel = 'Weekend Market Close in';
    targetUtcTime = 'Friday 22:00 UTC';
    const daysUntilFriday = 5 - utcDay;
    const secTodayLeft = (24 - utcHour - 1) * 3600 + (60 - utcMinute - 1) * 60 + (60 - utcSecond);
    secondsToWeekendEvent = secTodayLeft + (daysUntilFriday - 1) * 86400 + 22 * 3600;
  }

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
    secondsRemaining: 86400,
    formattedCountdown: '00:00:00',
    label: 'London Session Opens in',
    city: 'London',
  };

  for (const s of rawSessionsConfig) {
    let isOpen = false;
    let secRem = 0;
    let nextEv: 'OPENS' | 'CLOSES' = 'OPENS';

    if (s.openUtc < s.closeUtc) {
      isOpen = currentHourUTC >= s.openUtc && currentHourUTC < s.closeUtc && isMarketOpen;
      if (isOpen) {
        nextEv = 'CLOSES';
        secRem = Math.floor((s.closeUtc - currentHourUTC) * 3600);
      } else {
        nextEv = 'OPENS';
        const hrUntil = currentHourUTC < s.openUtc ? s.openUtc - currentHourUTC : 24 - currentHourUTC + s.openUtc;
        secRem = Math.floor(hrUntil * 3600);
      }
    } else {
      // Crosses midnight (e.g. Sydney 21:00 -> 06:00)
      isOpen = (currentHourUTC >= s.openUtc || currentHourUTC < s.closeUtc) && isMarketOpen;
      if (isOpen) {
        nextEv = 'CLOSES';
        const hrUntil = currentHourUTC >= s.openUtc ? 24 - currentHourUTC + s.closeUtc : s.closeUtc - currentHourUTC;
        secRem = Math.floor(hrUntil * 3600);
      } else {
        nextEv = 'OPENS';
        secRem = Math.floor((s.openUtc - currentHourUTC) * 3600);
      }
    }

    if (isOpen) {
      activeCount++;
      activeNames.push(s.name);
    }

    const duration = s.openUtc < s.closeUtc ? s.closeUtc - s.openUtc : 24 - s.openUtc + s.closeUtc;
    const progressPercent = isOpen
      ? Math.min(100, Math.max(0, Math.round(((duration * 3600 - secRem) / (duration * 3600)) * 100)))
      : 0;

    let status: 'OPEN' | 'CLOSED' | 'CLOSING SOON' | 'OPENING SOON' = isOpen ? 'OPEN' : 'CLOSED';
    if (isOpen && secRem < 3600) status = 'CLOSING SOON';
    if (!isOpen && secRem < 3600) status = 'OPENING SOON';

    let localTimeStr = `${pad(utcHour)}:${pad(utcMinute)}`;
    try {
      localTimeStr = new Intl.DateTimeFormat('en-US', {
        timeZone: s.localTimezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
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
  const isRollover = currentHourUTC >= 21 && currentHourUTC < 22;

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
      timeStr = new Intl.DateTimeFormat('en-US', {
        timeZone: wc.timezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(now);

      dateStr = new Intl.DateTimeFormat('en-US', {
        timeZone: wc.timezone,
        month: 'short',
        day: 'numeric',
      }).format(now);

      const hourNum = parseInt(
        new Intl.DateTimeFormat('en-US', {
          timeZone: wc.timezone,
          hour: 'numeric',
          hour12: false,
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
    utcTimestamp: now.getTime(),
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
    if (quote.feedStatus !== 'LIVE' && quote.feedStatus !== 'DEMO') continue;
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
