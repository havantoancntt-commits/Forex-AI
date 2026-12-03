export type RecoveryReason =
  | 'visibility'
  | 'focus'
  | 'online'
  | 'pageshow'
  | 'network_change'
  | 'manual'
  | 'ws_recover';

export interface RecoveryEventInfo {
  reason: RecoveryReason;
  startedAt: number;
  completedAt: number;
  durationMs: number;
  outcome: 'SUCCESS' | 'SKIPPED_COOLDOWN' | 'SKIPPED_OFFLINE' | 'COALESCED' | 'ERROR';
  error?: string;
}

export interface RecoveryCoordinatorState {
  isRecovering: boolean;
  recoveryCount: number;
  coalescedCount: number;
  skippedCooldownCount: number;
  lastRecoveryAt: number;
  lastRecoveryEvent: RecoveryEventInfo | null;
}

export interface RecoveryCoordinatorOptions {
  cooldownMs?: number;
  coalesceWindowMs?: number;
  isOnline?: () => boolean;
}

/**
 * Centralized PWA / Foreground / Network Recovery Coordinator
 * Enforces single-flight execution, lifecycle event coalescing (focus/visibilitychange/pageshow/online),
 * configurable cooldown, and deduplicated state telemetry.
 */
export class RecoveryCoordinator {
  private cooldownMs: number;
  private coalesceWindowMs: number;
  private isOnlineCheck: () => boolean;
  private activePromise: Promise<RecoveryEventInfo> | null = null;
  private pendingCoalesceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingCoalescePromise: Promise<RecoveryEventInfo> | null = null;
  private pendingResolve: ((ev: RecoveryEventInfo) => void) | null = null;
  private latestCoalescedReason: RecoveryReason = 'visibility';
  private executor: ((reason: RecoveryReason) => Promise<void>) | null = null;

  private state: RecoveryCoordinatorState = {
    isRecovering: false,
    recoveryCount: 0,
    coalescedCount: 0,
    skippedCooldownCount: 0,
    lastRecoveryAt: 0,
    lastRecoveryEvent: null,
  };

  constructor(options: RecoveryCoordinatorOptions = {}) {
    this.cooldownMs = options.cooldownMs ?? 2500;
    this.coalesceWindowMs = options.coalesceWindowMs ?? 180;
    this.isOnlineCheck =
      options.isOnline ??
      (() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true));
  }

  public setExecutor(fn: (reason: RecoveryReason) => Promise<void>) {
    this.executor = fn;
  }

  public getState(): RecoveryCoordinatorState {
    return {
      ...this.state,
      lastRecoveryEvent: this.state.lastRecoveryEvent ? { ...this.state.lastRecoveryEvent } : null,
    };
  }

  public trigger(
    reason: RecoveryReason,
    options?: { bypassCooldown?: boolean; immediate?: boolean }
  ): Promise<RecoveryEventInfo> {
    const now = Date.now();

    if (!this.isOnlineCheck()) {
      const ev: RecoveryEventInfo = {
        reason,
        startedAt: now,
        completedAt: now,
        durationMs: 0,
        outcome: 'SKIPPED_OFFLINE',
      };
      this.state.lastRecoveryEvent = ev;
      return Promise.resolve(ev);
    }

    // Join in-flight recovery (single-flight guarantee)
    if (this.activePromise) {
      this.state.coalescedCount += 1;
      return this.activePromise;
    }

    // Cooldown guard (unless manual bypass with >400ms since last run)
    const elapsed = now - this.state.lastRecoveryAt;
    const minWindow = options?.bypassCooldown ? 400 : this.cooldownMs;
    if (this.state.lastRecoveryAt > 0 && elapsed < minWindow) {
      this.state.skippedCooldownCount += 1;
      const ev: RecoveryEventInfo = {
        reason,
        startedAt: now,
        completedAt: now,
        durationMs: 0,
        outcome: 'SKIPPED_COOLDOWN',
      };
      this.state.lastRecoveryEvent = ev;
      return Promise.resolve(ev);
    }

    if (options?.immediate || this.coalesceWindowMs <= 0) {
      return this.runRecovery(reason);
    }

    // Coalesce rapid-fire Android/browser events (visibilitychange + focus + pageshow)
    this.latestCoalescedReason = reason;
    if (this.pendingCoalescePromise) {
      this.state.coalescedCount += 1;
      return this.pendingCoalescePromise;
    }

    this.pendingCoalescePromise = new Promise<RecoveryEventInfo>(resolve => {
      this.pendingResolve = resolve;
      this.pendingCoalesceTimer = setTimeout(() => {
        const chosenReason = this.latestCoalescedReason;
        const done = this.pendingResolve;
        this.pendingCoalesceTimer = null;
        this.pendingCoalescePromise = null;
        this.pendingResolve = null;

        this.runRecovery(chosenReason).then(res => {
          done?.(res);
        });
      }, this.coalesceWindowMs);
    });

    return this.pendingCoalescePromise;
  }

  private async runRecovery(reason: RecoveryReason): Promise<RecoveryEventInfo> {
    if (this.activePromise) {
      this.state.coalescedCount += 1;
      return this.activePromise;
    }

    const startedAt = Date.now();
    this.state.isRecovering = true;

    this.activePromise = (async () => {
      try {
        if (this.executor) {
          await this.executor(reason);
        }
        const completedAt = Date.now();
        this.state.recoveryCount += 1;
        this.state.lastRecoveryAt = completedAt;
        const ev: RecoveryEventInfo = {
          reason,
          startedAt,
          completedAt,
          durationMs: completedAt - startedAt,
          outcome: 'SUCCESS',
        };
        this.state.lastRecoveryEvent = ev;
        return ev;
      } catch (err: any) {
        const completedAt = Date.now();
        this.state.lastRecoveryAt = completedAt;
        const ev: RecoveryEventInfo = {
          reason,
          startedAt,
          completedAt,
          durationMs: completedAt - startedAt,
          outcome: 'ERROR',
          error: err?.message || 'Recovery failed',
        };
        this.state.lastRecoveryEvent = ev;
        return ev;
      } finally {
        this.state.isRecovering = false;
        this.activePromise = null;
      }
    })();

    return this.activePromise;
  }

  public dispose() {
    if (this.pendingCoalesceTimer) {
      clearTimeout(this.pendingCoalesceTimer);
      this.pendingCoalesceTimer = null;
    }
    this.pendingCoalescePromise = null;
    this.pendingResolve = null;
  }
}

export const pwaRecoveryCoordinator = new RecoveryCoordinator();
