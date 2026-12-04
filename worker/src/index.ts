import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import {
  Env,
  JwtUser,
  getPepper,
  signJwt,
  hashPassword,
  verifyPassword,
  doubleHashEmail,
  encryptEmail,
  decryptEmail,
  requireAuth,
  requireAdmin,
  logAudit,
} from './auth';
import {
  securityShield,
  checkRateLimit,
  recordRateLimitHit,
  clearRateLimit,
} from './security';

const app = new Hono<{ Bindings: Env; Variables: { user: JwtUser } }>();
const SITE_URL = 'https://vjstech.vettriselvam190.workers.dev';
const ALLOWED_ORIGINS = [
  'https://vjstech.vettriselvam190.workers.dev',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

// Global Error Handler — never leak internal stack traces or DB schemas
app.onError((err, c) => {
  console.error('Unhandled edge error:', err);
  return c.json({ error: 'An internal security or server error occurred.' }, 500);
});

// Edge WAF + Strict Security Headers on all routes
app.use('*', securityShield);

// Global API Burst Rate Limiter (120 req / 60s per IP)
app.use('/api/*', async (c, next) => {
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const rl = await checkRateLimit(c.env.DB, `global:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return c.json({ error: 'Rate limit exceeded. Please slow down.' }, 429);
  }
  await recordRateLimitHit(c.env.DB, `global:${ip}`, 120, 60_000);
  await next();
});

app.use(
  '/api/*',
  cors({
    origin: (origin) => (!origin || ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]),
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  })
);

function parseJsonArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatPortfolioProject(p: any) {
  const gallery = parseJsonArray(p.gallery_images);
  if (p.cover_image && !gallery.includes(p.cover_image)) {
    gallery.unshift(p.cover_image);
  }
  const highlights = parseJsonArray(p.architecture_highlights);
  return {
    ...p,
    role: p.role || 'Full Stack Developer',
    technologies: parseJsonArray(p.technologies),
    gallery_images: gallery,
    architecture_highlights: highlights,
    architectureHighlights: highlights,
    completion_date: p.completion_date || 'Delivered',
    completionDate: p.completion_date || 'Delivered',
    is_published: Boolean(p.is_published),
  };
}

function validateBase64Image(dataUrl: string): string | null {
  const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
  if (!matches || matches.length !== 3) return null;
  if (matches[2].length > 10 * 1024 * 1024 * 1.37) return null;
  return dataUrl;
}

// ==========================================
// SYSTEM & SEO ROUTES
// ==========================================
app.get('/api/health', async (c) => {
  try {
    const check = await c.env.DB.prepare('SELECT 1 as alive').first<{ alive: number }>();
    return c.json({
      status: 'healthy',
      service: 'VJS TECH Edge API (Cloudflare Workers + D1)',
      timestamp: new Date().toISOString(),
      database: check?.alive === 1 ? 'connected' : 'unreachable',
      environment: 'production',
    });
  } catch (err: any) {
    return c.json({ status: 'unhealthy', error: err.message }, 503);
  }
});

app.get('/api/docs', (c) => {
  return c.json({
    title: 'VJS TECH Agency & Client Portal API',
    version: '2.0.0-edge',
    runtime: 'Cloudflare Workers + D1',
  });
});

app.get('/api/audit', requireAdmin, async (c) => {
  const limit = Math.min(parseInt(c.req.query('limit') || '100', 10) || 100, 200);
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM audit_events ORDER BY created_at DESC LIMIT ?'
  )
    .bind(limit)
    .all();
  return c.json({ events: results });
});

app.get('/robots.txt', (c) => {
  return c.text(
    `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /portal\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', async (c) => {
  const baseRes = await c.env.ASSETS.fetch(new Request(`${SITE_URL}/sitemap.xml`));
  let xml = baseRes.ok ? await baseRes.text() : '';
  try {
    const { results } = await c.env.DB.prepare(
      'SELECT slug, updated_at FROM portfolio_projects WHERE is_published = 1'
    ).all<{ slug: string; updated_at?: string }>();
    const today = new Date().toISOString().split('T')[0];
    let dynamicUrls = '';
    for (const p of results) {
      const loc = `${SITE_URL}/work/${p.slug}`;
      if (!xml.includes(loc)) {
        const date = p.updated_at ? p.updated_at.split('T')[0] : today;
        dynamicUrls += `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${date}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.85</priority>\n  </url>\n`;
      }
    }
    if (dynamicUrls && xml.includes('</urlset>')) {
      xml = xml.replace('</urlset>', `${dynamicUrls}</urlset>`);
    }
  } catch {
    // ignore if db error
  }
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
});

// ==========================================
// AUTH ROUTES
// ==========================================
const loginSchema = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(6),
});

const registerSchema = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(8),
  fullName: z.string().min(2),
  organization: z.string().optional(),
  phone: z.string().optional(),
  clientStatus: z.enum(['active', 'inactive', 'finished']).optional(),
});

