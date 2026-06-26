import { Router } from "express";
import { readJson, writeJson } from "../lib/storage";
import { requireAuth } from "../middleware/auth";
import { cache, TTL } from "../lib/cache";

interface HomepageConfig {
  heroTitle: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroCtaLink: string;
  heroBanners: string[];
  featuredProductIds: string[];
  trendingProductIds: string[];
  bestSellerProductIds: string[];
  newArrivalProductIds: string[];
  showHero: boolean;
  showCategories: boolean;
  showFeatured: boolean;
  showTrending: boolean;
  showBestSellers: boolean;
  showNewArrivals: boolean;
  showReviews: boolean;
  showStats: boolean;
  showNewsletter: boolean;
  showPromoBanner: boolean;
}

const CACHE_KEY = "homepage:config";

const router = Router();

router.get("/", (_req, res) => {
  try {
    const cached = cache.get<HomepageConfig>(CACHE_KEY);
    if (cached) {
      res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
      res.json(cached);
      return;
    }
    const data = readJson<HomepageConfig>("homepage.json");
    cache.set(CACHE_KEY, data, TTL.HOMEPAGE);
    res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    res.json(data);
  } catch {
    res.status(500).json({ error: "Failed to load homepage config" });
  }
});

router.put("/", requireAuth, (req, res) => {
  try {
    const current = readJson<HomepageConfig>("homepage.json");
    const updated = { ...current, ...req.body as Partial<HomepageConfig> };
    writeJson("homepage.json", updated);
    cache.invalidate(CACHE_KEY);
    res.json(updated);
  } catch {
    res.status(500).json({ error: "Failed to update homepage config" });
  }
});

export default router;
