import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { query, queryOne, run } from '../db';
import { requireAuth, requireAdmin, AuthenticatedRequest } from '../middleware/auth';
import { logAuditEvent } from '../services/audit';

export const reviewsRouter = Router();

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  projectName: z.string().max(120).optional(),
  reviewText: z.string().min(10, 'Review must be at least 10 characters long').max(1000),
});

// GET /api/reviews (Public: returns all client reviews)
reviewsRouter.get('/', (_req: Request, res: Response) => {
  try {
    const reviews = query<any>('SELECT * FROM reviews ORDER BY created_at DESC');
    res.json({ reviews });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve reviews.' });
  }
});

// POST /api/reviews (Client only: only admin-provisioned clients can post reviews)
reviewsRouter.post('/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    if (req.user?.role !== 'client') {
      res.status(403).json({ error: 'Only verified client accounts can post client reviews.' });
      return;
    }

    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.errors[0].message });
      return;
    }

    const client = queryOne<{ id: string; full_name: string; organization?: string; client_status?: string }>(
      "SELECT id, full_name, organization, COALESCE(client_status, 'active') as client_status FROM users WHERE id = ? AND role = 'client'",
      [req.user.id]
    );

    if (!client || client.client_status === 'inactive') {
      res.status(403).json({ error: 'Active client account required to post reviews.' });
      return;
    }

    const id = uuidv4();
    const now = new Date().toISOString();
    const { rating, projectName, reviewText } = parsed.data;

    run(
      `INSERT INTO reviews (id, client_id, client_name, organization, project_name, rating, review_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, client.id, client.full_name, client.organization || null, projectName?.trim() || null, rating, reviewText.trim(), now]
    );

    logAuditEvent({
      userId: client.id,
      action: 'CLIENT_REVIEW_POSTED',
      entityType: 'REVIEW',
      entityId: id,
      details: { rating, projectName },
      ipAddress: req.ip,
    });

    res.status(201).json({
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
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

// DELETE /api/reviews/:id (Admin only: delete any review)
reviewsRouter.delete('/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = queryOne('SELECT id FROM reviews WHERE id = ?', [id]);
    if (!existing) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    run('DELETE FROM reviews WHERE id = ?', [id]);
    logAuditEvent({
      userId: req.user!.id,
      action: 'ADMIN_DELETED_REVIEW',
      entityType: 'REVIEW',
      entityId: id,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Review deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete review.' });
  }
});
