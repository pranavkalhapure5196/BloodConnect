import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.post("/", requireAuth, requireRole("DONOR"), async (req, res, next) => {
  try {
    const schema = z.object({
      hospitalId: z.number().int().positive(),
      scheduledAt: z.string().datetime(),
      notes: z.string().trim().max(500).optional()
    });
    const data = schema.parse(req.body);
    const scheduledAt = new Date(data.scheduledAt);
    if (scheduledAt.getTime() <= Date.now()) {
      return res.status(400).json({ message: "Appointment must be scheduled for a future date and time." });
    }

    const connection = await pool.getConnection();
    let transactionStarted = false;
    let result;
    try {
      await connection.beginTransaction();
      transactionStarted = true;
      const [hospitals] = await connection.execute(
        "SELECT id FROM hospitals WHERE id = ? AND is_verified = 1 AND is_active = 1 FOR UPDATE",
        [data.hospitalId]
      );
      if (!hospitals.length) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(404).json({ message: "Verified hospital not found." });
      }
      [result] = await connection.execute(
        "INSERT INTO appointments (donor_id, hospital_id, scheduled_at, notes) VALUES (?, ?, ?, ?)",
        [req.user.id, data.hospitalId, scheduledAt, data.notes || null]
      );
      await connection.commit();
      transactionStarted = false;
    } catch (error) {
      if (transactionStarted) await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    res.status(201).json({ id: result.insertId, message: "Appointment request submitted." });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.get("/mine", requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT a.id, a.scheduled_at AS scheduledAt, a.status, a.notes,
       h.name AS hospitalName, h.city
       FROM appointments a JOIN hospitals h ON h.id = a.hospital_id
       WHERE a.donor_id = ? ORDER BY a.scheduled_at DESC`,
      [req.user.id]
    );
    res.json({ appointments: rows });
  } catch (error) { next(error); }
});

router.patch("/:id/status", requireAuth, requireRole("DONOR"), async (req, res, next) => {
  try {
    const params = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
    const body = z.object({ status: z.literal("CANCELLED") }).parse(req.body);
    const [result] = await pool.execute(
      "UPDATE appointments SET status = ? WHERE id = ? AND donor_id = ? AND status = 'PENDING'",
      [body.status, params.id, req.user.id]
    );
    if (!result.affectedRows) {
      const [rows] = await pool.execute(
        "SELECT status FROM appointments WHERE id = ? AND donor_id = ?",
        [params.id, req.user.id]
      );
      if (!rows.length) return res.status(404).json({ message: "Appointment not found." });
      return res.status(409).json({ message: "Only pending appointments can be cancelled." });
    }
    res.json({ message: "Appointment cancelled." });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

export default router;
