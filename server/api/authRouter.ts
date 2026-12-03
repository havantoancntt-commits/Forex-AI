import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { userRepository } from '../infrastructure/database/repositories';
import { authenticateUser, AuthenticatedRequest } from '../middleware/auth';
import { generateAuthToken, generateDemoToken, hashPassword, verifyPassword, revokeToken } from '../security/crypto';
import { LoginSchema, RegisterSchema, validateBody } from '../security/validation';
import { authRateLimiter } from '../security/rateLimiter';

export const authRouter = Router();

/**
 * POST /api/v1/auth/register
 */
authRouter.post(
  '/register',
  authRateLimiter.middleware(10, 60000),
  validateBody(RegisterSchema),
  async (req: Request, res: Response) => {
    const requestId = (req as any).id || `req_${crypto.randomUUID()}`;
    const { email, password, fullName } = req.body;
    try {
      const existing = await userRepository.findByEmail(email);
      if (existing) {
        return res.status(409).json({
          error: 'Email already registered',
          code: 'EMAIL_EXISTS',
          requestId,
          timestamp: Date.now(),
        });
      }

      const { hash, salt } = hashPassword(password);
      const newUserId = crypto.randomUUID();
      const newUser = await userRepository.createUser({
        id: newUserId,
        email,
        fullName,
        passwordHash: hash,
        passwordSalt: salt,
        role: 'trader',
        vipTier: 'FREE',
      });

      const token = generateAuthToken({
        userId: newUser.id,
        email: newUser.email,
        role: newUser.role,
        vipTier: newUser.vipTier,
      });

      res.json({
        success: true,
        token,
        user: { id: newUser.id, email: newUser.email, fullName: newUser.fullName, role: newUser.role, vipTier: newUser.vipTier },
        requestId,
        timestamp: Date.now(),
      });
    } catch (err: any) {
      console.error(`[AuthRouter] [${requestId}] Registration error:`, err);
      const isDbDown = typeof err?.message === 'string' && err.message.includes('DATABASE_UNAVAILABLE');
      res.status(isDbDown ? 503 : 500).json({
        error: isDbDown
          ? 'Database service unavailable. Registration cannot complete.'
          : 'Registration failed due to an internal error. Please try again.',
        code: isDbDown ? 'DATABASE_UNAVAILABLE' : 'REGISTRATION_ERROR',
        requestId,
        timestamp: Date.now(),
      });
    }
  }
);

/**
 * POST /api/v1/auth/login
 */
authRouter.post(
  '/login',
  authRateLimiter.middleware(15, 60000),
  validateBody(LoginSchema),
  async (req: Request, res: Response) => {
    const requestId = (req as any).id || `req_${crypto.randomUUID()}`;
    const { email, password } = req.body;
    try {
      const user = await userRepository.findByEmail(email);

      // Protect against timing side-channels and user enumeration
      if (!user || !user.passwordHash) {
        // Dummy verification to ensure consistent timing
        verifyPassword(password, '0'.repeat(128), '0'.repeat(64));
        return res.status(401).json({
          error: 'Invalid email or password credentials',
          code: 'INVALID_CREDENTIALS',
          requestId,
          timestamp: Date.now(),
        });
      }

      const isValid = user.passwordSalt
        ? verifyPassword(password, user.passwordHash, user.passwordSalt)
        : verifyPassword(password, user.passwordHash, '');

      if (!isValid) {
        return res.status(401).json({
          error: 'Invalid email or password credentials',
          code: 'INVALID_CREDENTIALS',
          requestId,
          timestamp: Date.now(),
        });
      }

      const token = generateAuthToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        vipTier: user.vipTier,
      });

      res.json({
        success: true,
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          vipTier: user.vipTier,
        },
        requestId,
        timestamp: Date.now(),
      });
    } catch (err: any) {
      console.error(`[AuthRouter] [${requestId}] Login error:`, err);
      res.status(500).json({
        error: 'Authentication service temporarily unavailable.',
        code: 'AUTH_ERROR',
        requestId,
        timestamp: Date.now(),
      });
    }
  }
);

/**
 * POST /api/v1/auth/demo-session
 * Creates an explicitly bounded demo session token (cannot execute live trades or configure real brokers)
 */
authRouter.post('/demo-session', authRateLimiter.middleware(20, 60000), (req: Request, res: Response) => {
  const requestId = (req as any).id || `req_${crypto.randomUUID()}`;
  const rawSessionId = req.body?.sessionId;
  
  // Validate sessionId format if provided; otherwise generate secure server-side ID
  let sessionId = `usr_demo_${crypto.randomUUID()}`;
  if (typeof rawSessionId === 'string' && /^[a-zA-Z0-9_\-]{8,64}$/.test(rawSessionId)) {
    sessionId = rawSessionId.startsWith('usr_demo_') ? rawSessionId : `usr_demo_${rawSessionId}`;
  }

  const token = generateDemoToken(sessionId);

  res.json({
    success: true,
    token,
    user: {
      id: sessionId,
      email: `${sessionId.toLowerCase()}@demo.sandbox`,
      fullName: 'Demo Sandbox Trader',
      role: 'demo_trader',
      vipTier: 'FREE',
      isDemo: true,
    },
    message: 'Demo session initialized. Restricted to paper trading & simulation environments.',
    requestId,
    timestamp: Date.now(),
  });
});

/**
 * POST /api/v1/auth/logout
 * Blacklists the current session token JTI persistently
 */
authRouter.post('/logout', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  const requestId = (req as any).id || `req_${crypto.randomUUID()}`;
  if (req.user?.jti) {
    const expiresAt = req.user.exp ? req.user.exp * 1000 : Date.now() + 86400000 * 7;
    revokeToken(req.user.jti, req.user.userId, expiresAt, 'User logged out');
  }

  res.json({
    success: true,
    message: 'Session successfully revoked and logged out.',
    requestId,
    timestamp: Date.now(),
  });
});

/**
 * GET /api/v1/auth/me
 */
authRouter.get('/me', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  const requestId = (req as any).id || `req_${crypto.randomUUID()}`;
  if (!req.user) return res.status(401).json({ error: 'Not authenticated', requestId });
  const dbUser = await userRepository.findById(req.user.userId);

  res.json({
    user: dbUser || {
      id: req.user.userId,
      email: req.user.email,
      role: req.user.role,
      vipTier: req.user.vipTier,
      isDemo: req.isDemo,
    },
    requestId,
    timestamp: Date.now(),
  });
});
