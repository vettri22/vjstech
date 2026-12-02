import { Context, Next } from 'hono';
import { Env, logAudit } from './auth';

const ATTACK_PATTERNS = [
  /(\%27|\')\s*(or|and)\s*(\%27|\'|\d+)/i,
  /union\s+(all\s+)?select/i,
  /<\s*script\b/i,
  /javascript\s*:/i,
  /\.\.[\/\\]/,
  /\x00/,
];

function applySecurityHeaders(c: Context<{ Bindings: Env }>) {
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.header('Cross-Origin-Opener-Policy', 'same-origin');
}

/**
 * Edge WAF & Security Headers Middleware
 */
export async function securityShield(c: Context<{ Bindings: Env }>, next: Next) {
  applySecurityHeaders(c);
  const url = new URL(c.req.url);
  const target = decodeURIComponent(url.pathname + url.search);

  for (const pattern of ATTACK_PATTERNS) {
    if (pattern.test(target)) {
      const ip = c.req.header('cf-connecting-ip') || '';
      await logAudit(c.env.DB, {
        action: 'WAF_BLOCKED_ATTACK',
        entityType: 'SECURITY',
        details: { path: url.pathname },
        ipAddress: ip,
      });
      return c.json({ error: 'Request blocked by VJS TECH Edge Security Shield.' }, 403);
    }
  }

  await next();
  applySecurityHeaders(c);
}

/**
 * Persistent D1 Sliding-Window Rate Limiter
 */
export async function checkRateLimit(
  db: D1Database,
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const now = Date.now();
  const row = await db
    .prepare('SELECT attempts, window_start, blocked_until FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ attempts: number; window_start: number; blocked_until: number | null }>();

  if (!row) {
    return { allowed: true, retryAfterSec: 0 };
  }

  if (row.blocked_until && row.blocked_until > now) {
    return { allowed: false, retryAfterSec: Math.ceil((row.blocked_until - now) / 1000) };
  }

  if (now - row.window_start > windowMs) {
    return { allowed: true, retryAfterSec: 0 };
  }

  if (row.attempts >= maxAttempts) {
    const blockedUntil = row.window_start + windowMs;
    await db
      .prepare('UPDATE rate_limits SET blocked_until = ? WHERE key = ?')
      .bind(blockedUntil, key)
      .run();
    return { allowed: false, retryAfterSec: Math.ceil((blockedUntil - now) / 1000) };
  }

  return { allowed: true, retryAfterSec: 0 };
}

export async function recordRateLimitHit(
  db: D1Database,
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<void> {
  const now = Date.now();
  const row = await db
    .prepare('SELECT attempts, window_start FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ attempts: number; window_start: number }>();

  if (!row || now - row.window_start > windowMs) {
    await db
      .prepare('INSERT OR REPLACE INTO rate_limits (key, attempts, window_start, blocked_until) VALUES (?, 1, ?, NULL)')
      .bind(key, now)
      .run();
    return;
  }

  const nextAttempts = row.attempts + 1;
  const blockedUntil = nextAttempts >= maxAttempts ? row.window_start + windowMs : null;
  await db
    .prepare('UPDATE rate_limits SET attempts = ?, blocked_until = ? WHERE key = ?')
    .bind(nextAttempts, blockedUntil, key)
    .run();
}

export async function clearRateLimit(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM rate_limits WHERE key = ?').bind(key).run();
}
