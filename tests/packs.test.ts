import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadPack, scanPackDirs } from "../server/packs";
import { copyExample, examplePackDir, packsRoot, repoPacksRoot, tmpDir } from "./helpers";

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
    // A second root holding another copy of the example pack produces the duplicate id. It stays
    // separate from the repo's packs/ so that adding a real pack never changes this result.
    const second = tmpDir();
    fs.cpSync(examplePackDir, path.join(second, "example"), { recursive: true });
    const r = scanPackDirs([root, second]);
    expect(r.packs.has("example")).toBe(true);
    expect(r.invalid.map((i) => i.dir)).toEqual(["broken", "example"]);
    expect(r.invalid[1]?.errors[0]).toContain("duplicate pack id");
  });
  it("finds packs grouped one level under a provider folder, and no deeper", () => {
    const root = tmpDir();
    fs.cpSync(examplePackDir, path.join(root, "some-body", "exam-a"), { recursive: true });
    fs.cpSync(examplePackDir, path.join(root, "a", "b", "too-deep"), { recursive: true });
    fs.cpSync(examplePackDir, path.join(root, "_drafts", "hidden"), { recursive: true });
    const r = scanPackDirs([root]);
    expect([...r.packs.keys()]).toEqual(["example"]);
    expect(r.packs.get("example")?.dir).toBe(path.join(root, "some-body", "exam-a"));
    expect(r.invalid).toEqual([]);
  });
});

describe("exam and mock blocks", () => {
  const load = (fn: (p: any) => void) => {
    const dir = copyExample();
    edit(path.join(dir, "pack.json"), fn);
    return loadPack(dir);
  };
  it("accepts mock alone with an exam summary", () => {
    const r = load((p) => {
      delete p.exam.itemCount;
      delete p.exam.timeLimitMinutes;
      p.exam.summary = "Hands-on practical.";
      p.mock = { itemCount: 10, timeLimitMinutes: 12 };
    });
    expect(r.errors).toEqual([]);
    expect(r.pack?.def.exam.summary).toBe("Hands-on practical.");
  });
  it("accepts mock together with the exam numbers", () => {
    const r = load((p) => { p.mock = { itemCount: 10, timeLimitMinutes: 12 }; });
    expect(r.errors).toEqual([]);
  });
  it("reports an error when there is neither mock nor exam numbers", () => {
    const r = load((p) => { delete p.exam.itemCount; delete p.exam.timeLimitMinutes; });
    expect(r.errors.join("\n")).toMatch(/exam\.itemCount: required when the pack has no mock block/);
    expect(r.errors.join("\n")).toMatch(/exam\.timeLimitMinutes: required when the pack has no mock block/);
  });
  it("rejects only one of the two exam numbers beside a mock block", () => {
    const r = load((p) => { delete p.exam.timeLimitMinutes; p.mock = { itemCount: 10, timeLimitMinutes: 12 }; });
    expect(r.errors.join("\n")).toMatch(/exam\.timeLimitMinutes: give both/);
  });
  it("rejects a malformed mock block", () => {
    const r = load((p) => { p.mock = { itemCount: 0 }; });
    expect(r.errors.join("\n")).toMatch(/mock\./);
  });
});

describe("provider, exam identity and resources", () => {
  const resource = { title: "A source", url: "https://example.org/a", category: "free", cost: "free", note: "n", lastChecked: "2026-11-11" };

  it("accepts the example pack's provider, exam fields and resources", () => {
    const r = loadPack(examplePackDir);
    expect(r.pack?.def.provider?.id).toBe("example-body");
    expect(r.pack?.def.exam.code).toBe("EX-101");
    expect(r.pack?.def.resources.length).toBeGreaterThanOrEqual(4);
  });
  it("keeps a pack without provider or resources valid", () => {
    const dir = copyExample();
    edit(path.join(dir, "pack.json"), (p) => {
      delete p.provider;
      delete p.resources;
      delete p.exam.code;
      delete p.exam.name;
      delete p.exam.outlineVersion;
      delete p.exam.officialUrl;
    });
    const r = loadPack(dir);
    expect(r.errors).toEqual([]);
    expect(r.pack?.def.resources).toEqual([]);
    expect(r.pack?.def.provider).toBeUndefined();
  });
  it("reports every resource, provider and exam error at once", () => {
    const dir = copyExample();
    edit(path.join(dir, "pack.json"), (p) => {
      p.provider = { id: "Bad Id", name: "", url: "http://example.org" };
      p.exam.officialUrl = "ftp://example.org/x";
      p.resources = [
        { ...resource, url: "http://example.org/plain" },
        { ...resource, url: "not a url" },
        { ...resource, category: "blog", cost: "cheap" },
        { ...resource, lastChecked: "2026-13-45" },
        { ...resource, lastChecked: "yesterday" },
        { ...resource, subdomains: ["1.1", "9.9"] },
        { url: "https://example.org/no-title" },
      ];
    });
    const text = loadPack(dir).errors.join("\n");
    expect(text).toContain("provider.id");
    expect(text).toContain("provider.name");
    expect(text).toContain("provider.url");
    expect(text).toContain("exam.officialUrl");
    expect(text).toContain("resources.0.url: must be a valid https URL");
    expect(text).toContain("resources.1.url");
    expect(text).toContain("resources.2.category");
    expect(text).toContain("resources.2.cost");
    expect(text).toContain("resources.3.lastChecked");
    expect(text).toContain("resources.4.lastChecked");
    expect(text).toContain("resources.6.title");
    expect(text).toContain("resources.6.category");
  });
  it("rejects a resource tagged with a subdomain the pack lacks, and names it", () => {
    const dir = copyExample();
    edit(path.join(dir, "pack.json"), (p) => {
      p.resources = [{ ...resource, subdomains: ["1.1", "9.9"] }];
    });
    const { errors } = loadPack(dir);
    expect(errors).toEqual(['pack.json: resources.0.subdomains: unknown subdomain "9.9" in "A source"']);
  });
});

describe("the repository's packs", () => {
  // Every pack in packs/ ships in the catalog, so each must load without errors (CONTRIBUTING.md).
  it("all load without errors", () => {
    const r = scanPackDirs([repoPacksRoot, packsRoot]);
    expect(r.invalid.map((i) => `${i.dir}: ${i.errors.join("; ")}`)).toEqual([]);
    expect(r.packs.has("example")).toBe(true);
  });

  it("keep the fictional example out of the catalog", () => {
    expect(scanPackDirs([repoPacksRoot]).packs.has("example")).toBe(false);
  });
});
