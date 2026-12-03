import { Request, Response, NextFunction } from 'express';

/**
 * Institutional Security Headers Middleware
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  const isProduction = process.env.NODE_ENV === 'production';

  // Prevent MIME-sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // XSS Protection for legacy browsers
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Restrict Flash/PDF cross-domain policies
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

  // Referrer Policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Permissions Policy
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Enforce HTTPS transport in production
  if (isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Content Security Policy - omit 'unsafe-eval' in production while allowing Vite dev HMR in non-prod
  const scriptSrc = isProduction
    ? "script-src 'self' 'unsafe-inline' https: blob:"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:";

  res.setHeader(
    'Content-Security-Policy',
    `default-src 'self' https: data: blob:; ${scriptSrc}; style-src 'self' 'unsafe-inline' https:; font-src 'self' https: data:; img-src 'self' data: https: blob:; connect-src 'self' https: wss: ws:; frame-ancestors 'self' https://*.google.com https://*.run.app https://aistudio.google.com;`
  );

  // Disable caching for financial / sensitive API routes
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }

  next();
}
