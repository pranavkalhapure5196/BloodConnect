import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth, requireRole("ADMIN"));

router.get("/dashboard", async (req, res, next) => {
  try {
    const [[users]] = await pool.query("SELECT COUNT(*) AS totalUsers FROM users WHERE role <> 'ADMIN'");
    const [[donors]] = await pool.query(
      "SELECT COUNT(*) AS totalDonors FROM donor_profiles dp JOIN users u ON u.id = dp.user_id WHERE u.role = 'DONOR'"
    );
    const [[requests]] = await pool.query("SELECT COUNT(*) AS openRequests FROM blood_requests WHERE status IN ('PENDING','APPROVED')");
    const [[appointments]] = await pool.query("SELECT COUNT(*) AS upcomingAppointments FROM appointments WHERE status IN ('PENDING','CONFIRMED') AND scheduled_at >= NOW()");
    res.json({ ...users, ...donors, ...requests, ...appointments });
  } catch (error) { next(error); }
});

router.get("/requests", async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, patient_name AS patientName, blood_group AS bloodGroup, units_needed AS unitsNeeded,
       hospital_name AS hospitalName, city, urgency, status, contact_phone AS contactPhone,
       created_at AS createdAt
       FROM blood_requests ORDER BY created_at DESC LIMIT 200`
    );
    res.json({ requests: rows });
  } catch (error) { next(error); }
});

router.patch("/requests/:id/status", async (req, res, next) => {
  let connection;
  let transactionStarted = false;
  try {
    const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
    const { status } = z.object({
      status: z.enum(["APPROVED", "FULFILLED", "REJECTED", "CANCELLED"])
    }).parse(req.body);
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [existing] = await connection.execute("SELECT status FROM blood_requests WHERE id = ? FOR UPDATE", [id]);
    if (!existing.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Request not found." });
    }
    const transitions = {
      PENDING: ["APPROVED", "REJECTED", "CANCELLED"],
      APPROVED: ["FULFILLED", "CANCELLED"],
      FULFILLED: [],
      REJECTED: [],
      CANCELLED: []
    };
    if (!transitions[existing[0].status]?.includes(status)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ message: "That request status transition is not allowed." });
    }
    const [result] = await connection.execute("UPDATE blood_requests SET status = ? WHERE id = ?", [status, id]);
    if (!result.affectedRows) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Request not found." });
    }
    await connection.commit();
    transactionStarted = false;
    res.json({ message: "Request status updated." });
  } catch (error) {
    if (connection && transactionStarted) await connection.rollback();
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  } finally {
    connection?.release();
  }
});

router.get("/users", async (req, res, next) => {
  try {
    const [users] = await pool.query(
      `SELECT id, name, email, phone, role, is_active AS isActive, created_at AS createdAt
       FROM users WHERE role <> 'ADMIN' ORDER BY created_at DESC LIMIT 200`
    );
    res.json({ users });
  } catch (error) { next(error); }
});

router.get("/donors", async (req, res, next) => {
  try {
    const [donors] = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, u.is_active AS isActive,
       dp.blood_group AS bloodGroup, dp.city, dp.state, dp.is_available AS isAvailable,
       dp.last_donation_date AS lastDonation,
       COUNT(dr.id) AS totalDonations
       FROM users u
       JOIN donor_profiles dp ON dp.user_id = u.id
       LEFT JOIN donation_records dr ON dr.donor_id = u.id
       WHERE u.role = 'DONOR'
       GROUP BY u.id, u.name, u.email, u.phone, u.is_active, dp.blood_group,
       dp.city, dp.state, dp.is_available, dp.last_donation_date
       ORDER BY u.created_at DESC LIMIT 200`
    );
    res.json({ donors });
  } catch (error) { next(error); }
});

router.patch("/users/:id/status", async (req, res, next) => {
  try {
    const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    if (id === Number(req.user.id) && !isActive) {
      return res.status(400).json({ message: "You cannot deactivate your own administrator account." });
    }
    const [existing] = await pool.execute("SELECT id FROM users WHERE id = ? AND role <> 'ADMIN'", [id]);
    if (!existing.length) return res.status(404).json({ message: "User not found." });
    await pool.execute(
      "UPDATE users SET is_active = ? WHERE id = ? AND role <> 'ADMIN'",
      [isActive, id]
    );
    res.json({ message: "User status updated." });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.get("/hospitals", async (req, res, next) => {
  try {
    const [hospitals] = await pool.query(
      `SELECT id, name, address, city, state, phone, email,
       is_verified AS isVerified, is_active AS isActive
       FROM hospitals ORDER BY created_at DESC LIMIT 200`
    );
    res.json({ hospitals });
  } catch (error) { next(error); }
});

router.get("/appointments", async (req, res, next) => {
  try {
    const [appointments] = await pool.query(
      `SELECT a.id, a.scheduled_at AS scheduledAt, a.status, a.notes,
       u.name AS donorName, u.email AS donorEmail, u.phone AS donorPhone,
       h.name AS hospitalName, h.city
       FROM appointments a
       JOIN users u ON u.id = a.donor_id
       JOIN hospitals h ON h.id = a.hospital_id
       ORDER BY a.scheduled_at DESC LIMIT 200`
    );
    res.json({ appointments });
  } catch (error) { next(error); }
});

router.post("/hospitals", async (req, res, next) => {
  try {
    const data = z.object({
      name: z.string().trim().min(2).max(150),
      address: z.string().trim().min(3).max(255),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(100),
      phone: z.string().trim().max(20).optional(),
      email: z.string().trim().email().max(190).optional()
    }).parse(req.body);
    const [result] = await pool.execute(
      `INSERT INTO hospitals (name, address, city, state, phone, email, is_verified, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 0, 1)`,
      [data.name, data.address, data.city, data.state, data.phone || null, data.email || null]
    );
    res.status(201).json({ id: result.insertId, message: "Hospital added and awaits verification." });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.patch("/hospitals/:id", async (req, res, next) => {
  try {
    const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
    const updates = z.object({
      isVerified: z.boolean().optional(),
      isActive: z.boolean().optional()
    }).refine((value) => value.isVerified !== undefined || value.isActive !== undefined).parse(req.body);
    const [existing] = await pool.execute("SELECT id FROM hospitals WHERE id = ?", [id]);
    if (!existing.length) return res.status(404).json({ message: "Hospital not found." });
    await pool.execute(
      `UPDATE hospitals
       SET is_verified = COALESCE(?, is_verified), is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [updates.isVerified ?? null, updates.isActive ?? null, id]
    );
    res.json({ message: "Hospital status updated." });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.patch("/appointments/:id/status", async (req, res, next) => {
  let connection;
  let transactionStarted = false;
  try {
    const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(req.params);
    const { status } = z.object({
      status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED"])
    }).parse(req.body);
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [existing] = await connection.execute(
      "SELECT status FROM appointments WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!existing.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Appointment not found." });
    }
    const transitions = {
      PENDING: ["CONFIRMED", "CANCELLED"],
      CONFIRMED: ["COMPLETED", "CANCELLED"],
      COMPLETED: [],
      CANCELLED: []
    };
    if (!transitions[existing[0].status]?.includes(status)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ message: "That appointment status transition is not allowed." });
    }
    await connection.execute("UPDATE appointments SET status = ? WHERE id = ?", [status, id]);
    await connection.commit();
    transactionStarted = false;
    res.json({ message: "Appointment status updated." });
  } catch (error) {
    if (connection && transactionStarted) await connection.rollback();
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  } finally {
    connection?.release();
  }
});

export default router;
