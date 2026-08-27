export interface EconomicEvent {
  id: string;
  title: string;
  currency: string;
  country: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  timestamp: number; // UTC timestamp ms
  forecast?: string;
  previous?: string;
  actual?: string;
  source: string;
}

export class EconomicCalendarService {
  private events: EconomicEvent[] = [];

  constructor() {
    this.seedInstitutionalCalendar();
  }

  private seedInstitutionalCalendar() {
    const now = Date.now();
    this.events = [
      {
        id: 'NEWS-USD-CPI',
        title: 'US Core CPI (MoM / YoY)',
        currency: 'USD',
        country: 'US',
        impact: 'HIGH',
        timestamp: now + 3600000 * 24, // In 24h
        forecast: '0.3%',
        previous: '0.3%',
        source: 'Bureau of Labor Statistics',
      },
      {
        id: 'NEWS-USD-FOMC',
        title: 'Federal Reserve Interest Rate Decision & Statement',
        currency: 'USD',
        country: 'US',
        impact: 'HIGH',
        timestamp: now + 3600000 * 72,
        forecast: '5.25%',
        previous: '5.50%',
        source: 'Federal Reserve Board',
      },
      {
        id: 'NEWS-EUR-ECB',
        title: 'ECB Monetary Policy Decision',
        currency: 'EUR',
        country: 'EU',
        impact: 'HIGH',
        timestamp: now + 3600000 * 48,
        forecast: '3.75%',
        previous: '4.00%',
        source: 'European Central Bank',
      },
      {
        id: 'NEWS-USD-NFP',
        title: 'Non-Farm Employment Change & Unemployment Rate',
        currency: 'USD',
        country: 'US',
        impact: 'HIGH',
        timestamp: now + 3600000 * 120,
        forecast: '175K',
        previous: '206K',
        source: 'US Dept of Labor',
      },
    ];
  }

  public getUpcomingEvents(hoursAhead: number = 48): EconomicEvent[] {
    const now = Date.now();
    const target = now + hoursAhead * 3600000;
    return this.events.filter(e => e.timestamp >= now && e.timestamp <= target);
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
        // Event within blackout window (before or after)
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
