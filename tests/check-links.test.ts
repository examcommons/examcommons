import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkPack, checkUrl, checkUrls, setLastChecked, USER_AGENT } from "../server/check-links";
import { tmpDir } from "./helpers";

let server: http.Server;
let base = "";
let active = 0;
let maxActive = 0;
const agents: string[] = [];
const methods: string[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    agents.push(String(req.headers["user-agent"]));
    methods.push(`${req.method} ${req.url}`);
    const url = req.url ?? "";
    if (url === "/ok") return res.writeHead(200).end("ok");
    if (url === "/nohead") return req.method === "HEAD" ? res.writeHead(405).end() : res.writeHead(200).end("ok");
    if (url === "/gone") return res.writeHead(404).end();
    if (url === "/redirect") return res.writeHead(302, { Location: "/ok" }).end();
    if (url === "/hang") return; // never answers
    if (url.startsWith("/busy")) {
      active++;
      maxActive = Math.max(maxActive, active);
      return void setTimeout(() => {
        active--;
        res.writeHead(200).end("ok");
      }, 40);
    }
    res.writeHead(500).end();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("checkUrl", () => {
  it("accepts a 200 with a plain user agent and a HEAD request", async () => {
    methods.length = 0;
    const r = await checkUrl(`${base}/ok`);
    expect(r).toMatchObject({ ok: true, status: 200, redirectedTo: null, error: null });
    expect(methods).toEqual(["HEAD /ok"]);
    expect(agents.at(-1)).toBe(USER_AGENT);
  });
  it("falls back to GET when HEAD is refused", async () => {
    methods.length = 0;
    expect(await checkUrl(`${base}/nohead`)).toMatchObject({ ok: true, status: 200 });
    expect(methods).toEqual(["HEAD /nohead", "GET /nohead"]);
  });
  it("reports a redirect and its target", async () => {
    const r = await checkUrl(`${base}/redirect`);
    expect(r).toMatchObject({ ok: true, status: 200, redirectedTo: `${base}/ok` });
  });
  it("fails on a 404 and on a refused connection", async () => {
    expect(await checkUrl(`${base}/gone`)).toMatchObject({ ok: false, status: 404, error: "HTTP 404" });
    const dead = await checkUrl("http://127.0.0.1:1/x");
    expect(dead).toMatchObject({ ok: false, status: null });
    expect(dead.error).toBeTruthy();
  });
  it("treats a timeout as a failure", async () => {
    const r = await checkUrl(`${base}/hang`, { timeoutMs: 150 });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("timed out");
  });
});

describe("checkUrls", () => {
  it("runs at most four requests at once and keeps input order", async () => {
    const urls = Array.from({ length: 12 }, (_, i) => `${base}/busy${i}`);
    const results = await checkUrls(urls);
    expect(results.map((r) => r.url)).toEqual(urls);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(maxActive).toBeGreaterThan(1);
    expect(maxActive).toBeLessThanOrEqual(4);
  });
});

describe("setLastChecked", () => {
  const text = `{
    "id":"p",   "title": "T",
    "resources": [
        { "url": "https://example.org/a", "lastChecked": "2020-01-01", "title": "A" },
        {
            "title": "B",
            "url": "https://example.org/b",
            "subdomains": ["1.1"]
        },
        { "title": "C", "url": "https://example.org/c", "lastChecked": "2020-01-01" }
    ],
    "later": { "lastChecked": "keep" }
}
`;
  it("changes only the chosen dates, in place, and adds a missing key in the file's own style", () => {
    const out = setLastChecked(text, new Map([[0, "2026-11-11"], [1, "2026-11-11"]]));
    expect(out).toBe(
      text
        .replace('"lastChecked": "2020-01-01", "title": "A"', '"lastChecked": "2026-11-11", "title": "A"')
        .replace('"subdomains": ["1.1"]\n', '"subdomains": ["1.1"],\n            "lastChecked": "2026-11-11"\n'),
    );
    expect(JSON.parse(out).resources[2].lastChecked).toBe("2020-01-01");
    expect(JSON.parse(out).later.lastChecked).toBe("keep");
  });
  it("returns the text unchanged when no date is given", () => {
    expect(setLastChecked(text, new Map())).toBe(text);
  });
});

describe("checkPack", () => {
  const write = (resources: object[]) => {
    const dir = tmpDir();
    const file = path.join(dir, "pack.json");
    fs.writeFileSync(file, `{\n    "id": "p",\n    "resources": ${JSON.stringify(resources, null, 4).replace(/\n/g, "\n    ")}\n}\n`);
    return { dir, file };
  };
  it("reports without writing when --update is off", async () => {
    const { dir, file } = write([{ title: "A", url: `${base}/ok`, lastChecked: "2020-01-01" }]);
    const before = fs.readFileSync(file, "utf8");
    const r = await checkPack(dir);
    expect(r.results[0]?.ok).toBe(true);
    expect(fs.readFileSync(file, "utf8")).toBe(before);
  });
  it("with update, stamps working links only and never removes a resource", async () => {
    const { dir, file } = write([
      { title: "A", url: `${base}/ok`, lastChecked: "2020-01-01" },
      { title: "B", url: `${base}/gone`, lastChecked: "2020-01-01" },
      { title: "C", url: `${base}/redirect` },
    ]);
    const before = fs.readFileSync(file, "utf8");
    const r = await checkPack(dir, { update: true, now: new Date("2026-11-11T12:00:00Z") });
    expect(r.updated).toBe(2);
    const after = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(after);
    expect(parsed.resources.map((x: any) => x.lastChecked)).toEqual(["2026-11-11", "2020-01-01", "2026-11-11"]);
    expect(parsed.resources).toHaveLength(3);
    const restored = after.replace(/(\/redirect"),\n\s+"lastChecked": "2026-11-11"/, "$1").replace(/"2026-11-11"/g, '"2020-01-01"');
    expect(restored).toBe(before);
    expect(fs.readdirSync(dir)).toEqual(["pack.json"]);
  });
});
