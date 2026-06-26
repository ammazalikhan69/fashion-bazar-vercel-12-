export const logger = {
  info: (obj: unknown, msg?: string) => {
    if (msg) console.log(`[INFO] ${msg}`, typeof obj === "object" ? obj : "");
    else console.log("[INFO]", obj);
  },
  error: (obj: unknown, msg?: string) => {
    if (msg) console.error(`[ERROR] ${msg}`, typeof obj === "object" ? obj : "");
    else console.error("[ERROR]", obj);
  },
  warn: (obj: unknown, msg?: string) => {
    if (msg) console.warn(`[WARN] ${msg}`, typeof obj === "object" ? obj : "");
    else console.warn("[WARN]", obj);
  },
};
