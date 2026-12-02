import bcrypt from 'bcryptjs';
import { Context, Next } from 'hono';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  JWT_SECRET: string;
  AUTH_PEPPER?: string;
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
const decoder = new TextDecoder();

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

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

async function getAesKey(pepper: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`vjs-email-aes:${pepper}`));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export function getPepper(env: Env): string {
  return env.AUTH_PEPPER || env.JWT_SECRET || 'vjs-tech-fallback-secret';
}

// ==========================================
// MULTI-LAYER DOUBLE HASHING (PASSWORDS & EMAILS)
// ==========================================

/**
 * Layer 1: SHA-256(password) -> HMAC-SHA256(pepper, layer1)
 * Layer 2: bcrypt(layer1Hmac, cost=10)
 */
async function passwordLayer1Digest(password: string, pepper: string): Promise<string> {
  const sha = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const key = await getHmacKey(`pw-pepper:${pepper}`);
  const hmac = await crypto.subtle.sign('HMAC', key, encoder.encode(toHex(sha)));
  return toHex(hmac);
}

export async function hashPassword(password: string, pepper: string): Promise<string> {
  const layer1 = await passwordLayer1Digest(password, pepper);
  const layer2 = await bcrypt.hash(layer1, 10);
  return `dh1:${layer2}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  pepper: string
): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (storedHash.startsWith('dh1:')) {
    const layer1 = await passwordLayer1Digest(password, pepper);
    const valid = await bcrypt.compare(layer1, storedHash.slice(4));
    return { valid, needsUpgrade: false };
  }
  // Legacy single-layer bcrypt fallback with transparent upgrade
  const valid = await bcrypt.compare(password, storedHash);
  return { valid, needsUpgrade: valid };
}

/**
 * Multi-layer double hash for email blind index:
 * Layer 1: SHA-256(normalizedEmail)
 * Layer 2: HMAC-SHA256(pepper, layer1)
 */
export async function doubleHashEmail(email: string, pepper: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const sha = await crypto.subtle.digest('SHA-256', encoder.encode(normalized));
  const key = await getHmacKey(`email-pepper:${pepper}`);
  const hmac = await crypto.subtle.sign('HMAC', key, encoder.encode(toHex(sha)));
  return `eh1:${toHex(hmac)}`;
}

/**
 * AES-256-GCM encryption for email at rest (never stored in plaintext in DB)
 */
export async function encryptEmail(email: string, pepper: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await getAesKey(pepper);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(normalized));
  return `enc:v1:${base64UrlEncode(iv)}:${base64UrlEncode(new Uint8Array(cipher))}`;
}

export async function decryptEmail(stored: string, pepper: string): Promise<string> {
  if (!stored || !stored.startsWith('enc:v1:')) return stored;
  try {
    const parts = stored.split(':');
    if (parts.length !== 4) return stored;
    const iv = base64UrlDecode(parts[2]);
    const cipher = base64UrlDecode(parts[3]);
    const key = await getAesKey(pepper);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return decoder.decode(plain);
  } catch {
    return '[encrypted]';
  }
}

// ==========================================
// JWT SIGNING & VERIFICATION
// ==========================================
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
    const decoded = JSON.parse(decoder.decode(base64UrlDecode(payload))) as JwtUser;
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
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