app.post('/api/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.errors[0].message }, 400);

  const { email, password } = parsed.data;
  const pepper = getPepper(c.env);
  const emailHash = await doubleHashEmail(email, pepper);
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const rlKey = `login:${ip}:${emailHash}`;

  // Strict Brute-Force Rate Limit: max 5 failed attempts per 15 min
  const rl = await checkRateLimit(c.env.DB, rlKey, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return c.json(
      {
        error: `Security Rate Limit: Too many failed login attempts. Try again in ${Math.ceil(rl.retryAfterSec / 60)} minutes or request admin unlock.`,
        rateLimitReached: true,
      },
      429
    );
  }

  // Lookup via multi-layer double-hashed email blind index (with legacy fallback)
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email_hash = ? OR email = ?')
    .bind(emailHash, email)
    .first<any>();

  if (!user) {
    await recordRateLimitHit(c.env.DB, rlKey, 5, 15 * 60 * 1000);
    await logAudit(c.env.DB, { action: 'LOGIN_FAILURE', entityType: 'USER', details: { emailHash }, ipAddress: ip });
    return c.json({ error: 'Invalid email address or password.' }, 401);
  }
  if (user.role === 'client' && user.client_status === 'inactive') {
    return c.json(
      { error: 'Your client account is currently set to inactive. Please contact VJS TECH administration.' },
      403
    );
  }

  const pwCheck = await verifyPassword(password, user.password_hash, pepper);
  if (!pwCheck.valid) {
    await recordRateLimitHit(c.env.DB, rlKey, 5, 15 * 60 * 1000);
    await logAudit(c.env.DB, {
      userId: user.id,
      action: 'LOGIN_FAILURE',
      entityType: 'USER',
      details: { reason: 'Password mismatch' },
      ipAddress: ip,
    });
    return c.json({ error: 'Invalid email address or password.' }, 401);
  }

  // Clear login rate limit on successful authentication
  await clearRateLimit(c.env.DB, rlKey);

  // Transparently upgrade legacy single-hash / plaintext email rows to multi-layer double-hashed + encrypted
  if (pwCheck.needsUpgrade || !user.email_hash || !String(user.email).startsWith('enc:v1:')) {
    const upgradedHash = pwCheck.needsUpgrade ? await hashPassword(password, pepper) : user.password_hash;
    const encryptedEmail = await encryptEmail(email, pepper);
    await c.env.DB.prepare('UPDATE users SET email = ?, email_hash = ?, password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(encryptedEmail, emailHash, upgradedHash, new Date().toISOString(), user.id)
      .run();
  }

  const plainEmail = await decryptEmail(user.email, pepper);
  const token = await signJwt(
    { id: user.id, email: plainEmail, role: user.role, fullName: user.full_name },
    c.env.JWT_SECRET || 'vjs-tech-fallback-secret'
  );
  await logAudit(c.env.DB, { userId: user.id, action: 'LOGIN_SUCCESS', entityType: 'USER', entityId: user.id, ipAddress: ip });

  return c.json({
    token,
    user: {
      id: user.id,
      email: plainEmail,
      fullName: user.full_name,
      role: user.role,
      clientStatus: user.client_status || 'active',
      organization: user.organization,
      phone: user.phone,
    },
  });
});

