import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import router from "./routes/index";
import { ensureDirs, UPLOADS_DIR } from "./lib/storage";

console.log("[server/app] initialising Express application");

try {
  ensureDirs();
  console.log("[server/app] upload directories ready");
} catch (err) {
  console.error("[server/app] ensureDirs failed (non-fatal):", err);
}

const app: Express = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use("/uploads", express.static(UPLOADS_DIR));

app.use("/api", router);

// Catch-all 404 for unmatched /api routes
app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({ success: false, message: "API route not found" });
});

// Global error handler — must have 4 params for Express to treat it as error middleware
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[express error]", err);
  const message = err instanceof Error ? err.message : "Internal server error";
  const stack =
    process.env.NODE_ENV !== "production" && err instanceof Error ? err.stack : undefined;
  if (!res.headersSent) {
    res.status(500).json({ success: false, message, stack });
  }
});

console.log("[server/app] Express application ready");

export default app;
