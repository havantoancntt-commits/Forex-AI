export interface EconomicEvent {
  id: string;
  title: string;
  event: string;
  currency: string;
  country: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  timestamp: number; // UTC timestamp ms
  time: string;
  minutesUntil: number;
  status: 'UPCOMING' | 'RELEASED' | 'IN_BLACKOUT';
  forecast?: string;
  previous?: string;
  actual?: string;
  source: string;
}

export class EconomicCalendarService {
  private events: EconomicEvent[] = [];
  private lastFetchMs = 0;
  private refreshTimer: NodeJS.Timeout | null = null;
  private isLiveLoaded = false;

  constructor() {
    if (process.env.VITEST) {
      this.seedTestCalendar();
    } else {
      this.startLiveCalendarSync();
    }
  }

  private seedTestCalendar() {
    const now = Date.now();
    this.events = [
      {
        id: 'NEWS-USD-CPI',
        title: 'US Core CPI (MoM / YoY)',
        event: 'US Core CPI (MoM / YoY)',
        currency: 'USD',
        country: 'US',
        impact: 'HIGH',
        timestamp: now + 3600000 * 24,
        time: new Date(now + 3600000 * 24).toISOString().slice(11, 16) + ' UTC',
        minutesUntil: 1440,
        status: 'UPCOMING',
        forecast: '0.3%',
        previous: '0.3%',
        source: 'Test Fixture',
      },
    ];
  }

  private startLiveCalendarSync() {
    this.fetchLiveCalendar().catch(() => {});
    this.refreshTimer = setInterval(() => {
      this.fetchLiveCalendar().catch(() => {});
    }, 15 * 60 * 1000);
    this.refreshTimer.unref?.();
  }

  public async fetchLiveCalendar(): Promise<void> {
    try {
      const res = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.json', {
        headers: { 'User-Agent': 'ForexAI-InstitutionalEngine/3.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return;

      const raw = await res.json();
      if (!Array.isArray(raw)) return;

      const now = Date.now();
      const parsed: EconomicEvent[] = [];

      for (let i = 0; i < raw.length; i++) {
        const item = raw[i];
        const ts = Date.parse(item?.date);
        if (!item?.title || isNaN(ts)) continue;

        const rawImpact = String(item.impact || 'Low').toUpperCase();
        const impact: 'HIGH' | 'MEDIUM' | 'LOW' =
          rawImpact === 'HIGH' ? 'HIGH' : rawImpact === 'MEDIUM' ? 'MEDIUM' : 'LOW';
        const ccy = String(item.country || 'USD').toUpperCase().slice(0, 3);
        const minsUntil = Math.round((ts - now) / 60000);
        const utcDate = new Date(ts);
        const hh = String(utcDate.getUTCHours()).padStart(2, '0');
        const mm = String(utcDate.getUTCMinutes()).padStart(2, '0');
        const mon = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
        const day = String(utcDate.getUTCDate()).padStart(2, '0');

        const status: 'UPCOMING' | 'RELEASED' | 'IN_BLACKOUT' =
          Math.abs(minsUntil) <= 15 && impact === 'HIGH'
            ? 'IN_BLACKOUT'
            : minsUntil < 0
            ? 'RELEASED'
            : 'UPCOMING';

        parsed.push({
          id: `FF-${ccy}-${ts}-${i}`,
          title: String(item.title),
          event: String(item.title),
          currency: ccy,
          country: ccy,
          impact,
          timestamp: ts,
          time: `${mon}/${day} ${hh}:${mm} UTC`,
          minutesUntil: minsUntil,
          status,
          forecast: item.forecast ? String(item.forecast) : '-',
          previous: item.previous ? String(item.previous) : '-',
          actual: item.actual ? String(item.actual) : undefined,
          source: 'ForexFactory Real Calendar',
        });
      }

      if (parsed.length > 0) {
        parsed.sort((a, b) => a.timestamp - b.timestamp);
        this.events = parsed;
        this.lastFetchMs = now;
        this.isLiveLoaded = true;
      }
    } catch {
      // Never fabricate fake calendar dates if upstream fails
    }
  }

  public getAllEvents(): EconomicEvent[] {
    const now = Date.now();
    return this.events.map(ev => {
      const minsUntil = Math.round((ev.timestamp - now) / 60000);
      const status: 'UPCOMING' | 'RELEASED' | 'IN_BLACKOUT' =
        Math.abs(minsUntil) <= 15 && ev.impact === 'HIGH'
          ? 'IN_BLACKOUT'
          : minsUntil < 0
          ? 'RELEASED'
          : 'UPCOMING';
      return {
        ...ev,
        minutesUntil: minsUntil,
        status,
      };
    });
  }

  public getUpcomingEvents(hoursAhead: number = 48): EconomicEvent[] {
    const now = Date.now();
    const target = now + hoursAhead * 3600000;
    return this.getAllEvents().filter(e => e.timestamp >= now - 3600000 * 6 && e.timestamp <= target);
  }

  public getCalendarStatus() {
    return {
      isLiveLoaded: this.isLiveLoaded,
      lastFetchMs: this.lastFetchMs,
      totalEvents: this.events.length,
    };
  }

  /**
   * Check if a symbol is in high-impact news blackout window
   */
  public isUnderNewsBlackout(
    symbol: string,
    blackoutMinutes: number = 15
  ): { isBlackout: boolean; event?: EconomicEvent; minutesUntil?: number } {
    const now = Date.now();
    const blackoutMs = blackoutMinutes * 60 * 1000;

    const baseCurrency = symbol.slice(0, 3);
    const quoteCurrency = symbol.slice(3, 6);

    for (const ev of this.events) {
      if (ev.impact === 'HIGH' && (ev.currency === baseCurrency || ev.currency === quoteCurrency)) {
        const timeDiff = ev.timestamp - now;
        if (Math.abs(timeDiff) <= blackoutMs) {
          return {
            isBlackout: true,
            event: ev,
            minutesUntil: Math.round(timeDiff / 60000),
          };
        }
      }
    }

    return { isBlackout: false };
  }
}

export const economicCalendarService = new EconomicCalendarService();
