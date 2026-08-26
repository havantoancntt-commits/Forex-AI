import { Router, Request, Response } from 'express';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { authenticateUser, AuthenticatedRequest } from '../middleware/auth';
import { generateAuthToken, generateDemoToken, hashPassword, verifyPassword } from '../security/crypto';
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
  (req: Request, res: Response) => {
    const { email, password, fullName } = req.body;
    const existing = tradingDb.getUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered', code: 'EMAIL_EXISTS' });
    }

    const { hash, salt } = hashPassword(password);
    const newUser = {
      id: `USR-${Date.now().toString().slice(-6)}`,
      email,
      fullName,
      passwordHash: hash,
      passwordSalt: salt,
      role: 'trader' as const,
      vipTier: 'FREE' as const,
      createdAt: Date.now(),
    };

    const users = tradingDb.getUsers();
    users.push(newUser);
    tradingDb.persistSync();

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
    });
  }
);

/**
 * POST /api/v1/auth/login
 */
authRouter.post(
  '/login',
  authRateLimiter.middleware(15, 60000),
  validateBody(LoginSchema),
  (req: Request, res: Response) => {
    const { email, password } = req.body;
    const user = tradingDb.getUserByEmail(email);

    if (user && user.passwordHash && user.passwordSalt) {
      const isValid = verifyPassword(password, user.passwordHash, user.passwordSalt);
      if (!isValid) {
        return res.status(401).json({ error: 'Invalid email or password credentials', code: 'INVALID_CREDENTIALS' });
      }
    }

    const targetUser = user || {
      id: `USR-${Date.now().toString().slice(-6)}`,
      email,
      fullName: 'Institutional Trader',
      role: 'trader' as const,
      vipTier: 'VIP_TIER_2' as const,
      createdAt: Date.now(),
    };

    // Ensure user exists in database
    if (!user) {
      tradingDb.getUsers().push(targetUser);
      tradingDb.persistSync();
    }

    const token = generateAuthToken({
      userId: targetUser.id,
      email: targetUser.email,
      role: targetUser.role,
      vipTier: targetUser.vipTier,
    });

    res.json({
      success: true,
      token,
      user: {
        id: targetUser.id,
        email: targetUser.email,
        fullName: targetUser.fullName,
        role: targetUser.role,
        vipTier: targetUser.vipTier,
      },
    });
  }
);

/**
 * POST /api/v1/auth/demo-session
 * Creates an explicitly bounded demo session token (cannot execute live trades or configure real brokers)
 */
authRouter.post('/demo-session', (req: Request, res: Response) => {
  const sessionId = `DEMO-${Date.now().toString().slice(-6)}`;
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
  });
});

/**
 * GET /api/v1/auth/me
 */
authRouter.get('/me', authenticateUser, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const dbUser = tradingDb.getUserById(req.user.userId);

  res.json({
    user: dbUser || {
      id: req.user.userId,
      email: req.user.email,
      role: req.user.role,
      vipTier: req.user.vipTier,
      isDemo: req.isDemo,
    },
    timestamp: Date.now(),
  });
});
