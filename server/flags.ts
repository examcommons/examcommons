import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/** Every id that becomes part of a file path is checked against this first. */
const ID = /^[A-Za-z0-9._-]+$/;

const flagSchema = z.object({ questionId: z.string().regex(ID), at: z.string().min(1) });
const fileSchema = z.object({ flags: z.array(flagSchema) });
export type Flag = z.infer<typeof flagSchema>;

/**
 * Questions a learner has flagged for later, one JSON file per pack, written atomically (temp
 * file, then rename). A flag stays until the learner removes it, so records are never expired.
 */
export class FlagStore {
  private dir: string;
  constructor(dataDir: string) {
    this.dir = path.join(dataDir, "flags");
  }

  private file(packId: string): string {
    if (!ID.test(packId)) throw new Error("bad pack id");
    return path.join(this.dir, `${packId}.json`);
  }

  /** Flags in the order they were set. A damaged file is skipped with a warning, never thrown. */
  list(packId: string): Flag[] {
    const file = this.file(packId);
    let raw: string;
    try {
      raw = fs.readFileSync(file, "utf8");
    } catch {
      return [];
    }
    try {
      const r = fileSchema.safeParse(JSON.parse(raw));
      if (r.success) return r.data.flags;
    } catch {
      // fall through to the warning
    }
    console.warn(`skipping unreadable flags file ${path.basename(file)}`);
    return [];
  }

  ids(packId: string): Set<string> {
    return new Set(this.list(packId).map((f) => f.questionId));
  }

  /** Setting a flag that already exists keeps its original time. */
  add(packId: string, questionId: string, at: string): Flag {
    if (!ID.test(questionId)) throw new Error("bad question id");
    const flags = this.list(packId);
    const existing = flags.find((f) => f.questionId === questionId);
    if (existing) return existing;
    const flag = { questionId, at };
    this.write(packId, [...flags, flag]);
    return flag;
  }

  remove(packId: string, questionId: string): void {
    const flags = this.list(packId);
    if (flags.some((f) => f.questionId === questionId)) this.write(packId, flags.filter((f) => f.questionId !== questionId));
  }

  private write(packId: string, flags: Flag[]): void {
    fs.mkdirSync(this.dir, { recursive: true });
    const target = this.file(packId);
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ flags }, null, 2));
    fs.renameSync(tmp, target);
  }
}
