import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BOT_BLOCKING_HOSTS, checkPack, checkUrl, checkUrls, setLastChecked, summarize, USER_AGENT } from "../server/check-links";
import { tmpDir } from "./helpers";

let server: http.Server;
let base = "";
let active = 0;
let maxActive = 0;
const agents: string[] = [];
const methods: string[] = [];
let flakyHits = 0;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    agents.push(String(req.headers["user-agent"]));
    methods.push(`${req.method} ${req.url}`);
    const url = req.url ?? "";
    if (url === "/ok") return res.writeHead(200).end("ok");
    if (url === "/nohead") return req.method === "HEAD" ? res.writeHead(405).end() : res.writeHead(200).end("ok");
    if (url === "/flaky") return ++flakyHits <= 2 ? res.writeHead(503).end() : res.writeHead(200).end("ok");
    if (url === "/blocked") return res.writeHead(403).end();
    if (url === "/throttled") return res.writeHead(429).end();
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
    const dead = await checkUrl("http://127.0.0.1:1/x", { retryDelayMs: 0 });
    expect(dead).toMatchObject({ ok: false, status: null });
    expect(dead.error).toBeTruthy();
  });
  it("treats a timeout as a failure", async () => {
    const r = await checkUrl(`${base}/hang`, { timeoutMs: 150, retryDelayMs: 0 });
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

describe("bot-blocking hosts", () => {
  const listed = { botBlockingHosts: ["127.0.0.1"] };
  it("lists the known hosts in one place", () => {
    expect(BOT_BLOCKING_HOSTS).toContain("www.iso.org");
    expect(BOT_BLOCKING_HOSTS).toContain("iso.org");
    expect(BOT_BLOCKING_HOSTS).toContain("www.hhs.gov");
    expect(BOT_BLOCKING_HOSTS).toContain("help.offsec.com");
  });
  it("reports a 403 or 429 on a listed host as unverified, not failed", async () => {
    expect(await checkUrl(`${base}/blocked`, listed)).toMatchObject({ ok: false, unverified: true, status: 403 });
    expect(await checkUrl(`${base}/throttled`, listed)).toMatchObject({ ok: false, unverified: true, status: 429 });
  });
  it("applies the default list to iso.org", async () => {
    const fetchImpl = (async () => new Response(null, { status: 403 })) as typeof fetch;
    expect(await checkUrl("https://www.iso.org/standard/1.html", { fetchImpl })).toMatchObject({ unverified: true });
    expect(await checkUrl("https://example.org/x", { fetchImpl })).toMatchObject({ unverified: false, ok: false });
  });
  it("keeps a 403 on an unlisted host a failure", async () => {
    expect(await checkUrl(`${base}/blocked`, { botBlockingHosts: [] })).toMatchObject({ ok: false, unverified: false, status: 403 });
  });
  it("keeps 404, a refused connection and a timeout failures on a listed host", async () => {
    expect(await checkUrl(`${base}/gone`, listed)).toMatchObject({ ok: false, unverified: false, status: 404 });
    expect(await checkUrl("http://127.0.0.1:1/x", { ...listed, retryDelayMs: 0 })).toMatchObject({ ok: false, unverified: false, status: null });
    expect(await checkUrl(`${base}/hang`, { ...listed, timeoutMs: 150, retryDelayMs: 0 })).toMatchObject({ ok: false, unverified: false });
  });
  const pack = (urls: string[]) => {
    const dir = tmpDir();
    const file = path.join(dir, "pack.json");
    fs.writeFileSync(file, JSON.stringify({ id: "p", resources: urls.map((url) => ({ title: "T", url, lastChecked: "2020-01-01" })) }, null, 2));
    return { dir, file };
  };
  it("with update, never stamps an unverified link", async () => {
    const { dir, file } = pack([`${base}/ok`, `${base}/blocked`]);
    const r = await checkPack(dir, { update: true, now: new Date("2026-11-11T12:00:00Z"), ...listed });
    expect(r.updated).toBe(1);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).resources.map((x: any) => x.lastChecked)).toEqual(["2026-11-11", "2020-01-01"]);
  });
  it("does not stamp an unverified profile source", async () => {
    const dir = tmpDir();
    const file = path.join(dir, "pack.json");
    fs.writeFileSync(file, JSON.stringify({ id: "p", profile: { a: { text: "x", source: `${base}/blocked`, lastChecked: "2020-01-01" } } }, null, 2));
    const r = await checkPack(dir, { update: true, now: new Date("2026-11-11T12:00:00Z"), ...listed });
    expect(r.updated).toBe(0);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).profile.a.lastChecked).toBe("2020-01-01");
  });
  it("exits zero with only unverified links, non-zero with a real failure, and lists unverified separately", async () => {
    const onlyUnverified = summarize(await checkPack(pack([`${base}/ok`, `${base}/blocked`]).dir, listed), false);
    expect(onlyUnverified).toMatchObject({ failed: 0, unverified: 1, exitCode: 0 });
    expect(onlyUnverified.lines.join("\n")).toContain("Unverified (1)");
    expect(onlyUnverified.lines.at(-1)).toBe("1 of 2 links ok, 0 failed, 1 unverified.");
    const withFailure = summarize(await checkPack(pack([`${base}/blocked`, `${base}/gone`]).dir, listed), false);
    expect(withFailure).toMatchObject({ failed: 1, unverified: 1, exitCode: 1 });
  });
});

describe("retry", () => {
  it("retries a 5xx once and reports the second result", async () => {
    flakyHits = 0;
    methods.length = 0;
    expect(await checkUrl(`${base}/flaky`, { retryDelayMs: 0 })).toMatchObject({ ok: true, status: 200 });
    expect(methods).toEqual(["HEAD /flaky", "GET /flaky", "HEAD /flaky"]);
  });
  it("waits the retry delay before the second attempt", async () => {
    flakyHits = 0;
    const t = Date.now();
    await checkUrl(`${base}/flaky`, { retryDelayMs: 120 });
    expect(Date.now() - t).toBeGreaterThanOrEqual(110);
  });
  it("does not retry a 404 or a 403", async () => {
    methods.length = 0;
    await checkUrl(`${base}/gone`, { retryDelayMs: 0 });
    await checkUrl(`${base}/blocked`, { retryDelayMs: 0 });
    expect(methods).toEqual(["HEAD /gone", "GET /gone", "HEAD /blocked", "GET /blocked"]);
  });
  it("retries a refused connection once and then fails", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (u: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${u}`);
      throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
    }) as unknown as typeof fetch;
    const r = await checkUrl("http://example.invalid/x", { fetchImpl, retryDelayMs: 0 });
    expect(r).toMatchObject({ ok: false, status: null });
    expect(calls).toHaveLength(4);
  });
});
