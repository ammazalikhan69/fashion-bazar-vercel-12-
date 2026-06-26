import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSecret(): string {
  return process.env.AUTH_SECRET || "fashion-bazar-hmac-secret-2024";
}

// Creates a self-contained signed token: "<expiry>.<hmac>"
// No server-side storage — works across serverless invocations
export function createSession(_ignored?: string): string {
  const expiry = Date.now() + SESSION_TTL_MS;
  const payload = String(expiry);
  const sig = crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function destroySession(_token: string): void {
  // Stateless tokens can't be revoked server-side.
  // Client-side logout removes the token from localStorage — good enough.
}

export function isValidSession(token: string): boolean {
  try {
    const dotIdx = token.indexOf(".");
    if (dotIdx === -1) return false;
    const expiryStr = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    const expiry = parseInt(expiryStr, 10);
    if (isNaN(expiry) || Date.now() > expiry) return false;
    const expected = crypto
      .createHmac("sha256", getSecret())
      .update(expiryStr)
      .digest("hex");
    if (sig.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const token = authHeader.slice(7);
  if (!isValidSession(token)) {
    res.status(401).json({ error: "Session expired" });
    return;
  }
  next();
}