app.post('/api/auth/register', async (c) => {
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const rl = await checkRateLimit(c.env.DB, `register:${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) return c.json({ error: 'Too many registration attempts. Please try again later.' }, 429);
  await recordRateLimitHit(c.env.DB, `register:${ip}`, 5, 15 * 60 * 1000);

  const body = await c.req.json().catch(() => ({}));
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.errors[0].message }, 400);

  const { email, password, fullName, organization, phone } = parsed.data;
  const pepper = getPepper(c.env);
  const emailHash = await doubleHashEmail(email, pepper);
  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email_hash = ? OR email = ?')
    .bind(emailHash, email)
    .first();
  if (existing) return c.json({ error: 'An account with this email address already exists.' }, 409);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const hash = await hashPassword(password, pepper);
  const encryptedEmail = await encryptEmail(email, pepper);

  await c.env.DB.prepare(
    `INSERT INTO users (id, email, email_hash, password_hash, full_name, role, client_status, organization, phone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'client', 'active', ?, ?, ?, ?)`
  )
    .bind(id, encryptedEmail, emailHash, hash, fullName, organization || null, phone || null, now, now)
    .run();

  const token = await signJwt(
    { id, email, role: 'client', fullName },
    c.env.JWT_SECRET || 'vjs-tech-fallback-secret'
  );
  return c.json({ token, user: { id, email, fullName, role: 'client', organization, phone } }, 201);
});

app.get('/api/auth/me', requireAuth, async (c) => {
  const jwtUser = c.get('user');
  const pepper = getPepper(c.env);
  const user = await c.env.DB.prepare(
    'SELECT id, email, full_name, role, organization, phone, created_at FROM users WHERE id = ?'
  )
    .bind(jwtUser.id)
    .first<any>();
  if (!user) return c.json({ error: 'User profile no longer exists.' }, 404);
  return c.json({
    user: {
      id: user.id,
      email: await decryptEmail(user.email, pepper),
      fullName: user.full_name,
      role: user.role,
      organization: user.organization,
      phone: user.phone,
      createdAt: user.created_at,
    },
  });
});

app.post('/api/auth/logout', requireAuth, (c) => c.json({ message: 'Successfully logged out.' }));

app.get('/api/auth/clients', requireAdmin, async (c) => {
  const pepper = getPepper(c.env);
  const { results } = await c.env.DB.prepare(
    `SELECT id, email, full_name, organization, phone, COALESCE(client_status, 'active') as client_status, created_at, updated_at
     FROM users WHERE role = 'client' ORDER BY created_at DESC`
  ).all<any>();
  const clients = await Promise.all(
    results.map(async (u) => ({
      ...u,
      email: await decryptEmail(u.email, pepper),
    }))
  );
  return c.json({ clients });
});

app.post('/api/auth/create-client', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.errors[0].message }, 400);

  const { email, password, fullName, organization, phone, clientStatus } = parsed.data;
  const pepper = getPepper(c.env);
  const emailHash = await doubleHashEmail(email, pepper);
  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email_hash = ? OR email = ?')
    .bind(emailHash, email)
    .first();
  if (existing) return c.json({ error: 'A user account with this email address already exists.' }, 409);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const hash = await hashPassword(password, pepper);
  const encryptedEmail = await encryptEmail(email, pepper);
  const status = clientStatus || 'active';

  await c.env.DB.prepare(
    `INSERT INTO users (id, email, email_hash, password_hash, full_name, role, client_status, organization, phone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'client', ?, ?, ?, ?, ?)`
  )
    .bind(id, encryptedEmail, emailHash, hash, fullName, status, organization || null, phone || null, now, now)
    .run();

  return c.json(
    {
      success: true,
      client: { id, email, fullName, role: 'client', clientStatus: status, organization, phone },
      message: `Client account created successfully for ${email}.`,
    },
    201
  );
});

app.patch('/api/auth/clients/:id/status', requireAdmin, async (c) => {
  const clientId = c.req.param('id');
  const { status } = await c.req.json().catch(() => ({}));
  if (!['active', 'inactive', 'finished'].includes(status)) {
    return c.json({ error: 'Invalid client status. Allowed: active, inactive, finished.' }, 400);
  }
  await c.env.DB.prepare('UPDATE users SET client_status = ?, updated_at = ? WHERE id = ? AND role = ?')
    .bind(status, new Date().toISOString(), clientId, 'client')
    .run();
  return c.json({ success: true, message: `Client status updated to "${status}".` });
});

app.delete('/api/auth/clients/:id', requireAdmin, async (c) => {
  const clientId = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM users WHERE id = ? AND role = ?').bind(clientId, 'client').run();
  return c.json({ success: true, message: 'Client account deleted successfully.' });
});

app.post('/api/auth/request-unlock', async (c) => {
  const { email, reason } = await c.req.json().catch(() => ({}));
  if (!email || !email.includes('@')) return c.json({ error: 'Valid email required.' }, 400);
  const normalized = email.toLowerCase().trim();
  const existing = await c.env.DB.prepare('SELECT id FROM rate_limit_unlocks WHERE email = ? AND status = ?')
    .bind(normalized, 'pending')
    .first();
  if (existing) {
    return c.json({ success: true, message: 'Your unlock request is already pending review.' });
  }
  await c.env.DB.prepare(
    `INSERT INTO rate_limit_unlocks (id, email, ip_address, reason, status, created_at)
     VALUES (?, ?, ?, ?, 'pending', ?)`
  )
    .bind(crypto.randomUUID(), normalized, c.req.header('cf-connecting-ip') || '', reason || 'Login Rate Limit', new Date().toISOString())
    .run();
  return c.json({ success: true, message: 'Help request sent to VJS TECH administration.' });
});

app.get('/api/auth/unlock-requests', requireAdmin, async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM rate_limit_unlocks ORDER BY created_at DESC LIMIT 50').all();
  return c.json({ requests: results });
});

app.post('/api/auth/approve-unlock/:id', requireAdmin, async (c) => {
  const unlockId = c.req.param('id');
  const item = await c.env.DB.prepare('SELECT email, ip_address FROM rate_limit_unlocks WHERE id = ?')
    .bind(unlockId)
    .first<{ email: string; ip_address: string }>();
  await c.env.DB.prepare('UPDATE rate_limit_unlocks SET status = ?, resolved_at = ? WHERE id = ?')
    .bind('approved', new Date().toISOString(), unlockId)
    .run();
  if (item) {
    const emailHash = await doubleHashEmail(item.email, getPepper(c.env));
    await clearRateLimit(c.env.DB, `login:${item.ip_address || 'unknown'}:${emailHash}`);
  }
  return c.json({ success: true, message: 'Rate limit unlock approved.' });
});

// ==========================================
// TEAM ROUTES
// ==========================================
app.get('/api/team', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, name, role, bio, responsibilities, skills, avatar_initials, photo_url, order_index
     FROM team_members WHERE is_active = 1 ORDER BY order_index ASC`
  ).all<any>();
  return c.json({
    team: results.map((m) => ({ ...m, skills: parseJsonArray(m.skills) })),
  });
});

