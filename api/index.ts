import type { IncomingMessage, ServerResponse } from "node:http";

// Register crash handlers BEFORE any other imports so they're active
// even if module initialisation fails during the dynamic import below.
process.on("uncaughtException", (err) => {
  console.error("[api/index] uncaughtException:", err);
});
process.on("unhandledRejection", (reason) => {
  console.error("[api/index] unhandledRejection:", reason);
});

// Cache the app promise so the Express instance is reused across warm invocations.
let appPromise: Promise<import("express").Express> | null = null;

function loadApp(): Promise<import("express").Express> {
  if (!appPromise) {
    appPromise = import("../server/app")
      .then((m) => {
        console.log("[api/index] app loaded successfully");
        return m.default;
      })
      .catch((err) => {
        // Reset so the next cold-start retries the load.
        appPromise = null;
        console.error("[api/index] FATAL — failed to load server/app:", err);
        throw err;
      });
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = await loadApp();
    // Hand off to Express; it is synchronous internally.
    app(req as never, res as never);
  } catch (err) {
    console.error("[api/index] handler error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          success: false,
          message: err instanceof Error ? err.message : "Server initialisation failed",
          stack: process.env.NODE_ENV !== "production" && err instanceof Error ? err.stack : undefined,
        })
      );
    }
  }
}
