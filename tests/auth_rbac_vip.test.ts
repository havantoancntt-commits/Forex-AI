import { describe, it, expect } from 'vitest';
import { generateAuthToken, generateDemoToken, verifyAuthToken } from '../server/security/crypto';
import { authenticateUser, requireRole, requireVipTier, requireNonDemo, enforceUserOwnership } from '../server/middleware/auth';
import { tradingDb } from '../server/infrastructure/database/tradingDb';

describe('Auth, RBAC, VIP Entitlement & IDOR Protection', () => {
  it('should reject requests without Bearer token with 401 (NO GUEST CREATION)', () => {
    let statusCode = 0;
    let jsonBody: any = null;
    let nextCalled = false;

    const req: any = { headers: {} };
    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return {
          json: (data: any) => {
            jsonBody = data;
          },
        };
      },
    };
    const next = () => {
      nextCalled = true;
    };

    authenticateUser(req, res, next);

    expect(statusCode).toBe(401);
    expect(jsonBody?.code).toBe('AUTH_TOKEN_MISSING');
    expect(nextCalled).toBe(false);
    expect(req.user).toBeUndefined();
  });

  it('should reject invalid or expired tokens with 401', () => {
    let statusCode = 0;
    let jsonBody: any = null;

    const req: any = { headers: { authorization: 'Bearer invalid.tampered.token' } };
    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return {
          json: (data: any) => {
            jsonBody = data;
          },
        };
      },
    };

    authenticateUser(req, res, () => {});

    expect(statusCode).toBe(401);
    expect(jsonBody?.code).toBe('AUTH_TOKEN_INVALID');
  });

  it('should accept valid token and populate authenticated user', () => {
    const token = generateAuthToken({
      userId: 'USR-REAL-100',
      email: 'quant@forexai.com',
      role: 'trader',
      vipTier: 'FREE',
    });

    let nextCalled = false;
    const req: any = { headers: { authorization: `Bearer ${token}` } };
    const res: any = {};
    const next = () => {
      nextCalled = true;
    };

    authenticateUser(req, res, next);

    expect(nextCalled).toBe(true);
    expect(req.user?.userId).toBe('USR-REAL-100');
    expect(req.isDemo).toBe(false);
  });

  it('should enforce VIP Entitlement from server DB and IGNORE spoofed JWT claims', async () => {
    // 1. Create a user in DB with FREE tier
    const uniqueId = `USR-VIP-TEST-${Date.now()}`;
    const testUser = {
      id: uniqueId,
      email: `${uniqueId.toLowerCase()}@quant.com`,
      fullName: 'VIP Tester',
      role: 'trader' as const,
      vipTier: 'FREE' as const,
      createdAt: Date.now(),
    };
    tradingDb.getUsers().push(testUser);

    // 2. Attacker crafts JWT with spoofed vipTier: 'INSTITUTIONAL'
    const spoofedToken = generateAuthToken({
      userId: testUser.id,
      email: testUser.email,
      role: 'trader',
      vipTier: 'INSTITUTIONAL' as any, // Spoofed claim!
    });

    const req: any = {
      headers: { authorization: `Bearer ${spoofedToken}` },
      user: verifyAuthToken(spoofedToken),
    };

    let statusCode = 0;
    let jsonBody: any = null;
    let nextCalled = false;

    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return {
          json: (data: any) => {
            jsonBody = data;
          },
        };
      },
    };
    const next = () => {
      nextCalled = true;
    };

    const vipGuard = requireVipTier('VIP_TIER_2');
    await vipGuard(req, res, next);

    // Entitlement must be rejected because server DB has FREE tier
    expect(statusCode).toBe(403);
    expect(jsonBody?.code).toBe('VIP_ENTITLEMENT_REQUIRED');
    expect(nextCalled).toBe(false);

    // 3. Now upgrade user in DB and test again
    tradingDb.updateUserVipTier(testUser.id, 'VIP_TIER_2', 30);
    nextCalled = false;
    statusCode = 0;

    await vipGuard(req, res, next);
    expect(nextCalled).toBe(true);
    expect(statusCode).toBe(0);
  });

  it('should block demo sessions from accessing non-demo restricted actions', () => {
    const demoToken = generateDemoToken('DEMO-SESSION-999');
    const payload = verifyAuthToken(demoToken);

    const req: any = {
      user: payload,
      isDemo: true,
    };

    let statusCode = 0;
    let jsonBody: any = null;
    let nextCalled = false;

    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return {
          json: (data: any) => {
            jsonBody = data;
          },
        };
      },
    };

    requireNonDemo(req, res, () => {
      nextCalled = true;
    });

    expect(statusCode).toBe(403);
    expect(jsonBody?.code).toBe('DEMO_USER_RESTRICTED');
    expect(nextCalled).toBe(false);
  });

  it('should prevent IDOR access to resources of another user', () => {
    const req: any = {
      user: { userId: 'USR-ALICE', role: 'trader' },
      params: { userId: 'USR-BOB' },
    };

    let statusCode = 0;
    let jsonBody: any = null;
    let nextCalled = false;

    const res: any = {
      status: (code: number) => {
        statusCode = code;
        return {
          json: (data: any) => {
            jsonBody = data;
          },
        };
      },
    };

    const idorGuard = enforceUserOwnership('userId');
    idorGuard(req, res, () => {
      nextCalled = true;
    });

    expect(statusCode).toBe(403);
    expect(jsonBody?.code).toBe('IDOR_PROTECTION_VIOLATION');
    expect(nextCalled).toBe(false);

    // Admin should be allowed
    req.user.role = 'admin';
    nextCalled = false;
    idorGuard(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
  });
});