app.post('/api/team/:id/photo', requireAdmin, async (c) => {
  const id = c.req.param('id');
  const { photoData, photoUrl } = await c.req.json().catch(() => ({}));
  let finalUrl = '';
  if (photoData && typeof photoData === 'string') {
    const valid = validateBase64Image(photoData);
    if (!valid) return c.json({ error: 'Invalid image format or size exceeds 10MB.' }, 400);
    finalUrl = valid;
  } else if (photoUrl && typeof photoUrl === 'string') {
    finalUrl = photoUrl;
  } else {
    return c.json({ error: 'Valid photoData or photoUrl required.' }, 400);
  }
  await c.env.DB.prepare('UPDATE team_members SET photo_url = ?, updated_at = ? WHERE id = ?')
    .bind(finalUrl, new Date().toISOString(), id)
    .run();
  return c.json({ success: true, photoUrl: finalUrl });
});

app.delete('/api/team/:id/photo', requireAdmin, async (c) => {
  await c.env.DB.prepare('UPDATE team_members SET photo_url = NULL, updated_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), c.req.param('id'))
    .run();
  return c.json({ success: true });
});

app.patch('/api/team/:id', requireAdmin, async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  const existing = await c.env.DB.prepare('SELECT * FROM team_members WHERE id = ?').bind(id).first<any>();
  if (!existing) return c.json({ error: 'Team member not found.' }, 404);

  await c.env.DB.prepare(
    `UPDATE team_members SET name = ?, role = ?, bio = ?, responsibilities = ?, skills = ?, avatar_initials = ?, order_index = ?, updated_at = ? WHERE id = ?`
  )
    .bind(
      body.name ?? existing.name,
      body.role ?? existing.role,
      body.bio ?? existing.bio,
      body.responsibilities ?? existing.responsibilities,
      body.skills ? JSON.stringify(body.skills) : existing.skills,
      body.avatar_initials ?? existing.avatar_initials,
      body.order_index ?? existing.order_index,
      new Date().toISOString(),
      id
    )
    .run();
  return c.json({ success: true });
});

// ==========================================
// PORTFOLIO ROUTES
// ==========================================
app.get('/api/portfolio', async (c) => {
  const category = c.req.query('category');
  const stmt =
    category && category !== 'All'
      ? c.env.DB.prepare('SELECT * FROM portfolio_projects WHERE is_published = 1 AND category = ? ORDER BY order_index ASC, created_at DESC').bind(category)
      : c.env.DB.prepare('SELECT * FROM portfolio_projects WHERE is_published = 1 ORDER BY order_index ASC, created_at DESC');
  const { results } = await stmt.all<any>();
  return c.json({ projects: results.map(formatPortfolioProject) });
});

app.get('/api/portfolio/:slug', async (c) => {
  const project = await c.env.DB.prepare('SELECT * FROM portfolio_projects WHERE slug = ? AND is_published = 1')
    .bind(c.req.param('slug'))
    .first<any>();
  if (!project) return c.json({ error: 'Case study not found.' }, 404);
  return c.json({ project: formatPortfolioProject(project) });
});

