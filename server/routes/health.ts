import { Router, type IRouter } from "express";
import fs from "node:fs";
import path from "node:path";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const dataDir = path.join(process.cwd(), "server", "data");
  const files = ["settings.json", "products.json", "categories.json", "reviews.json"];
  const fileStatus: Record<string, boolean> = {};
  for (const f of files) {
    fileStatus[f] = fs.existsSync(path.join(dataDir, f));
  }
  res.json({
    status: "ok",
    env: process.env.VERCEL ? "vercel" : "local",
    cwd: process.cwd(),
    dataDir,
    files: fileStatus,
  });
});

export default router;
