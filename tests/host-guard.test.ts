import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { loadConfig } from "../server/config";
import { packsRoot, tmpDir } from "./helpers";

type App = ReturnType<typeof createApp>;

function setup(options: { allowedHosts?: string[]; host?: string; webDir?: string } = {}): App {
  return createApp({ packsDirs: [packsRoot], dataDir: tmpDir(), ...options });
}

async function expectDenied(app: App, host: string, route = "/api/packs") {
  const response = await request(app).get(route).set("Host", host).expect(421);
  expect(response.headers["content-type"]).toMatch(/^text\/plain/);
  expect(response.text).toContain("EXAMCOMMONS_ALLOWED_HOSTS");
  expect(response.text).not.toContain(host);
}

describe("Host guard", () => {
  it("reads trimmed, case-insensitive names from the environment", async () => {
    const config = loadConfig({ EXAMCOMMONS_ALLOWED_HOSTS: " Study.LAN, ,PRACTICE.local, " });
    expect(config.allowedHosts).toEqual(["study.lan", "practice.local"]);
    const app = setup({ allowedHosts: config.allowedHosts });
    await request(app).get("/api/packs").set("Host", "STUDY.LAN:8844").expect(200);
    await expectDenied(app, "foreign.example");
  });

  it.each(["localhost", "LOCALHOST:8123", "127.0.0.1", "127.0.0.1:5317", "[::1]", "[::1]:8844", "::1"])(
    "allows loopback Host %s",
    async (host) => {
      const app = setup();
      await request(app).get("/api/packs").set("Host", host).expect(200);
      await expectDenied(app, "foreign.example");
    },
  );

  it("allows a configured listen address but not a wildcard listen address", async () => {
    const app = setup({ host: "192.0.2.10" });
    await request(app).get("/api/packs").set("Host", "192.0.2.10:9999").expect(200);
    await request(setup({ host: "2001:db8::1" })).get("/api/packs").set("Host", "[2001:db8::1]:9999").expect(200);
    await expectDenied(setup({ host: "0.0.0.0" }), "0.0.0.0");
    await expectDenied(setup({ host: "::" }), "[::]");
  });

  it.each(["/api/packs", "/api/backup"])("refuses a foreign Host on %s", async (route) => {
    await expectDenied(setup(), "Foreign.Example:5317", route);
  });

  it("refuses a foreign Host before serving static pages", async () => {
    const webDir = tmpDir();
    fs.writeFileSync(path.join(webDir, "index.html"), "static page");
    const app = setup({ webDir });
    await request(app).get("/study").set("Host", "localhost").expect(200, "static page");
    await expectDenied(app, "foreign.example", "/study");
  });

  it("refuses an empty Host", async () => {
    const app = setup();
    await request(app).get("/api/packs").set("Host", "").expect(421);
    await expectDenied(app, "foreign.example");
  });

  it("refuses a missing Host", async () => {
    const app = setup();
    // Allow the request through Node's HTTP parser so Express can check the missing header.
    const server = http.createServer({ requireHostHeader: false }, app);
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        server.off("error", reject);
        resolve();
      });
    });
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("expected a TCP address");
      const status = await new Promise<number | undefined>((resolve, reject) => {
        http.get({ host: "127.0.0.1", port: address.port, path: "/api/packs", setHost: false }, (response) => {
          response.resume();
          resolve(response.statusCode);
        }).on("error", reject);
      });
      expect(status).toBe(421);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
    await expectDenied(app, "foreign.example");
  });
});
