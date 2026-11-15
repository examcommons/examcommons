import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPack } from "../server/packs";

/** The fictional example pack. It lives outside packs/ so the app's catalog never lists it. */
export const examplePackDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../examples/example-pack");
export const packsRoot = path.dirname(examplePackDir);
/** The community catalog the app and the Docker image load by default. */
export const repoPacksRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../packs");
/** Fictional packs that exist only to test the app, such as one whose key is always option "a". */
export const fixturePacksRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures/packs");

export function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "examcommons-test-"));
}

export function examplePack() {
  const r = loadPack(examplePackDir);
  if (!r.pack) throw new Error(r.errors.join("\n"));
  return r.pack;
}

/** Copies the example pack into a temp dir so a test can break it. Returns the pack dir. */
export function copyExample(): string {
  const dir = path.join(tmpDir(), "p");
  fs.cpSync(examplePackDir, dir, { recursive: true });
  return dir;
}

export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
