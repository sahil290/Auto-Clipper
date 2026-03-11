// backend/src/routes/uploads.js
import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { db } from '../utils/db.js';

export const uploadsRouter = Router();

const UPLOAD_DIR = path.join(process.env.STORAGE_PATH ?? './storage', 'uploads');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${req.user.id}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 * 1024 }, // 5 GB
  fileFilter: (req, file, cb) => {
    const allowed = ['.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error(`Unsupported file type: ${ext}`));
  },
});

// POST /api/uploads
uploadsRouter.post('/', upload.single('video'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    // Store upload record in DB so the job route can reference it
    const { rows: [record] } = await db.query(
      `INSERT INTO uploads (user_id, original_name, file_path, file_size)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [req.user.id, req.file.originalname, req.file.path, req.file.size]
    );

    res.status(201).json({
      id:       record.id,
      filename: req.file.originalname,
      size:     req.file.size,
    });
  } catch (err) { next(err); }
});
