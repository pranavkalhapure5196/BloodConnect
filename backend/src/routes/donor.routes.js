import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

router.get("/profile", requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT dp.blood_group, dp.date_of_birth, dp.city, dp.state, dp.is_available,
       dp.last_donation_date, u.phone
       FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
       WHERE dp.user_id = ?`,
      [req.user.id]
    );
    res.json({ profile: rows[0] || null });
  } catch (error) { next(error); }
});

router.put("/profile", requireAuth, requireRole("DONOR"), async (req, res, next) => {
  try {
    const schema = z.object({
      bloodGroup: z.enum(bloodGroups),
      dateOfBirth: z.string().date().optional().or(z.literal("")),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(100),
      isAvailable: z.boolean().default(true),
      phone: z.string().trim().min(8).max(20).optional()
    });
    const data = schema.parse(req.body);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      if (data.phone !== undefined) {
        await connection.execute("UPDATE users SET phone = ? WHERE id = ?", [data.phone, req.user.id]);
      }
      await connection.execute(
        `INSERT INTO donor_profiles (user_id, blood_group, date_of_birth, city, state, is_available)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE blood_group=VALUES(blood_group), date_of_birth=VALUES(date_of_birth),
         city=VALUES(city), state=VALUES(state), is_available=VALUES(is_available)`,
        [req.user.id, data.bloodGroup, data.dateOfBirth || null, data.city, data.state, data.isAvailable]
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    res.json({ message: "Donor profile saved." });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.get("/matching", requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      bloodGroup: z.enum(bloodGroups),
      city: z.string().trim().min(2).max(100)
    });
    const query = schema.parse(req.query);
    // Do not expose donor names, phone numbers, email addresses, or exact addresses publicly.
    const [[count]] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
       WHERE dp.blood_group = ? AND dp.city = ? AND dp.is_available = 1 AND u.is_active = 1`,
      [query.bloodGroup, query.city]
    );
    const [rows] = await pool.execute(
      `SELECT dp.blood_group AS bloodGroup, dp.city, dp.state
       FROM donor_profiles dp JOIN users u ON u.id = dp.user_id
       WHERE dp.blood_group = ? AND dp.city = ? AND dp.is_available = 1 AND u.is_active = 1
       ORDER BY dp.updated_at DESC LIMIT 100`,
      [query.bloodGroup, query.city]
    );
    res.json({ count: count.count, donors: rows });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

export default router;
