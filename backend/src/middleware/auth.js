import jwt from "jsonwebtoken";
import { pool } from "../config/db.js";
export { csrfCookieOptions, csrfProtection } from "./csrf.js";

const cookieName = () => process.env.COOKIE_NAME || "bloodconnect_session";

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[cookieName()];
  if (!token) return res.status(401).json({ message: "Please sign in to continue." });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "bloodconnect-api"
    });
    const [rows] = await pool.execute(
      "SELECT id, name, email, phone, role FROM users WHERE id = ? AND is_active = 1 LIMIT 1",
      [payload.sub]
    );
    if (!rows[0]) {
      res.clearCookie(cookieName(), cookieOptions());
      return res.status(401).json({ message: "Account not found or disabled." });
    }

    req.user = rows[0];
    next();
  } catch (error) {
    if (error.name !== "JsonWebTokenError" && error.name !== "TokenExpiredError" && error.name !== "NotBeforeError") {
      return next(error);
    }
    res.clearCookie(cookieName(), cookieOptions());
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission to perform this action." });
    }
    next();
  };
}

export function cookieOptions() {
  const production = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: production,
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000
  };
}
