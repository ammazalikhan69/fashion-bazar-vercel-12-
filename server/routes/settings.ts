import { Router } from "express";
import bcryptjs from "bcryptjs";
import { readJson, writeJson } from "../lib/storage";
import { requireAuth } from "../middleware/auth";
import { cache, TTL } from "../lib/cache";

interface Settings {
  storeName: string;
  whatsappNumber: string;
  supportEmail?: string;
  address?: string;
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  metaTitle?: string;
  metaDescription?: string;
  keywords?: string;
  logo?: string;
  favicon?: string;
  adminUsername: string;
  adminPasswordHash: string;
  announcementEnabled: boolean;
  announcementText?: string;
  announcementBgColor?: string;
  announcementTextColor?: string;
  announcementCtaText?: string;
  announcementCtaLink?: string;
}

const CACHE_KEY = "settings:public";

const router = Router();

router.get("/", (_req, res) => {
  try {
    const cached = cache.get<Omit<Settings, "adminPasswordHash">>(CACHE_KEY);
    if (cached) {
      res.set("Cache-Control", "public, max-age=600, stale-while-revalidate=1200");
      res.json(cached);
      return;
    }
    const s = readJson<Settings>("settings.json");
    const { adminPasswordHash: _ph, ...safe } = s;
    cache.set(CACHE_KEY, safe, TTL.SETTINGS);
    res.set("Cache-Control", "public, max-age=600, stale-while-revalidate=1200");
    res.json(safe);
  } catch {
    res.status(500).json({ error: "Failed to load settings" });
  }
});

router.put("/", requireAuth, async (req, res) => {
  try {
    const current = readJson<Settings>("settings.json");
    const body = req.body as Partial<Settings & { newPassword?: string }>;
    const { newPassword, adminPasswordHash: _ph, ...updates } = body;
    const updated: Settings = { ...current, ...updates, adminPasswordHash: current.adminPasswordHash };
    if (newPassword && newPassword.length >= 6) {
      updated.adminPasswordHash = await bcryptjs.hash(newPassword, 10);
    }
    writeJson("settings.json", updated);
    cache.invalidate(CACHE_KEY);
    const { adminPasswordHash: __ph, ...safe } = updated;
    res.json(safe);
  } catch {
    res.status(500).json({ error: "Failed to update settings" });
  }
});

export default router;
