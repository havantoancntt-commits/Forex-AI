import { AccountSummary, RiskSettings, Position, JournalEntry, DataBackupSnapshot, BackupStatus } from '../types/trading';
import { UserProfile, PaymentTransaction } from '../context/AuthAndPaymentContext';

export interface FullBackupPayload {
  version: string;
  exportedAt: string;
  checksum: string;
  user: UserProfile | null;
  account: AccountSummary;
  riskSettings: RiskSettings;
  positions: Position[];
  journalLogs: JournalEntry[];
  transactions: PaymentTransaction[];
  customStrategies?: any[];
  preferences: {
    language: string;
    theme: string;
    audioAlertsEnabled: boolean;
    activeTab: string;
    executionMode: string;
  };
}

// Compute simple, robust fast checksum for payload integrity verification
export function calculateChecksum(dataStr: string): string {
  let hash = 0;
  for (let i = 0; i < dataStr.length; i++) {
    const char = dataStr.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `QC-SEC-${hex}-${dataStr.length}`;
}

// Local Storage Keys
export const STORAGE_KEYS = {
  USER: 'forexai_current_user',
  TERMS: 'forexai_terms_accepted',
  TRANSACTIONS: 'forexai_user_transactions',
  POSITIONS: 'forexai_active_positions',
  CLOSED_POSITIONS: 'forexai_closed_positions',
  JOURNAL: 'forexai_journal_entries',
  RISK_SETTINGS: 'forexai_risk_settings',
  ACCOUNT: 'forexai_account_summary',
  CUSTOM_STRATEGIES: 'forexai_custom_strategies',
  LOCAL_SNAPSHOTS: 'forexai_local_snapshots_vault',
  EMERGENCY_VAULT: 'forexai_emergency_vault_permanent',
  LAST_CLOUD_SYNC: 'forexai_last_cloud_sync_time',
  LANG: 'forex_ai_lang',
  THEME: 'forex_ai_theme',
};

// Save to Emergency Permanent Vault (Redundant L2)
export function saveToEmergencyVault(payload: FullBackupPayload): void {
  if (typeof window === 'undefined') return;
  try {
    const json = JSON.stringify(payload);
    localStorage.setItem(STORAGE_KEYS.EMERGENCY_VAULT, json);
  } catch (e) {
    console.warn('Emergency local vault write warning:', e);
  }
}

// Load from Emergency Permanent Vault
export function loadFromEmergencyVault(): FullBackupPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.EMERGENCY_VAULT);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Calculate Local Storage Usage in KB
export function getStorageUsageKb(): number {
  if (typeof window === 'undefined') return 0;
  try {
    let totalLength = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('forex')) {
        const val = localStorage.getItem(key) || '';
        totalLength += key.length + val.length;
      }
    }
    return Math.round((totalLength * 2) / 1024); // UTF-16 bytes to KB
  } catch {
    return 12;
  }
}

// Trigger File Download in Browser
export function downloadJsonFile(filename: string, data: any): void {
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Trigger CSV Download for Trade Tax & Audit Reporting
export function downloadJournalCsv(journalLogs: JournalEntry[]): void {
  if (!journalLogs || journalLogs.length === 0) return;

  const headers = [
    'Trade ID',
    'Position ID',
    'Symbol',
    'Direction',
    'Lots',
    'Entry Price',
    'Exit Price',
    'Open Time (UTC)',
    'Close Time (UTC)',
    'PnL ($)',
    'PnL (Pips)',
    'PnL (%)',
    'R-Multiple',
    'Strategy',
    'Market Regime',
    'AI Score',
    'AI Reasoning',
    'Tags',
  ];

  const rows = journalLogs.map(item => [
    `"${item.id}"`,
    `"${item.positionId}"`,
    `"${item.symbol}"`,
    `"${item.type}"`,
    item.lots,
    item.entryPrice,
    item.exitPrice,
    `"${new Date(item.openTime).toISOString()}"`,
    `"${new Date(item.closeTime).toISOString()}"`,
    item.pnl.toFixed(2),
    item.pnlPips.toFixed(1),
    item.pnlPercent.toFixed(2),
    item.rMultiple.toFixed(2),
    `"${item.strategyName.replace(/"/g, '""')}"`,
    `"${item.marketRegime}"`,
    item.aiTradeScore,
    `"${item.aiReasoning.replace(/"/g, '""')}"`,
    `"${(item.mistakeTags || []).join(', ')}"`,
  ]);

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `ForexAI_Institutional_Journal_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
