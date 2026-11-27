import { EventEmitter } from 'events';

export type OrderState =
  | 'CREATED'
  | 'VALIDATING'
  | 'RISK_CHECK'
  | 'SUBMITTING'
  | 'SUBMITTED'
  | 'ACKNOWLEDGED'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'CANCEL_REQUESTED'
  | 'CANCEL_PENDING'
  | 'CANCELLED'
  | 'REJECTED'
  | 'CLOSING'
  | 'CLOSED'
  | 'EXPIRED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'PENDING_RECONCILIATION';

export interface OrderStateTransition {
  fromState: OrderState;
  toState: OrderState;
  timestamp: number;
  actor: string;
  reason?: string;
  metadata?: Record<string, any>;
}

export const VALID_TRANSITIONS: Record<OrderState, OrderState[]> = {
  CREATED: ['VALIDATING', 'REJECTED', 'FAILED'],
  VALIDATING: ['RISK_CHECK', 'REJECTED', 'FAILED'],
  RISK_CHECK: ['SUBMITTING', 'REJECTED', 'FAILED'],
  SUBMITTING: ['SUBMITTED', 'ACKNOWLEDGED', 'FILLED', 'REJECTED', 'FAILED', 'UNKNOWN', 'PENDING_RECONCILIATION'],
  SUBMITTED: ['ACKNOWLEDGED', 'PARTIALLY_FILLED', 'FILLED', 'CANCEL_REQUESTED', 'CANCEL_PENDING', 'CANCELLED', 'EXPIRED', 'REJECTED', 'FAILED', 'UNKNOWN', 'PENDING_RECONCILIATION'],
  ACKNOWLEDGED: ['PARTIALLY_FILLED', 'FILLED', 'CANCEL_REQUESTED', 'CANCEL_PENDING', 'CANCELLED', 'EXPIRED', 'FAILED', 'UNKNOWN', 'PENDING_RECONCILIATION'],
  PARTIALLY_FILLED: ['PARTIALLY_FILLED', 'FILLED', 'CLOSING', 'CANCEL_REQUESTED', 'CANCEL_PENDING', 'CANCELLED', 'CLOSED', 'UNKNOWN', 'PENDING_RECONCILIATION'],
  FILLED: ['CLOSING', 'CLOSED'],
  CANCEL_REQUESTED: ['CANCEL_PENDING', 'CANCELLED', 'FILLED', 'PARTIALLY_FILLED', 'FAILED'],
  CANCEL_PENDING: ['CANCELLED', 'FILLED', 'PARTIALLY_FILLED', 'FAILED'],
  CLOSING: ['CLOSED', 'PARTIALLY_FILLED', 'FAILED'],
  UNKNOWN: ['PENDING_RECONCILIATION', 'ACKNOWLEDGED', 'FILLED', 'PARTIALLY_FILLED', 'CANCELLED', 'REJECTED', 'FAILED', 'CLOSED'],
  PENDING_RECONCILIATION: ['ACKNOWLEDGED', 'FILLED', 'PARTIALLY_FILLED', 'CANCELLED', 'REJECTED', 'FAILED', 'CLOSED'],
  // Terminal states (no transitions allowed out of terminal states)
  CANCELLED: [],
  REJECTED: [],
  EXPIRED: [],
  CLOSED: [],
  FAILED: [],
};

export class OrderStateMachine {
  public static canTransition(from: OrderState, to: OrderState): boolean {
    const allowed = VALID_TRANSITIONS[from];
    return Array.isArray(allowed) && allowed.includes(to);
  }

  public static validateTransition(
    from: OrderState,
    to: OrderState,
    actor: string = 'SYSTEM',
    reason?: string,
    metadata?: Record<string, any>
  ): OrderStateTransition {
    if (!this.canTransition(from, to)) {
      throw new Error(
        `INVALID_STATE_TRANSITION: Cannot transition order from state '${from}' to '${to}'. Allowed transitions from '${from}' are: [${(VALID_TRANSITIONS[from] || []).join(', ')}].`
      );
    }

    return {
      fromState: from,
      toState: to,
      timestamp: Date.now(),
      actor,
      reason,
      metadata,
    };
  }

  public static isTerminal(state: OrderState): boolean {
    return VALID_TRANSITIONS[state]?.length === 0;
  }
}
