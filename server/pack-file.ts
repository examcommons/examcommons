import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";

/** Every id that becomes part of a file path is checked against this first. */
const ID = /^[A-Za-z0-9._-]+$/;

/**
 * One small JSON file per pack at `<dataDir>/<folder>/<packId>.json`, validated on read and
 * written atomically (temp file, then rename). A file with damaged content counts as absent, with
 * a warning, and is moved aside before a new one takes its name, so nothing is destroyed. A file
 * the system fails to read throws: calling it absent would let the next write replace good data.
 */
export class PackFile<T> {
  private dir: string;
  constructor(dataDir: string, private folder: string, private schema: z.ZodType<T>) {
    this.dir = path.join(dataDir, folder);
  }

  private file(packId: string): string {
    if (!ID.test(packId)) throw new Error("bad pack id");
    return path.join(this.dir, `${packId}.json`);
  }

  private load(packId: string): { found: boolean; value: T | null } {
    let raw: string;
    try {
      raw = fs.readFileSync(this.file(packId), "utf8");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return { found: false, value: null };
      throw e;
    }
    try {
      const r = this.schema.safeParse(JSON.parse(raw));
      if (r.success) return { found: true, value: r.data };
    } catch {
      // not JSON: reported as unreadable by the caller
    }
    return { found: true, value: null };
  }

  read(packId: string): T | null {
    const { found, value } = this.load(packId);
    if (found && value === null) console.warn(`skipping unreadable ${this.folder} file ${packId}.json`);
    return value;
  }

  write(packId: string, value: T): void {
    const target = this.file(packId);
    fs.mkdirSync(this.dir, { recursive: true });
    const old = this.load(packId);
    if (old.found && old.value === null) fs.renameSync(target, `${target}.damaged-${Date.now()}`);
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
    fs.renameSync(tmp, target);
  }

  remove(packId: string): void {
    fs.rmSync(this.file(packId), { force: true });
  }

  /** Pack ids that have a file, installed or not. */
  packIds(): string[] {
    if (!fs.existsSync(this.dir)) return [];
    return fs.readdirSync(this.dir).filter((f) => f.endsWith(".json") && ID.test(f.slice(0, -5))).map((f) => f.slice(0, -5)).sort();
  }
}
