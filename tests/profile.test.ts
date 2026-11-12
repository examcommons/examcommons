import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { checkPack, locateEntries, setFactsLastChecked } from "../server/check-links";
import { loadPack, relatedWarnings } from "../server/packs";
import { RESOURCE_CATEGORIES } from "../server/schema";
import { copyExample, examplePack, fixturePacksRoot, packsRoot, tmpDir } from "./helpers";

function edit(dir: string, fn: (j: any) => void) {
  const file = path.join(dir, "pack.json");
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  fn(j);
  fs.writeFileSync(file, JSON.stringify(j, null, 2));
}

describe("profile schema", () => {
  it("is optional: a pack without one loads, and the example pack's loads clean", () => {
    const dir = copyExample();
    edit(dir, (j) => delete j.profile);
    expect(loadPack(dir).errors).toEqual([]);
    expect(examplePack().def.profile?.level?.value).toBe("entry");
  });

  it("reports every profile error at once, each with its file and field", () => {
    const dir = copyExample();
    edit(dir, (j) => {
      delete j.profile.audience.source;
      j.profile.level.value = "godlike";
      j.profile.validates.lastChecked = "11/11/2026";
      j.profile.eligibility.paths[0].source = "http://example.org/not-https";
      j.profile.stats.fee.value.currency = "dollars";
      j.profile.stats.languages.value = "English";
      j.profile.careers.niceRoles[0].value = { title: "No id" };
      j.profile.related[0].value.relation = "cousin";
      j.profile.related[1].value = { relation: "sibling", name: "No url" };
      delete j.profile.keeping.validity.lastChecked;
    });
    const r = loadPack(dir);
    expect(r.pack).toBeNull();
    const text = r.errors.join("\n");
    for (const field of [
      "profile.audience.source",
      "profile.level.value",
      "profile.validates.lastChecked",
      "profile.eligibility.paths.0.source",
      "profile.stats.fee.value.currency",
      "profile.stats.languages.value",
      "profile.careers.niceRoles.0.value.id",
      "profile.related.0.value.relation",
      "profile.related.1.value",
      "profile.keeping.validity.lastChecked",
    ]) {
      expect(text, field).toContain(field);
    }
    expect(r.errors.every((e) => e.startsWith("pack.json: "))).toBe(true);
    expect(r.errors.length).toBeGreaterThanOrEqual(10);
  });

  it("rejects a date that is not a real calendar date", () => {
    const dir = copyExample();
    edit(dir, (j) => (j.profile.level.lastChecked = "2026-02-30"));
    expect(loadPack(dir).errors.join()).toContain("profile.level.lastChecked");
  });

  it("warns, without failing, about a related pack id that is not in the scanned catalog", () => {
    const pack = examplePack();
    const warnings = relatedWarnings(pack.def, new Set(["example"]));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("profile.related.0.value.packId");
    expect(warnings[0]).toContain("example-advanced");
    expect(relatedWarnings(pack.def, new Set(["example", "example-advanced"]))).toEqual([]);
    expect(loadPack(copyExample()).pack).not.toBeNull();
  });

  it("accepts the lab resource category and rejects an unknown one", () => {
    expect(RESOURCE_CATEGORIES).toContain("lab");
    expect(examplePack().def.resources.some((r) => r.category === "lab")).toBe(true);
    const dir = copyExample();
    edit(dir, (j) => (j.resources[0].category = "playground"));
    expect(loadPack(dir).errors.join()).toContain("resources.0.category");
  });
});

describe("profile in the API", () => {
  const app = () => createApp({ packsDirs: [packsRoot, fixturePacksRoot], dataDir: tmpDir() });

  it("serves the profile with the pack meta and the card facts with the list", async () => {
    const a = app();
    const meta = (await request(a).get("/api/packs/example").expect(200)).body;
    expect(meta.profile.level).toMatchObject({ value: "entry", source: expect.stringMatching(/^https:/), lastChecked: "2026-11-11" });
    expect(meta.profile.related).toHaveLength(2);
    const list = (await request(a).get("/api/packs").expect(200)).body;
    const ex = list.packs.find((p: { id: string }) => p.id === "example");
    expect(ex.card).toEqual({ level: "entry", format: "Linear, multiple choice, no going back.", fee: { amount: 250, currency: "USD" } });
    const adv = list.packs.find((p: { id: string }) => p.id === "example-advanced");
    expect(adv.card).toEqual({ level: "advanced", format: "8 items, 10 min" });
  });

  it("states the real exam from the exam block and sizes the mock from the mock block", async () => {
    const root = tmpDir();
    const dir = path.join(root, "p");
    fs.cpSync(path.join(packsRoot, "example"), dir, { recursive: true });
    edit(dir, (p) => {
      delete p.exam.itemCount;
      delete p.exam.timeLimitMinutes;
      p.exam.summary = "Hands-on practical, no items.";
      p.mock = { itemCount: 8, timeLimitMinutes: 9 };
      delete p.profile.stats.format;
    });
    const a = createApp({ packsDirs: [root], dataDir: tmpDir() });
    const meta = (await request(a).get("/api/packs/example").expect(200)).body;
    expect(meta.exam.itemCount).toBeUndefined();
    expect(meta.exam.summary).toBe("Hands-on practical, no items.");
    expect(meta.mockSize).toEqual({ itemCount: 8, timeLimitMinutes: 9 });
    expect(meta.mock.reviewed).toMatchObject({ itemCount: 8, timeLimitMinutes: 9 });
    const list = (await request(a).get("/api/packs").expect(200)).body;
    expect(list.packs[0].card.format).toBe("Hands-on practical, no items.");
    const started = (await request(a).post("/api/attempts").send({ packId: "example", mode: "exam", mock: true }).expect(201)).body;
    expect(started.timeLimitMinutes).toBe(9);
  });

  it("loads both ends of a related pair, so the app can link them", async () => {
    const list = (await request(app()).get("/api/packs").expect(200)).body;
    const ids = list.packs.map((p: { id: string }) => p.id);
    expect(ids).toContain("example-advanced");
    const adv = (await request(app()).get("/api/packs/example-advanced").expect(200)).body;
    expect(adv.profile.related[0].value).toEqual({ relation: "prerequisite", packId: "example" });
    expect(ids).toContain("example");
  });
});

