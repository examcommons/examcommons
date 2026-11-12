import fs from "node:fs";
import path from "node:path";
import { attemptSchema, type Attempt } from "./schema";

/** Attempt records are plain JSON files, written atomically (temp file, then rename). */
export class AttemptStore {
  private dir: string;
  constructor(dataDir: string) {
    this.dir = path.join(dataDir, "attempts");
  }

  private file(id: string): string {
    if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error("bad attempt id");
    return path.join(this.dir, `${id}.json`);
  }

  save(a: Attempt): void {
    fs.mkdirSync(this.dir, { recursive: true });
    const target = this.file(a.id);
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(a, null, 2));
    fs.renameSync(tmp, target);
  }

  get(id: string): Attempt | null {
    const file = this.file(id);
    let raw: string;
    try {
      raw = fs.readFileSync(file, "utf8");
    } catch {
      return null;
    }
    // A damaged or invalid record is skipped, never thrown, so one bad file cannot break the list.
    try {
      const r = attemptSchema.safeParse(JSON.parse(raw));
      if (r.success) return r.data;
    } catch {
      // fall through to the warning
    }
    console.warn(`skipping unreadable attempt record ${path.basename(file)}`);
    return null;
  }

  exists(id: string): boolean {
    return fs.existsSync(this.file(id));
  }

  list(): Attempt[] {
    if (!fs.existsSync(this.dir)) return [];
    const out: Attempt[] = [];
    for (const f of fs.readdirSync(this.dir)) {
      if (!f.endsWith(".json")) continue;
      const a = this.get(f.slice(0, -5));
      if (a) out.push(a);
    }
    return out.sort((x, y) => y.startedAt.localeCompare(x.startedAt));
  }

  newId(startedAt: Date, mode: string, label: string): string {
    const stamp = startedAt.toISOString().replace(/\.\d+Z$/, "Z").replace(/:/g, "-");
    const base = `${stamp}-${mode}-${label}`.replace(/[^A-Za-z0-9._-]/g, "-");
    let id = base;
    for (let n = 2; this.exists(id); n++) id = `${base}-${n}`;
    return id;
  }
}
