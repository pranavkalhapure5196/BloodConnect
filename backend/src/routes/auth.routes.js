import { randomBytes } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { pool } from "../config/db.js";
import { requireAuth, cookieOptions } from "../middleware/auth.js";
import { csrfCookieOptions } from "../middleware/csrf.js";

const router = Router();
const cookieName = () => process.env.COOKIE_NAME || "bloodconnect_session";
const csrfCookieName = () => `${cookieName()}_csrf`;

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(190),
  password: z.string().min(8).max(72),
  phone: z.string().trim().max(20).optional().or(z.literal(""))
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(72)
});

function issueSession(user, res) {
  const token = jwt.sign(
    { role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { subject: String(user.id), expiresIn: "7d", issuer: "bloodconnect-api" }
  );
  res.cookie(cookieName(), token, cookieOptions());
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role };
}

router.get("/csrf", (req, res) => {
  const existingToken = req.cookies?.[csrfCookieName()];
  const csrfToken = typeof existingToken === "string" && /^[a-f0-9]{64}$/.test(existingToken)
    ? existingToken
    : randomBytes(32).toString("hex");
  res.set("Cache-Control", "no-store");
  res.cookie(csrfCookieName(), csrfToken, csrfCookieOptions());
  res.json({ csrfToken });
});

router.post("/register", async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const [existing] = await pool.execute("SELECT id FROM users WHERE email = ?", [data.email.toLowerCase()]);
    if (existing.length) return res.status(409).json({ message: "An account with this email already exists." });

    const passwordHash = await bcrypt.hash(data.password, 12);
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password_hash, phone, role) VALUES (?, ?, ?, ?, 'USER')",
      [data.name, data.email.toLowerCase(), passwordHash, data.phone || null]
    );
    const user = { id: result.insertId, name: data.name, email: data.email.toLowerCase(), phone: data.phone || null, role: "USER" };
    issueSession(user, res);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "An account with this email already exists." });
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const [rows] = await pool.execute(
      "SELECT id, name, email, phone, role, password_hash, is_active FROM users WHERE email = ? LIMIT 1",
      [data.email.toLowerCase()]
    );
    const user = rows[0];
    if (!user || !user.is_active || !(await bcrypt.compare(data.password, user.password_hash))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }
    await pool.execute("UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?", [user.id]);
    issueSession(user, res);
    res.json({ user: publicUser(user) });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try { res.json({ user: publicUser(req.user) }); }
  catch (error) { next(error); }
});

router.patch("/role", requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({ role: z.enum(["DONOR", "RECIPIENT"]) });
    const { role } = schema.parse(req.body);
    if (req.user.role === "ADMIN") return res.status(403).json({ message: "Administrator role cannot be changed here." });
    await pool.execute("UPDATE users SET role = ? WHERE id = ? AND is_active = 1", [role, req.user.id]);
    const [rows] = await pool.execute("SELECT id, name, email, phone, role FROM users WHERE id = ?", [req.user.id]);
    issueSession(rows[0], res);
    res.json({ user: publicUser(rows[0]) });
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: error.issues[0].message });
    next(error);
  }
});

router.post("/logout", (req, res) => {
  res.clearCookie(cookieName(), { ...cookieOptions(), maxAge: undefined });
  res.status(204).end();
});

export default router;
