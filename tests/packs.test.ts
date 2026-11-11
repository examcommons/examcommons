import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadPack, scanPackDirs } from "../server/packs";
import { copyExample, examplePackDir, packsRoot, tmpDir } from "./helpers";

const edit = (file: string, fn: (j: any) => void) => {
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  fn(j);
  fs.writeFileSync(file, JSON.stringify(j));
};

describe("pack validation", () => {
  it("accepts the example pack", () => {
    const r = loadPack(examplePackDir);
    expect(r.errors).toEqual([]);
    expect(r.pack?.questions).toHaveLength(12);
  });
  it("reports every error, not only the first", () => {
    const dir = copyExample();
    edit(path.join(dir, "pack.json"), (p) => {
      p.domains[0].weight = 70;
      p.forms[0].questionIds.push("nope");
    });
    edit(path.join(dir, "questions/domain-1.json"), (qs) => {
      qs[0].options.forEach((o: any) => delete o.correct);
      qs[1].subdomain = "9.9";
      qs[2].strongestDistractor = "z";
      qs[3].id = qs[4].id;
    });
    fs.writeFileSync(path.join(dir, "guide/subdomains/7.7.md"), "# stray");
    const { errors } = loadPack(dir);
    const text = errors.join("\n");
    expect(text).toContain("weights add up to 110");
    expect(text).toContain('unknown question "nope"');
    expect(text).toContain("exactly one correct option, found 0");
    expect(text).toContain('unknown subdomain "9.9"');
    expect(text).toContain('strongestDistractor "z" is not an option');
    expect(text).toContain("duplicate question id");
    expect(text).toContain('no subdomain with id "7.7"');
  });
  it("rejects a question with two correct options and a malformed pack.json", () => {
    const dir = copyExample();
    edit(path.join(dir, "questions/domain-1.json"), (qs) => (qs[0].options[1].correct = true));
    expect(loadPack(dir).errors.join()).toContain("found 2");
    fs.writeFileSync(path.join(dir, "pack.json"), "{ not json");
    expect(loadPack(dir).errors[0]).toContain("pack.json");
  });
  it("warns about template placeholders left in question text", () => {
    const dir = copyExample();
    edit(path.join(dir, "questions/domain-1.json"), (qs) => {
      qs[0].rationale = "Option {S} is the strongest distractor.";
      qs[1].stem = "Which {term} applies? Ignore {} and { spaced }.";
    });
    const r = loadPack(dir);
    expect(r.errors).toEqual([]);
    const text = r.warnings.join("\n");
    expect(text).toMatch(/rationale: placeholder \{S\} would be shown as written/);
    expect(text).toMatch(/stem: placeholder \{term\} would/);
    expect(r.warnings.filter((w) => w.includes("placeholder"))).toHaveLength(2);
  });
  it("does not warn about key patterns in a pack with evenly spread keys", () => {
    expect(loadPack(examplePackDir).warnings.join()).not.toContain("is the correct answer in");
  });
  it("scans subdirectories with a pack.json and ignores the rest", () => {
    const root = tmpDir();
    fs.cpSync(examplePackDir, path.join(root, "good"), { recursive: true });
    fs.mkdirSync(path.join(root, "notes"));
    fs.cpSync(examplePackDir, path.join(root, "broken"), { recursive: true });
    fs.writeFileSync(path.join(root, "broken/pack.json"), "{}");
    const r = scanPackDirs([root, packsRoot]);
    expect(r.packs.has("example")).toBe(true);
    expect(r.invalid.map((i) => i.dir)).toEqual(["broken", "example"]);
    expect(r.invalid[1]?.errors[0]).toContain("duplicate pack id");
  });
});
