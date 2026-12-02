import bcrypt from 'bcryptjs';
import { Context, Next } from 'hono';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET: string;
  ADMIN_INITIAL_EMAIL?: string;
  ADMIN_INITIAL_PASSWORD?: string;
}

export interface JwtUser {
  id: string;
  email: string;
  role: 'admin' | 'client';
  fullName: string;
  exp?: number;
}

const encoder = new TextEncoder();

function base64UrlEncode(data: Uint8Array | string): string {
  const bytes = typeof data === 'string' ? encoder.encode(data) : data;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signJwt(user: JwtUser, secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = user.role === 'admin' ? 86400 : 86400 * 7;
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify({ ...user, iat: now, exp: now + ttl }));
  const data = `${header}.${payload}`;
  const key = await getHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return `${data}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function verifyJwt(token: string, secret: string): Promise<JwtUser | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const key = await getHmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, base64UrlDecode(sig), encoder.encode(`${header}.${payload}`));
    if (!ok) return null;
    const decoded = JSON.parse(new TextDecoder().decode(base64UrlDecode(payload))) as JwtUser;
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function requireAuth(c: Context<{ Bindings: Env; Variables: { user: JwtUser } }>, next: Next) {
  const authHeader = c.req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Authentication required. Missing or malformed token.' }, 401);
  }
  const token = authHeader.slice(7);
  const user = await verifyJwt(token, c.env.JWT_SECRET || 'vjs-tech-fallback-secret');
  if (!user) {
    return c.json({ error: 'Invalid or expired session token.' }, 401);
  }
  c.set('user', user);
  await next();
}

export async function requireAdmin(c: Context<{ Bindings: Env; Variables: { user: JwtUser } }>, next: Next) {
  const authHeader = c.req.header('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Authentication required. Missing or malformed token.' }, 401);
  }
  const token = authHeader.slice(7);
  const user = await verifyJwt(token, c.env.JWT_SECRET || 'vjs-tech-fallback-secret');
  if (!user) {
    return c.json({ error: 'Invalid or expired session token.' }, 401);
  }
  if (user.role !== 'admin') {
    return c.json({ error: 'Access denied. Administrator privileges required.' }, 403);
  }
  c.set('user', user);
  await next();
}

export async function logAudit(
  db: D1Database,
  params: { userId?: string; action: string; entityType: string; entityId?: string; details?: unknown; ipAddress?: string }
) {
  try {
    await db
      .prepare(
        `INSERT INTO audit_events (id, user_id, action, entity_type, entity_id, details_json, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        params.userId || null,
        params.action,
        params.entityType,
        params.entityId || null,
        params.details ? JSON.stringify(params.details) : null,
        params.ipAddress || null,
        new Date().toISOString()
      )
      .run();
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
