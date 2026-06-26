import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { readJson, writeJson } from "../lib/storage";
import { requireAuth } from "../middleware/auth";
import { cache, TTL } from "../lib/cache";

interface Review {
  id: string;
  productId?: string | null;
  customerName: string;
  customerCity: string;
  rating: number;
  text: string;
  customerImage?: string | null;
  isApproved: boolean;
  isFeatured: boolean;
  createdAt: string;
}

const CACHE_KEY = "reviews:all";

function getAllReviews(): Review[] {
  const cached = cache.get<Review[]>(CACHE_KEY);
  if (cached) return cached;
  const data = readJson<Review[]>("reviews.json");
  cache.set(CACHE_KEY, data, TTL.REVIEWS);
  return data;
}

const router = Router();

router.get("/", (req, res) => {
  try {
    let reviews = getAllReviews().filter((r) => r.isApproved);
    if (req.query.featured === "true") reviews = reviews.filter((r) => r.isFeatured);
    if (req.query.productId) reviews = reviews.filter((r) => r.productId === req.query.productId);
    res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    res.json(reviews);
  } catch {
    res.status(500).json({ error: "Failed to load reviews" });
  }
});

router.get("/all", requireAuth, (_req, res) => {
  try {
    res.json(getAllReviews());
  } catch {
    res.status(500).json({ error: "Failed to load reviews" });
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    const reviews = readJson<Review[]>("reviews.json");
    const body = req.body as Partial<Review>;
    const review: Review = {
      id: `rev-${uuidv4().slice(0, 8)}`,
      productId: body.productId || null,
      customerName: body.customerName || "",
      customerCity: body.customerCity || "",
      rating: Number(body.rating) || 5,
      text: body.text || "",
      customerImage: body.customerImage || null,
      isApproved: Boolean(body.isApproved),
      isFeatured: Boolean(body.isFeatured),
      createdAt: new Date().toISOString(),
    };
    reviews.push(review);
    writeJson("reviews.json", reviews);
    cache.invalidate(CACHE_KEY);
    res.status(201).json(review);
  } catch {
    res.status(500).json({ error: "Failed to create review" });
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const reviews = readJson<Review[]>("reviews.json");
    const idx = reviews.findIndex((r) => r.id === req.params.id);
    if (idx === -1) { res.status(404).json({ error: "Not found" }); return; }
    reviews[idx] = { ...reviews[idx], ...req.body as Partial<Review>, id: reviews[idx].id };
    writeJson("reviews.json", reviews);
    cache.invalidate(CACHE_KEY);
    res.json(reviews[idx]);
  } catch {
    res.status(500).json({ error: "Failed to update review" });
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const reviews = readJson<Review[]>("reviews.json");
    const filtered = reviews.filter((r) => r.id !== req.params.id);
    if (filtered.length === reviews.length) { res.status(404).json({ error: "Not found" }); return; }
    writeJson("reviews.json", filtered);
    cache.invalidate(CACHE_KEY);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to delete review" });
  }
});

export default router;