app.post('/api/portfolio', requireAdmin, async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!b.title || !b.shortDesc || !b.category || !b.challenge || !b.solution) {
    return c.json({ error: 'Missing required portfolio fields.' }, 400);
  }
  const id = crypto.randomUUID();
  const slug = `${b.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now().toString(36).slice(-4)}`;
  const now = new Date().toISOString();
  const gallery: string[] = Array.isArray(b.imagesData)
    ? b.imagesData.map((d: string) => validateBase64Image(d)).filter(Boolean) as string[]
    : [];
  const coverImage = gallery[0] || b.coverImage || '/uploads/portfolio/default.png';

  await c.env.DB.prepare(
    `INSERT INTO portfolio_projects (
      id, title, slug, role, short_desc, full_desc, category, technologies,
      cover_image, gallery_images, project_url, repo_url, completion_date,
      challenge, solution, architecture_highlights, results, is_published, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  )
    .bind(
      id,
      b.title,
      slug,
      b.role || 'Full Stack Developer',
      b.shortDesc,
      b.fullDesc || b.shortDesc,
      b.category,
      JSON.stringify(Array.isArray(b.technologies) ? b.technologies : []),
      coverImage,
      JSON.stringify(gallery),
      b.projectUrl || null,
      b.repoUrl || null,
      b.completionDate || 'Completed',
      b.challenge,
      b.solution,
      JSON.stringify(Array.isArray(b.architectureHighlights) ? b.architectureHighlights : []),
      b.results || null,
      now,
      now
    )
    .run();

  return c.json({ success: true, id, slug }, 201);
});

app.patch('/api/portfolio/:id', requireAdmin, async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM portfolio_projects WHERE id = ?').bind(id).first<any>();
  if (!existing) return c.json({ error: 'Portfolio project not found.' }, 404);
  const b = await c.req.json().catch(() => ({}));

  await c.env.DB.prepare(
    `UPDATE portfolio_projects SET
      title = ?, role = ?, short_desc = ?, full_desc = ?, category = ?,
      technologies = ?, project_url = ?, repo_url = ?, completion_date = ?,
      challenge = ?, solution = ?, architecture_highlights = ?, results = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(
      b.title ?? existing.title,
      b.role ?? existing.role,
      b.shortDesc ?? b.short_desc ?? existing.short_desc,
      b.fullDesc ?? b.full_desc ?? existing.full_desc,
      b.category ?? existing.category,
      b.technologies ? JSON.stringify(b.technologies) : existing.technologies,
      b.projectUrl ?? b.project_url ?? existing.project_url,
      b.repoUrl ?? b.repo_url ?? existing.repo_url,
      b.completionDate ?? b.completion_date ?? existing.completion_date,
      b.challenge ?? existing.challenge,
      b.solution ?? existing.solution,
      b.architectureHighlights ? JSON.stringify(b.architectureHighlights) : existing.architecture_highlights,
      b.results ?? existing.results,
      new Date().toISOString(),
      id
    )
    .run();

  return c.json({ success: true });
});

