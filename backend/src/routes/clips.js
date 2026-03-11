// backend/src/routes/clips.js
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../utils/db.js';
import { validateBody } from '../middleware/validate.js';

export const clipsRouter = Router();

// GET /api/clips/:jobId — all clips for a job
clipsRouter.get('/:jobId', async (req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT c.* FROM clips c
       JOIN jobs j ON j.id = c.job_id
       WHERE c.job_id = $1 AND j.user_id = $2
       ORDER BY c.viral_score DESC`,
      [req.params.jobId, req.user.id]
    );
    res.json({ clips: rows });
  } catch (err) { next(err); }
});

// PATCH /api/clips/:id — update title, favorite, published
const updateSchema = z.object({
  custom_title:  z.string().max(300).optional(),
  is_favorite:   z.boolean().optional(),
  is_published:  z.boolean().optional(),
}).strict();

clipsRouter.patch('/:id', validateBody(updateSchema), async (req, res, next) => {
  try {
    const fields = Object.entries(req.body);
    if (!fields.length) return res.status(400).json({ error: 'Nothing to update' });

    const setClauses = fields.map(([k], i) => `${k} = $${i + 1}`).join(', ');
    const values = [...fields.map(([, v]) => v), req.params.id, req.user.id];

    const { rows: [clip] } = await db.query(
      `UPDATE clips SET ${setClauses}, updated_at = NOW()
       WHERE id = $${fields.length + 1}
         AND user_id = $${fields.length + 2}
       RETURNING *`,
      values
    );
    if (!clip) return res.status(404).json({ error: 'Clip not found' });
    res.json({ clip });
  } catch (err) { next(err); }
});

// DELETE /api/clips/:id
clipsRouter.delete('/:id', async (req, res, next) => {
  try {
    const { rows: [clip] } = await db.query(
      'DELETE FROM clips WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (!clip) return res.status(404).json({ error: 'Not found' });
    res.json({ deleted: true });
  } catch (err) { next(err); }
});
