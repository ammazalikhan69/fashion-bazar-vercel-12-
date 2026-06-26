import { Router } from "express";
import { v4 as uuidv4 } from "uuid";
import { readJson, writeJson } from "../lib/storage";
import { requireAuth } from "../middleware/auth";
import { deleteImageFile } from "../lib/imageProcessor";
import { cache, TTL } from "../lib/cache";

interface Product {
  id: string;
  name: string;
  slug: string;
  category: string;
  price: number;
  oldPrice?: number | null;
  description: string;
  features: string[];
  rating: number;
  reviewCount: number;
  image: string;
  thumbImage?: string;
  mediumImage?: string;
  gallery: string[];
  status: "active" | "draft";
  availability: "available" | "limited" | "soldOut";
  badge?: string;
  isFeatured: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isNew: boolean;
  createdAt: string;
  updatedAt: string;
}

type ProductIndex = Pick<Product, "id" | "name" | "slug" | "price" | "oldPrice" | "image" | "thumbImage" | "mediumImage" | "category" | "rating" | "reviewCount" | "isFeatured" | "isTrending" | "isBestSeller" | "isNew" | "status" | "availability" | "badge">;

const PRODUCTS_CACHE_KEY = "products:all";
const INDEX_CACHE_KEY = "products:index";

function getAllProducts(): Product[] {
  const cached = cache.get<Product[]>(PRODUCTS_CACHE_KEY);
  if (cached) return cached;
  const data = readJson<Product[]>("products.json");
  cache.set(PRODUCTS_CACHE_KEY, data, TTL.PRODUCTS);
  return data;
}

function invalidateProductCache() {
  cache.invalidate(PRODUCTS_CACHE_KEY);
  cache.invalidate(INDEX_CACHE_KEY);
}

const router = Router();

router.get("/", (req, res) => {
  try {
    let products = getAllProducts();
    const { category, featured, trending, bestSeller, isNew, status, availability, q, page, limit } =
      req.query as Record<string, string>;

    if (status) products = products.filter((p) => p.status === status);
    else products = products.filter((p) => p.status === "active");
    if (category) products = products.filter((p) => p.category === category);
    if (featured === "true") products = products.filter((p) => p.isFeatured);
    if (trending === "true") products = products.filter((p) => p.isTrending);
    if (bestSeller === "true") products = products.filter((p) => p.isBestSeller);
    if (isNew === "true") products = products.filter((p) => p.isNew);
    if (availability) products = products.filter((p) => p.availability === availability);
    if (q) {
      const lq = q.toLowerCase();
      products = products.filter(
        (p) => p.name.toLowerCase().includes(lq) || p.description.toLowerCase().includes(lq)
      );
    }

    if (page !== undefined) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit || "12", 10)));
      const total = products.length;
      const pages = Math.ceil(total / limitNum);
      const start = (pageNum - 1) * limitNum;
      const data = products.slice(start, start + limitNum);
      res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      res.json({ data, total, page: pageNum, pages, limit: limitNum });
      return;
    }

    if (limit) {
      products = products.slice(0, parseInt(limit, 10));
    }

    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(products);
  } catch {
    res.status(500).json({ error: "Failed to load products" });
  }
});

router.get("/index", (_req, res) => {
  try {
    const cached = cache.get<ProductIndex[]>(INDEX_CACHE_KEY);
    if (cached) {
      res.set("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
      res.json(cached);
      return;
    }
    const products = getAllProducts();
    const index: ProductIndex[] = products
      .filter((p) => p.status === "active")
      .map(({ id, name, slug, price, oldPrice, image, thumbImage, mediumImage, category, rating, reviewCount, isFeatured, isTrending, isBestSeller, isNew, status, availability, badge }) => ({
        id, name, slug, price, oldPrice, image, thumbImage, mediumImage, category, rating, reviewCount, isFeatured, isTrending, isBestSeller, isNew, status, availability: availability || "available", badge,
      }));
    cache.set(INDEX_CACHE_KEY, index, TTL.PRODUCTS);
    res.set("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    res.json(index);
  } catch {
    res.status(500).json({ error: "Failed to load product index" });
  }
});

router.get("/all", requireAuth, (_req, res) => {
  try {
    const products = getAllProducts();
    res.json(products);
  } catch {
    res.status(500).json({ error: "Failed to load products" });
  }
});

router.get("/:id", (req, res) => {
  try {
    const cacheKey = `product:${req.params.id}`;
    const cached = cache.get<Product>(cacheKey);
    if (cached) {
      res.set("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
      res.json(cached);
      return;
    }
    const products = getAllProducts();
    const product = products.find((p) => p.id === req.params.id || p.slug === req.params.id);
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    cache.set(cacheKey, product, TTL.PRODUCTS);
    res.set("Cache-Control", "public, max-age=120, stale-while-revalidate=600");
    res.json(product);
  } catch {
    res.status(500).json({ error: "Failed to load product" });
  }
});

router.post("/", requireAuth, (req, res) => {
  try {
    const products = readJson<Product[]>("products.json");
    const now = new Date().toISOString();
    const body = req.body as Partial<Product>;
    const product: Product = {
      id: `prod-${uuidv4().slice(0, 8)}`,
      name: body.name || "",
      slug: body.slug || (body.name || "").toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""),
      category: body.category || "men",
      price: Number(body.price) || 0,
      oldPrice: body.oldPrice ? Number(body.oldPrice) : null,
      description: body.description || "",
      features: Array.isArray(body.features) ? body.features : [],
      rating: Number(body.rating) || 5.0,
      reviewCount: Number(body.reviewCount) || 0,
      image: body.image || "",
      thumbImage: body.thumbImage,
      mediumImage: body.mediumImage,
      gallery: Array.isArray(body.gallery) ? body.gallery : [],
      status: body.status || "active",
      availability: body.availability || "available",
      badge: body.badge || "",
      isFeatured: Boolean(body.isFeatured),
      isTrending: Boolean(body.isTrending),
      isBestSeller: Boolean(body.isBestSeller),
      isNew: Boolean(body.isNew),
      createdAt: now,
      updatedAt: now,
    };
    products.push(product);
    writeJson("products.json", products);
    invalidateProductCache();
    res.status(201).json(product);
  } catch {
    res.status(500).json({ error: "Failed to create product" });
  }
});

router.put("/:id", requireAuth, (req, res) => {
  try {
    const products = readJson<Product[]>("products.json");
    const idx = products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const body = req.body as Partial<Product>;
    const updated: Product = {
      ...products[idx],
      ...body,
      id: products[idx].id,
      updatedAt: new Date().toISOString(),
    };
    products[idx] = updated;
    writeJson("products.json", products);
    invalidateProductCache();
    cache.invalidate(`product:${req.params.id}`);
    res.json(updated);
  } catch {
    res.status(500).json({ error: "Failed to update product" });
  }
});

router.delete("/:id", requireAuth, (req, res) => {
  try {
    const products = readJson<Product[]>("products.json");
    const product = products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    if (product.image?.startsWith("/uploads/")) deleteImageFile(product.image);
    for (const img of product.gallery || []) {
      if (img?.startsWith("/uploads/")) deleteImageFile(img);
    }
    const filtered = products.filter((p) => p.id !== req.params.id);
    writeJson("products.json", filtered);
    invalidateProductCache();
    cache.invalidate(`product:${req.params.id}`);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to delete product" });
  }
});

export default router;
