import { Router } from "express";
import bcryptjs from "bcryptjs";
import { readJson, writeJson } from "../lib/storage";
import { createSession, destroySession, isValidSession } from "../middleware/auth";

interface Settings {
  adminUsername: string;
  adminPasswordHash: string;
}

function isSetupComplete(): boolean {
  try {
    const s = readJson<Settings>("settings.json");
    return !!(s.adminUsername && s.adminPasswordHash);
  } catch (err) {
    console.error("[auth] isSetupComplete error:", err);
    return false;
  }
}

const router = Router();

// Returns whether first-run setup is still needed
router.get("/needs-setup", (_req, res) => {
  try {
    res.json({ needsSetup: !isSetupComplete() });
  } catch (err) {
    console.error("[auth/needs-setup] error:", err);
    res.status(500).json({ success: false, message: "Failed to check setup status" });
  }
});

// One-time setup endpoint — only works when no admin is configured
router.post("/setup", async (req, res) => {
  try {
    if (isSetupComplete()) {
      res.status(403).json({ success: false, message: "Admin already configured" });
      return;
    }
    const { username, password } = req.body as { username: string; password: string };
    if (!username || username.length < 3) {
      res.status(400).json({ success: false, message: "Username must be at least 3 characters" });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
      return;
    }
    const hash = await bcryptjs.hash(password, 12);
    const settings = readJson<Settings & Record<string, unknown>>("settings.json");
    settings.adminUsername = username;
    settings.adminPasswordHash = hash;
    writeJson("settings.json", settings);

    const token = createSession();
    res.json({ success: true, token, username });
  } catch (err) {
    console.error("[auth/setup] error:", err);
    res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : "Setup failed",
      stack: process.env.NODE_ENV !== "production" && err instanceof Error ? err.stack : undefined,
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    // Allow env-var override so credentials can be set in Vercel dashboard
    // without relying on the bundled settings.json.
    const envUsername = process.env.ADMIN_USERNAME;
    const envPasswordHash = process.env.ADMIN_PASSWORD_HASH;

    let adminUsername: string;
    let adminPasswordHash: string;

    if (envUsername && envPasswordHash) {
      // Env-var path — works even if settings.json is unavailable.
      adminUsername = envUsername;
      adminPasswordHash = envPasswordHash;
      console.log("[auth/login] using credentials from environment variables");
    } else if (isSetupComplete()) {
      // JSON-file path — standard flow.
      const settings = readJson<Settings>("settings.json");
      adminUsername = settings.adminUsername;
      adminPasswordHash = settings.adminPasswordHash;
    } else {
      console.warn("[auth/login] admin not configured and no env vars set");
      res.status(403).json({
        success: false,
        message: "Admin not configured. Please complete setup first.",
      });
      return;
    }

    const { username, password } = req.body as { username?: string; password?: string };

    if (!username || !password) {
      res.status(400).json({ success: false, message: "Username and password required" });
      return;
    }

    if (username !== adminUsername) {
      res.status(401).json({ success: false, message: "Invalid credentials" });
      return;
    }

    const valid = await bcryptjs.compare(password, adminPasswordHash);
    if (!valid) {
      res.status(401).json({ success: false, message: "Invalid credentials" });
      return;
    }

    const token = createSession();
    console.log("[auth/login] login successful for:", username);
    res.json({ success: true, token, username });
  } catch (err) {
    console.error("[auth/login] error:", err);
    res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : "Login failed",
      stack: process.env.NODE_ENV !== "production" && err instanceof Error ? err.stack : undefined,
    });
  }
});

router.post("/logout", (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      destroySession(authHeader.slice(7));
    }
    res.json({ success: true });
  } catch (err) {
    console.error("[auth/logout] error:", err);
    res.status(500).json({ success: false, message: "Logout failed" });
  }
});

router.get("/me", (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({ authenticated: false });
      return;
    }
    const token = authHeader.slice(7);
    if (isValidSession(token)) {
      res.json({ authenticated: true });
    } else {
      res.status(401).json({ authenticated: false });
    }
  } catch (err) {
    console.error("[auth/me] error:", err);
    res.status(500).json({ authenticated: false, message: "Session check failed" });
  }
});

export default router;
