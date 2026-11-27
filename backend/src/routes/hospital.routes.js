import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", requireAuth, async (req, res, next) => {
  try {
    const query = z.object({
      city: z.string().trim().min(2).max(100).optional()
    }).parse(req.query);
    const [hospitals] = query.city
      ? await pool.execute(
        `SELECT id, name, address, city, state, phone
         FROM hospitals
         WHERE is_verified = 1 AND is_active = 1 AND city = ?
         ORDER BY name`,
        [query.city]
      )
      : await pool.execute(
        `SELECT id, name, address, city, state, phone
         FROM hospitals
         WHERE is_verified = 1 AND is_active = 1
         ORDER BY city, name`
      );
    res.json({ hospitals });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

export default router;