describe("check-links on profile sources", () => {
  let server: http.Server;
  let base = "";
  const hits: string[] = [];
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push(`${req.method} ${req.url}`);
      res.writeHead(req.url === "/gone" ? 404 : 200).end("ok");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  const text = `{
  "id": "p",
  "profile": {
    "level": { "value": "entry", "source": "https://x.test/a", "lastChecked": "2020-01-01" },
    "eligibility": {
      "paths": [
        { "value": "one", "source": "https://x.test/b" },
        { "value": "two", "source": "https://x.test/c", "lastChecked": "2020-01-01" }
      ]
    },
    "related": [ { "value": { "relation": "sibling", "name": "N", "url": "https://x.test/official" }, "source": "https://x.test/d", "lastChecked": "2020-01-01" } ]
  },
  "later": { "source": "keep", "lastChecked": "keep" }
}
`;

  it("locates every sourced fact under profile, in document order, and nothing outside it", () => {
    const { facts } = locateEntries(text);
    expect(facts).toHaveLength(4);
  });

  it("rewrites only the chosen facts' lastChecked, adds a missing one, and leaves the rest byte for byte", () => {
    const out = setFactsLastChecked(text, new Map([[0, "2026-11-11"], [1, "2026-11-11"]]));
    expect(out).toBe(
      text
        .replace('"source": "https://x.test/a", "lastChecked": "2020-01-01"', '"source": "https://x.test/a", "lastChecked": "2026-11-11"')
        .replace('"source": "https://x.test/b" }', '"source": "https://x.test/b", "lastChecked": "2026-11-11" }'),
    );
    expect(JSON.parse(out).later).toEqual({ source: "keep", lastChecked: "keep" });
    expect(setFactsLastChecked(text, new Map())).toBe(text);
  });

  const write = (profile: object, resources: object[] = []) => {
    const dir = tmpDir();
    const file = path.join(dir, "pack.json");
    fs.writeFileSync(file, JSON.stringify({ id: "p", resources, profile }, null, 2) + "\n");
    return { dir, file };
  };
  const fact = (url: string, lastChecked = "2020-01-01") => ({ value: "v", source: url, lastChecked });

  it("checks each distinct profile source once, after the resources", async () => {
    const { dir } = write(
      { audience: fact(`${base}/ok`), validates: fact(`${base}/ok`), level: { value: "entry", source: `${base}/gone`, lastChecked: "2020-01-01" } },
      [{ title: "R", url: `${base}/res`, category: "free", cost: "free" }],
    );
    hits.length = 0;
    const r = await checkPack(dir);
    expect(r.resourceCount).toBe(1);
    expect(r.urls).toEqual([`${base}/res`, `${base}/ok`, `${base}/ok`, `${base}/gone`]);
    expect(r.results.map((x) => x.ok)).toEqual([true, true, true, false]);
    expect(hits.filter((h) => h.endsWith("/ok"))).toEqual(["HEAD /ok"]);
  });

  it("with update, stamps working profile sources only, and changes no other byte", async () => {
    const { dir, file } = write({
      audience: fact(`${base}/ok`),
      validates: fact(`${base}/gone`),
      eligibility: { paths: [{ value: "p", source: `${base}/ok` }] },
    });
    const before = fs.readFileSync(file, "utf8");
    const r = await checkPack(dir, { update: true, now: new Date("2026-11-11T12:00:00Z") });
    expect(r.updated).toBe(2);
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(j.profile.audience.lastChecked).toBe("2026-11-11");
    expect(j.profile.validates.lastChecked).toBe("2020-01-01");
    expect(j.profile.eligibility.paths[0].lastChecked).toBe("2026-11-11");
    // Only the two stamped values differ from the file as written; its formatting is untouched.
    const expected = JSON.parse(before);
    expected.profile.audience.lastChecked = "2026-11-11";
    expected.profile.eligibility.paths[0].lastChecked = "2026-11-11";
    expect(fs.readFileSync(file, "utf8")).toBe(JSON.stringify(expected, null, 2) + "\n");
    expect(fs.readdirSync(dir)).toEqual(["pack.json"]);
  });
});