app.delete('/api/portfolio/:id', requireAdmin, async (c) => {
  await c.env.DB.prepare('DELETE FROM portfolio_projects WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ success: true });
});

app.post('/api/portfolio/:id/images', requireAdmin, async (c) => {
  const id = c.req.param('id');
  const project = await c.env.DB.prepare('SELECT * FROM portfolio_projects WHERE id = ?').bind(id).first<any>();
  if (!project) return c.json({ error: 'Project not found.' }, 404);

  const { imagesData } = await c.req.json().catch(() => ({}));
  if (!Array.isArray(imagesData)) return c.json({ error: 'imagesData array required.' }, 400);

  const gallery = parseJsonArray(project.gallery_images);
  for (const img of imagesData) {
    const valid = validateBase64Image(img);
    if (valid) gallery.push(valid);
  }
  const cover = project.cover_image || gallery[0] || '';
  await c.env.DB.prepare('UPDATE portfolio_projects SET gallery_images = ?, cover_image = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(gallery), cover, new Date().toISOString(), id)
    .run();
  return c.json({ success: true, gallery_images: gallery, cover_image: cover });
});

app.post('/api/portfolio/:id/image', requireAdmin, async (c) => {
  const id = c.req.param('id');
  const project = await c.env.DB.prepare('SELECT * FROM portfolio_projects WHERE id = ?').bind(id).first<any>();
  if (!project) return c.json({ error: 'Project not found.' }, 404);
  const { imageData } = await c.req.json().catch(() => ({}));
  const valid = validateBase64Image(imageData || '');
  if (!valid) return c.json({ error: 'Invalid image.' }, 400);

  const gallery = parseJsonArray(project.gallery_images);
  gallery.push(valid);
  await c.env.DB.prepare('UPDATE portfolio_projects SET gallery_images = ?, cover_image = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(gallery), valid, new Date().toISOString(), id)
    .run();
  return c.json({ success: true, imageUrl: valid, gallery_images: gallery });
});

app.patch('/api/portfolio/:id/cover', requireAdmin, async (c) => {
  const { imageUrl } = await c.req.json().catch(() => ({}));
  await c.env.DB.prepare('UPDATE portfolio_projects SET cover_image = ?, updated_at = ? WHERE id = ?')
    .bind(imageUrl, new Date().toISOString(), c.req.param('id'))
    .run();
  return c.json({ success: true });
});

app.delete('/api/portfolio/:id/image', requireAdmin, async (c) => {
  const id = c.req.param('id');
  const { imageUrl } = await c.req.json().catch(() => ({}));
  const project = await c.env.DB.prepare('SELECT * FROM portfolio_projects WHERE id = ?').bind(id).first<any>();
  if (!project) return c.json({ error: 'Project not found.' }, 404);
  const gallery = parseJsonArray(project.gallery_images).filter((u) => u !== imageUrl);
  const cover = project.cover_image === imageUrl ? gallery[0] || '' : project.cover_image;
  await c.env.DB.prepare('UPDATE portfolio_projects SET gallery_images = ?, cover_image = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(gallery), cover, new Date().toISOString(), id)
    .run();
  return c.json({ success: true, gallery_images: gallery, cover_image: cover });
});

// ==========================================
// ENQUIRIES ROUTES
// ==========================================
const enquirySchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email().toLowerCase(),
  phone: z.string().optional(),
  organization: z.string().optional(),
  clientCategory: z.string().min(2),
  services: z.array(z.string()).min(1),
  projectTitle: z.string().min(3),
  projectDescription: z.string().min(10),
  budgetRange: z.string().optional(),
  desiredTimeline: z.string().optional(),
  preferredContactMethod: z.string().min(2),
  additionalNotes: z.string().optional(),
  consentGiven: z.boolean().refine((v) => v === true),
  website_hp: z.string().optional(),
});

app.post('/api/enquiries', async (c) => {
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const rl = await checkRateLimit(c.env.DB, `enquiry:${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return c.json({ error: 'Too many enquiries submitted. Please wait 15 minutes before trying again.' }, 429);
  }
  await recordRateLimitHit(c.env.DB, `enquiry:${ip}`, 5, 15 * 60 * 1000);

  const body = await c.req.json().catch(() => ({}));
  const parsed = enquirySchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.errors[0].message }, 400);
  const data = parsed.data;

  if (data.website_hp && data.website_hp.trim() !== '') {
    return c.json({ success: true, referenceCode: 'VJS-2026-OK', message: 'Your enquiry has been received.' });
  }

  const id = crypto.randomUUID();
  const referenceCode = `VJS-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO enquiries (
      id, reference_code, full_name, email, phone, organization,
      client_category, services, project_title, project_description,
      budget_range, desired_timeline, preferred_contact_method,
      additional_notes, consent_given, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'new', ?, ?)`
  )
    .bind(
      id,
      referenceCode,
      data.fullName,
      data.email,
      data.phone || null,
      data.organization || null,
      data.clientCategory,
      JSON.stringify(data.services),
      data.projectTitle,
      data.projectDescription,
      data.budgetRange || null,
      data.desiredTimeline || null,
      data.preferredContactMethod,
      data.additionalNotes || null,
      now,
      now
    )
    .run();

  return c.json({ success: true, id, referenceCode, message: 'Thank you! Your project enquiry has been securely logged.' }, 201);
});

app.get('/api/enquiries', requireAdmin, async (c) => {
  const status = c.req.query('status');
  const stmt =
    status && status !== 'all'
      ? c.env.DB.prepare('SELECT * FROM enquiries WHERE status = ? ORDER BY created_at DESC').bind(status)
      : c.env.DB.prepare('SELECT * FROM enquiries ORDER BY created_at DESC');
  const { results } = await stmt.all<any>();
  const formatted = results.map((e) => ({
    ...e,
    services: parseJsonArray(e.services),
    consent_given: Boolean(e.consent_given),
  }));
  return c.json({ enquiries: formatted, count: formatted.length });
});

app.patch('/api/enquiries/:id', requireAdmin, async (c) => {
  const { status, adminNotes } = await c.req.json().catch(() => ({}));
  await c.env.DB.prepare('UPDATE enquiries SET status = COALESCE(?, status), admin_notes = COALESCE(?, admin_notes), updated_at = ? WHERE id = ?')
    .bind(status || null, adminNotes ?? null, new Date().toISOString(), c.req.param('id'))
    .run();
  return c.json({ success: true });
});

app.delete('/api/enquiries/:id', requireAdmin, async (c) => {
  await c.env.DB.prepare('DELETE FROM enquiries WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ success: true });
});

// ==========================================
// CLIENT PROJECTS HUB ROUTES (IDOR Protected)
// ==========================================
async function canAccessProject(db: D1Database, projectId: string, user: JwtUser): Promise<boolean> {
  if (user.role === 'admin') return true;
  const row = await db.prepare('SELECT client_id FROM projects WHERE id = ?').bind(projectId).first<{ client_id: string }>();
  return Boolean(row && row.client_id === user.id);
}

app.get('/api/projects', requireAuth, async (c) => {
  const user = c.get('user');
  const pepper = getPepper(c.env);
  const stmt =
    user.role === 'admin'
      ? c.env.DB.prepare(
          `SELECT p.*, u.full_name as client_name, u.email as client_email, u.organization as client_org
           FROM projects p JOIN users u ON p.client_id = u.id ORDER BY p.created_at DESC`
        )
      : c.env.DB.prepare(
          `SELECT p.*, u.full_name as client_name, u.email as client_email, u.organization as client_org
           FROM projects p JOIN users u ON p.client_id = u.id WHERE p.client_id = ? ORDER BY p.created_at DESC`
        ).bind(user.id);
  const { results } = await stmt.all<any>();
  const projects = await Promise.all(
    results.map(async (p) => ({ ...p, client_email: await decryptEmail(p.client_email, pepper) }))
  );
  return c.json({ projects });
});

app.get('/api/projects/:id', requireAuth, async (c) => {
  const id = c.req.param('id') || '';
  if (!(await canAccessProject(c.env.DB, id, c.get('user')))) {
    return c.json({ error: 'Access denied.' }, 403);
  }
  const pepper = getPepper(c.env);
  const project = await c.env.DB.prepare(
    `SELECT p.*, u.full_name as client_name, u.email as client_email, u.organization as client_org
     FROM projects p JOIN users u ON p.client_id = u.id WHERE p.id = ?`
  )
    .bind(id)
    .first<any>();
  if (!project) return c.json({ error: 'Project not found.' }, 404);
  project.client_email = await decryptEmail(project.client_email, pepper);

  const [milestones, updates, architectures, messages] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM milestones WHERE project_id = ? ORDER BY order_index ASC').bind(id).all(),
    c.env.DB.prepare('SELECT * FROM project_updates WHERE project_id = ? ORDER BY created_at DESC').bind(id).all(),
    c.env.DB.prepare('SELECT * FROM project_architectures WHERE project_id = ? ORDER BY created_at DESC').bind(id).all(),
    c.env.DB.prepare('SELECT * FROM project_messages WHERE project_id = ? ORDER BY created_at ASC').bind(id).all(),
  ]);

  return c.json({
    project,
    milestones: milestones.results,
    updates: updates.results,
    architectures: architectures.results,
    messages: messages.results,
  });
});

app.post('/api/projects', requireAdmin, async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!b.name || !b.clientId || !b.description) return c.json({ error: 'Missing required fields.' }, 400);
  const id = crypto.randomUUID();
  const ref = `PRJ-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const slug = `${b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO projects (id, reference_code, name, slug, client_id, description, status, start_date, target_end_date, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, ref, b.name, slug, b.clientId, b.description, b.status || 'Requirements Review', b.startDate || null, b.targetEndDate || null, now, now)
    .run();

  return c.json({ success: true, id, referenceCode: ref }, 201);
});

app.patch('/api/projects/:id', requireAdmin, async (c) => {
  const id = c.req.param('id');
  const b = await c.req.json().catch(() => ({}));
  await c.env.DB.prepare(
    `UPDATE projects SET status = COALESCE(?, status), description = COALESCE(?, description), target_end_date = COALESCE(?, target_end_date), updated_at = ? WHERE id = ?`
  )
    .bind(b.status || null, b.description || null, b.targetEndDate || null, new Date().toISOString(), id)
    .run();
  return c.json({ success: true });
});

app.delete('/api/projects/:id', requireAdmin, async (c) => {
  await c.env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ success: true });
});

app.post('/api/projects/:id/milestones', requireAdmin, async (c) => {
  const b = await c.req.json().catch(() => ({}));
  await c.env.DB.prepare(
    `INSERT INTO milestones (id, project_id, title, description, status, due_date, order_index, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      c.req.param('id'),
      b.title,
      b.description || '',
      b.status || 'pending',
      b.dueDate || null,
      b.orderIndex || 0,
      new Date().toISOString()
    )
    .run();
  return c.json({ success: true }, 201);
});

app.post('/api/projects/:id/updates', requireAuth, async (c) => {
  const id = c.req.param('id') || '';
  const user = c.get('user');
  if (!(await canAccessProject(c.env.DB, id, user))) return c.json({ error: 'Access denied.' }, 403);
  const b = await c.req.json().catch(() => ({}));
  await c.env.DB.prepare(
    `INSERT INTO project_updates (id, project_id, author_id, author_name, title, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), id, user.id, user.fullName, b.title, b.message, new Date().toISOString())
    .run();
  return c.json({ success: true }, 201);
});

app.post('/api/projects/:id/architectures', requireAdmin, async (c) => {
  const b = await c.req.json().catch(() => ({}));
  await c.env.DB.prepare(
    `INSERT INTO project_architectures (id, project_id, title, description, diagram_url, tech_spec, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
  )
    .bind(crypto.randomUUID(), c.req.param('id'), b.title, b.description, b.diagramUrl || null, b.techSpec || null, new Date().toISOString())
    .run();
  return c.json({ success: true }, 201);
});

app.get('/api/projects/:id/architectures', requireAuth, async (c) => {
  const id = c.req.param('id') || '';
  if (!(await canAccessProject(c.env.DB, id, c.get('user')))) return c.json({ error: 'Access denied.' }, 403);
  const { results } = await c.env.DB.prepare('SELECT * FROM project_architectures WHERE project_id = ? ORDER BY created_at DESC')
    .bind(id)
    .all();
  return c.json({ architectures: results });
});

app.patch('/api/projects/:id/architectures/:archId/review', requireAuth, async (c) => {
  const id = c.req.param('id') || '';
  const archId = c.req.param('archId') || '';
  const user = c.get('user');
  if (!(await canAccessProject(c.env.DB, id, user))) return c.json({ error: 'Access denied.' }, 403);

  const { status, clientFeedback } = await c.req.json().catch(() => ({}));
  if (!['approved', 'declined'].includes(status)) return c.json({ error: 'Invalid status.' }, 400);
  if (status === 'declined' && !clientFeedback?.trim()) {
    return c.json({ error: 'Please provide feedback before declining.' }, 400);
  }
  const now = new Date().toISOString();
  await c.env.DB.prepare('UPDATE project_architectures SET status = ?, client_feedback = ?, reviewed_at = ? WHERE id = ? AND project_id = ?')
    .bind(status, clientFeedback || null, now, archId, id)
    .run();
  return c.json({ success: true });
});

app.get('/api/projects/:id/messages', requireAuth, async (c) => {
  const id = c.req.param('id') || '';
  if (!(await canAccessProject(c.env.DB, id, c.get('user')))) return c.json({ error: 'Access denied.' }, 403);
  const { results } = await c.env.DB.prepare('SELECT * FROM project_messages WHERE project_id = ? ORDER BY created_at ASC')
    .bind(id)
    .all();
  return c.json({ messages: results });
});

app.post('/api/projects/:id/messages', requireAuth, async (c) => {
  const id = c.req.param('id') || '';
  const user = c.get('user');
  if (!(await canAccessProject(c.env.DB, id, user))) return c.json({ error: 'Access denied.' }, 403);
  const { content, messageType } = await c.req.json().catch(() => ({}));
  if (!content?.trim()) return c.json({ error: 'Message content cannot be empty.' }, 400);
  const type = ['message', 'feedback', 'note', 'architecture'].includes(messageType) ? messageType : 'message';
  await c.env.DB.prepare(
    `INSERT INTO project_messages (id, project_id, sender_id, sender_role, sender_name, message_type, content, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(crypto.randomUUID(), id, user.id, user.role, user.fullName, type, content.trim(), new Date().toISOString())
    .run();
  return c.json({ success: true }, 201);
});

// ==========================================
// CLIENT REVIEWS ROUTES
// ==========================================
const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  projectName: z.string().max(120).optional(),
  reviewText: z.string().min(10, 'Review must be at least 10 characters long').max(1000),
});

app.get('/api/reviews', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM reviews ORDER BY created_at DESC').all();
  return c.json({ reviews: results });
});

app.post('/api/reviews', requireAuth, async (c) => {
  const user = c.get('user');
  if (user.role !== 'client') {
    return c.json({ error: 'Only verified client accounts can post reviews.' }, 403);
  }
  const body = await c.req.json().catch(() => ({}));
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.errors[0].message }, 400);

  const client = await c.env.DB.prepare(
    "SELECT id, full_name, organization, COALESCE(client_status, 'active') as client_status FROM users WHERE id = ? AND role = 'client'"
  )
    .bind(user.id)
    .first<any>();

  if (!client || client.client_status === 'inactive') {
    return c.json({ error: 'Active client account required to post reviews.' }, 403);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const { rating, projectName, reviewText } = parsed.data;

  await c.env.DB.prepare(
    `INSERT INTO reviews (id, client_id, client_name, organization, project_name, rating, review_text, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, client.id, client.full_name, client.organization || null, projectName?.trim() || null, rating, reviewText.trim(), now)
    .run();

  await logAudit(c.env.DB, {
    userId: client.id,
    action: 'CLIENT_REVIEW_POSTED',
    entityType: 'REVIEW',
    entityId: id,
    details: { rating, projectName },
    ipAddress: c.req.header('cf-connecting-ip') || '',
  });

  return c.json(
    {
      success: true,
      review: {
        id,
        client_id: client.id,
        client_name: client.full_name,
        organization: client.organization || null,
        project_name: projectName?.trim() || null,
        rating,
        review_text: reviewText.trim(),
        created_at: now,
      },
      message: 'Thank you! Your review has been published.',
    },
    201
  );
});

app.delete('/api/reviews/:id', requireAdmin, async (c) => {
  const id = c.req.param('id') || '';
  const existing = await c.env.DB.prepare('SELECT id FROM reviews WHERE id = ?').bind(id).first();
  if (!existing) return c.json({ error: 'Review not found.' }, 404);
  await c.env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
  await logAudit(c.env.DB, {
    userId: c.get('user').id,
    action: 'ADMIN_DELETED_REVIEW',
    entityType: 'REVIEW',
    entityId: id,
    ipAddress: c.req.header('cf-connecting-ip') || '',
  });
  return c.json({ success: true, message: 'Review deleted successfully.' });
});

// Catch-all 404 for unmatched /api/*
app.all('/api/*', (c) => c.json({ error: 'The requested API route does not exist.' }, 404));

// Fallback to Cloudflare Static Assets (SPA)
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
