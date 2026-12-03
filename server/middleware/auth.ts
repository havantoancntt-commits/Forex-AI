import { Request, Response, NextFunction } from 'express';
import { verifyAuthToken, UserTokenPayload } from '../security/crypto';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { userRepository } from '../infrastructure/database/repositories';

export interface AuthenticatedRequest extends Request {
  user?: UserTokenPayload;
  isDemo?: boolean;
}

/**
 * Strict Authentication Middleware:
 * Extracts and cryptographically validates Bearer token.
 * Rejects missing or invalid tokens with HTTP 401.
 * NEVER creates automatic guest accounts or spoofed VIP tiers.
 */
export function authenticateUser(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Unauthorized: Authentication token is required',
      code: 'AUTH_TOKEN_MISSING',
      status: 401,
    });
    return;
  }

  const token = authHeader.split(' ')[1];
  const payload = verifyAuthToken(token);

  if (!payload) {
    res.status(401).json({
      error: 'Unauthorized: Invalid or expired authentication token',
      code: 'AUTH_TOKEN_INVALID',
      status: 401,
    });
    return;
  }

  req.user = payload;
  req.isDemo = payload.role === 'demo_trader' || payload.isDemo === true;
  next();
}

/**
 * Enforce minimum RBAC role on sensitive routes
 */
export function requireRole(allowedRoles: Array<'trader' | 'analyst' | 'risk_manager' | 'admin' | 'demo_trader'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required', status: 401 });
      return;
    }

    if (!allowedRoles.includes(req.user.role as any)) {
      res.status(403).json({
        error: `Forbidden: Insufficient privileges. Required role in [${allowedRoles.join(', ')}], current role is '${req.user.role}'.`,
        code: 'FORBIDDEN_ROLE',
        status: 403,
      });
      return;
    }

    next();
  };
}

/**
 * Strict VIP Entitlement Enforcement:
 * Entitlement is ALWAYS resolved server-side from persistent database/subscription state.
 * JWT payload claims for vipTier are strictly IGNORED for entitlement validation.
 */
export function requireVipTier(minTier: 'FREE' | 'VIP_TIER_1' | 'VIP_TIER_2' | 'INSTITUTIONAL') {
  const TIER_RANKS: Record<string, number> = {
    FREE: 0,
    VIP_TIER_1: 1,
    VIP_TIER_2: 2,
    INSTITUTIONAL: 3,
  };

  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user || !req.user.userId) {
      res.status(401).json({ error: 'Authentication required for VIP verification', status: 401 });
      return;
    }

    // Query authoritative database record server-side (DO NOT TRUST JWT vipTier)
    let dbUser = null;
    try {
      dbUser = await userRepository.findById(req.user.userId);
    } catch {
      dbUser = tradingDb.getUserById(req.user.userId) || null;
    }

    const serverSideTier = dbUser?.vipTier || 'FREE';
    const isExpired = dbUser?.vipExpiresAt ? Date.now() > dbUser.vipExpiresAt : false;
    const effectiveTier = isExpired ? 'FREE' : serverSideTier;

    const currentRank = TIER_RANKS[effectiveTier] ?? 0;
    const requiredRank = TIER_RANKS[minTier] ?? 0;

    if (currentRank < requiredRank) {
      res.status(403).json({
        error: `VIP Access Required: Feature requires ${minTier} tier or higher. Current active server entitlement is ${effectiveTier}.`,
        code: 'VIP_ENTITLEMENT_REQUIRED',
        requiredTier: minTier,
        currentTier: effectiveTier,
        status: 403,
      });
      return;
    }

    next();
  };
}

/**
 * Guard against Demo Sessions accessing Live Trading, Payments, Broker Credentials, or Admin
 */
export function requireNonDemo(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (req.isDemo || req.user?.role === 'demo_trader') {
    res.status(403).json({
      error: 'Action Forbidden for Demo Session: Demo accounts are restricted from Live Execution, Broker Configuration, Payments, and Admin functions.',
      code: 'DEMO_USER_RESTRICTED',
      status: 403,
    });
    return;
  }
  next();
}

/**
 * IDOR Protection: Ensure user can only query/modify their own resource
 */
export function enforceUserOwnership(paramName: string = 'userId') {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required', status: 401 });
      return;
    }

    const targetUserId = req.params[paramName] || req.body[paramName] || req.query[paramName];
    if (req.user.role === 'admin') {
      return next(); // Admin override
    }

    if (targetUserId && targetUserId !== req.user.userId) {
      res.status(403).json({
        error: 'Forbidden: Access denied to resources owned by another user (IDOR Protection)',
        code: 'IDOR_PROTECTION_VIOLATION',
        status: 403,
      });
      return;
    }

    next();
  };
}

/**
 * Optional Authentication Middleware:
 * If Authorization header is provided with valid token, attaches user payload to req.user.
 * If not provided or invalid, continues without throwing error.
 */
export function optionalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    const payload = verifyAuthToken(token);
    if (payload) {
      req.user = payload;
      req.isDemo = payload.role === 'demo_trader' || payload.isDemo === true;
    }
  }
  next();
}
