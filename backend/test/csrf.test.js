import test from "node:test";
import assert from "node:assert/strict";
import { csrfProtection } from "../src/middleware/csrf.js";

process.env.FRONTEND_ORIGIN = "http://localhost:5173";

function runCsrfCheck({ origin, cookieToken, headerToken }) {
  let statusCode = 200;
  let responseBody;
  let continued = false;
  const csrfCookieName = `${process.env.COOKIE_NAME || "bloodconnect_session"}_csrf`;
  const req = {
    cookies: cookieToken ? { [csrfCookieName]: cookieToken } : {},
    get(name) {
      if (name === "origin") return origin;
      if (name === "x-csrf-token") return headerToken;
      return undefined;
    }
  };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    }
  };

  csrfProtection(req, res, () => { continued = true; });
  return { statusCode, responseBody, continued };
}

test("CSRF protection rejects requests from untrusted origins", () => {
  const result = runCsrfCheck({
    origin: "https://attacker.example",
    cookieToken: "a".repeat(64),
    headerToken: "a".repeat(64)
  });

  assert.equal(result.statusCode, 403);
  assert.equal(result.continued, false);
});

test("CSRF protection rejects missing or mismatched tokens", () => {
  const missing = runCsrfCheck({ origin: "http://localhost:5173" });
  const mismatched = runCsrfCheck({
    origin: "http://localhost:5173",
    cookieToken: "a".repeat(64),
    headerToken: "b".repeat(64)
  });

  assert.equal(missing.statusCode, 403);
  assert.equal(mismatched.statusCode, 403);
  assert.equal(missing.continued, false);
  assert.equal(mismatched.continued, false);
});

test("CSRF protection accepts a matching token from the configured frontend", () => {
  const token = "a".repeat(64);
  const result = runCsrfCheck({
    origin: "http://localhost:5173",
    cookieToken: token,
    headerToken: token
  });

  assert.equal(result.statusCode, 200);
  assert.equal(result.continued, true);
});
