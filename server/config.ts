import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export interface Config { packsDirs: string[]; dataDir: string; port: number; host: string; allowedHosts: string[]; webDir: string }

/** Reads .env in the repo root (without overriding real environment variables), then the environment. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const envFile = path.join(repoRoot, ".env");
  if (env === process.env && fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const resolve = (p: string) => path.resolve(repoRoot, p);
  return {
    packsDirs: (env.EXAMCOMMONS_PACKS_DIR || "./packs").split(":").filter(Boolean).map(resolve),
    dataDir: resolve(env.EXAMCOMMONS_DATA_DIR || "./data"),
    port: Number(env.EXAMCOMMONS_PORT) || 5317,
    // Loopback unless told otherwise: a container must listen on all interfaces to be reachable.
    host: env.EXAMCOMMONS_HOST || "127.0.0.1",
    allowedHosts: (env.EXAMCOMMONS_ALLOWED_HOSTS || "").split(",").map((host) => host.trim().toLowerCase()).filter(Boolean),
    webDir: path.join(repoRoot, "dist", "web"),
  };
}
