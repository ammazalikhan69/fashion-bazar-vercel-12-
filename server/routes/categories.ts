import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { readJson, writeJson } from "../lib/storage";
import { requireAuth } from "../middleware/auth";
import { cache, TTL } from "../lib/cache";

interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  status: "active" | "draft";
  order: number;
  createdAt: string;
}

const CACHE_KEY = "categories:all";

function getAllCategories(): Category[] {
  const cached = cache.get<Category[]>(CACHE_KEY);
  if (cached) return cached;
  const data = readJson<Category[]>("categories.json");
  cache.set(CACHE_KEY, data, TTL.CATEGORIES);
  return data;
}

const router = Router();

router.get("/", (_req, res) => {
  try {
    const cats = getAllCategories();
    res.set("Cache-Control", "public, max-age=300, stale-while-revalidate=600");
    res.json(cats.filter((c) => c.status === "active").sort((a, b) => a.order - b.order));
  } catch {
    res.status(500).json({ error: "Failed to load categories" });
  }
});

router.get("/all", requireAuth, (_req, res) => {
  try {
    res.json(getAllCategories());
  } catch {
    res.status(500).json({ error: "Failed to load categories" });
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    const cats = readJson<Category[]>("categories.json");
    const body = req.body as Partial<Category>;
    const cat: Category = {
      id: `cat-${uuidv4().slice(0, 8)}`,
      name: body.name || "",
      slug: body.slug || (body.name || "").toLowerCase().replace(/\s+/g, "-"),
      description: body.description || "",
      image: body.image || "",
      status: body.status || "active",
      order: body.order ?? cats.length + 1,
      createdAt: new Date().toISOString(),
    };
    cats.push(cat);
    writeJson("categories.json", cats);
    cache.invalidate(CACHE_KEY);
    res.status(201).json(cat);
  } catch {
    res.status(500).json({ error: "Failed to create category" });
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const cats = readJson<Category[]>("categories.json");
    const idx = cats.findIndex((c) => c.id === req.params.id);
    if (idx === -1) { res.status(404).json({ error: "Not found" }); return; }
    cats[idx] = { ...cats[idx], ...req.body as Partial<Category>, id: cats[idx].id };
    writeJson("categories.json", cats);
    cache.invalidate(CACHE_KEY);
    res.json(cats[idx]);
  } catch {
    res.status(500).json({ error: "Failed to update category" });
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const cats = readJson<Category[]>("categories.json");
    const filtered = cats.filter((c) => c.id !== req.params.id);
    if (filtered.length === cats.length) { res.status(404).json({ error: "Not found" }); return; }
    writeJson("categories.json", filtered);
    cache.invalidate(CACHE_KEY);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to delete category" });
  }
});

export default router;
