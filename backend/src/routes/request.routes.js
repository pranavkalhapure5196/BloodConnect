import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
const groups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

router.post("/", requireAuth, requireRole("RECIPIENT"), async (req, res, next) => {
  try {
    const schema = z.object({
      patientName: z.string().trim().min(2).max(100),
      bloodGroup: z.enum(groups),
      unitsNeeded: z.number().int().min(1).max(20),
      hospitalName: z.string().trim().min(2).max(150),
      city: z.string().trim().min(2).max(100),
      urgency: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
      contactPhone: z.string().trim().min(8).max(20),
      notes: z.string().trim().max(1000).optional()
    });
    const data = schema.parse(req.body);
    const [result] = await pool.execute(
      `INSERT INTO blood_requests
       (created_by, patient_name, blood_group, units_needed, hospital_name, city, urgency, contact_phone, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, data.patientName, data.bloodGroup, data.unitsNeeded, data.hospitalName, data.city,
       data.urgency, data.contactPhone, data.notes || null]
    );
    res.status(201).json({ id: result.insertId, message: "Blood request submitted for review." });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.get("/mine", requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, patient_name AS patientName, blood_group AS bloodGroup, units_needed AS unitsNeeded,
       hospital_name AS hospitalName, city, urgency, status, created_at AS createdAt
       FROM blood_requests WHERE created_by = ? ORDER BY created_at DESC`,
      [req.user.id]
    );
    res.json({ requests: rows });
  } catch (error) { next(error); }
});

export default router;
