import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { tradingDb } from '../infrastructure/database/tradingDb';
import { userRepository } from '../infrastructure/database/repositories';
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
  async (req: Request, res: Response) => {
    const { email, password, fullName } = req.body;
    try {
      const existing = await userRepository.findByEmail(email);
      if (existing) {
        return res.status(409).json({ error: 'Email already registered', code: 'EMAIL_EXISTS' });
      }

      const { hash, salt } = hashPassword(password);
      const newUserId = `usr_${crypto.randomUUID()}`;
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
      });
    } catch (err: any) {
      console.error('[AuthRouter] Registration error:', err);
      res.status(500).json({ error: err.message || 'Registration failed', code: 'REGISTRATION_ERROR' });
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
    const { email, password } = req.body;
    try {
      const user = await userRepository.findByEmail(email);

      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password credentials', code: 'INVALID_CREDENTIALS' });
      }

      if (!user.passwordHash) {
        return res.status(401).json({ error: 'Account has no password configured. Please register or reset password.', code: 'INVALID_CREDENTIALS' });
      }

      // Check password: if salt exists, verify with salt; otherwise standard check
      const isValid = user.passwordSalt
        ? verifyPassword(password, user.passwordHash, user.passwordSalt)
        : verifyPassword(password, user.passwordHash, '');
      if (!isValid) {
        return res.status(401).json({ error: 'Invalid email or password credentials', code: 'INVALID_CREDENTIALS' });
      }

      const targetUser = user;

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
    } catch (err: any) {
      console.error('[AuthRouter] Login error:', err);
      res.status(500).json({ error: err.message || 'Authentication service error', code: 'AUTH_ERROR' });
    }
  }
);

/**
 * POST /api/v1/auth/demo-session
 * Creates an explicitly bounded demo session token (cannot execute live trades or configure real brokers)
 */
authRouter.post('/demo-session', (req: Request, res: Response) => {
  const sessionId = req.body?.sessionId || `demo_${crypto.randomUUID()}`;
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
authRouter.get('/me', authenticateUser, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
  const dbUser = await userRepository.findById(req.user.userId);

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
