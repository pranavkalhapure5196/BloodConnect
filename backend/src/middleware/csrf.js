import { timingSafeEqual } from "node:crypto";

const csrfCookieName = () => `${process.env.COOKIE_NAME || "bloodconnect_session"}_csrf`;

export function csrfCookieOptions() {
  return {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 2 * 60 * 60 * 1000
  };
}

export function csrfProtection(req, res, next) {
  const allowedOrigin = new URL(process.env.FRONTEND_ORIGIN || "http://localhost:5173").origin;
  const origin = req.get("origin");
  const cookieToken = req.cookies?.[csrfCookieName()];
  const headerToken = req.get("x-csrf-token");

  if (origin !== allowedOrigin) {
    return res.status(403).json({ message: "Request origin is not allowed." });
  }
  if (
    typeof cookieToken !== "string" ||
    typeof headerToken !== "string" ||
    cookieToken.length !== 64 ||
    headerToken.length !== 64 ||
    !/^[a-f0-9]{64}$/.test(cookieToken) ||
    !/^[a-f0-9]{64}$/.test(headerToken) ||
    !timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken))
  ) {
    return res.status(403).json({ message: "CSRF token is missing or invalid. Refresh and try again." });
  }
  next();
}
