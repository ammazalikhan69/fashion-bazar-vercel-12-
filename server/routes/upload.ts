import { Router } from "express";
import multer from "multer";
import os from "node:os";
import { v4 as uuidv4 } from "uuid";
import { processImage } from "../lib/imageProcessor";
import { requireAuth } from "../middleware/auth";

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

const router = Router();

router.post("/", requireAuth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }
    const folder = (req.body as { folder?: string }).folder || "products";
    const validFolders = ["products", "categories", "banners", "reviews"];
    const safeFolder = validFolders.includes(folder) ? folder : "products";
    const baseName = `${Date.now()}-${uuidv4().slice(0, 8)}`;
    const result = await processImage(req.file.path, safeFolder, baseName);
    res.json({
      url: result.url,
      thumbUrl: result.thumbUrl,
      mediumUrl: result.mediumUrl,
      filename: result.filename,
      size: result.size,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Upload failed" });
  }
});

export default router;
