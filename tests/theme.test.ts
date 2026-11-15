import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadTheme, parseTheme, saveTheme, THEME_COLOR, THEME_KEY } from "../web/src/theme";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const blocked = () => {
  throw new Error("SecurityError: storage is blocked");
};

describe("theme choice storage", () => {
  it("accepts only light and dark, and treats anything else as system", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    for (const v of ["system", "", null, undefined, "Dark", 1]) expect(parseTheme(v)).toBe("system");
  });

  it("reads the saved choice", () => {
    expect(loadTheme(() => memoryStorage({ [THEME_KEY]: "dark" }))).toBe("dark");
    expect(loadTheme(() => memoryStorage())).toBe("system");
  });

  it("falls back to system when storage is missing or throws", () => {
    expect(loadTheme(() => null)).toBe("system");
    expect(loadTheme(blocked)).toBe("system");
    const throwsOnRead = { getItem: blocked, setItem: blocked, removeItem: blocked };
    expect(loadTheme(() => throwsOnRead)).toBe("system");
  });

  it("stores light and dark, and removes the entry for system", () => {
    const s = memoryStorage();
    expect(saveTheme(() => s, "dark")).toBe(true);
    expect(s.data.get(THEME_KEY)).toBe("dark");
    expect(saveTheme(() => s, "system")).toBe(true);
    expect(s.data.has(THEME_KEY)).toBe(false);
  });

  it("reports failure instead of throwing when storage is blocked", () => {
    expect(saveTheme(blocked, "light")).toBe(false);
    expect(saveTheme(() => null, "light")).toBe(false);
    expect(saveTheme(() => ({ getItem: () => null, setItem: blocked, removeItem: blocked }), "dark")).toBe(false);
  });
});

describe("theme before first paint", () => {
  it("the inline script in index.html uses the same key and colors as theme.ts", () => {
    const html = fs.readFileSync(path.join(root, "web/index.html"), "utf8");
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
    expect(script).toContain(`"${THEME_KEY}"`);
    expect(script).toContain(`"${THEME_COLOR.dark}"`);
    expect(script).toContain(`"${THEME_COLOR.light}"`);
    expect(html).toContain(`content="${THEME_COLOR.light}" media="(prefers-color-scheme: light)"`);
    expect(html).toContain(`content="${THEME_COLOR.dark}" media="(prefers-color-scheme: dark)"`);
  });

  it("styles.css defines the same dark tokens for the system scheme and for a dark choice", () => {
    const css = fs.readFileSync(path.join(root, "web/src/styles.css"), "utf8");
    const block = (start: string) => {
      const from = css.indexOf(start);
      expect(from).toBeGreaterThan(-1);
      const body = css.slice(from + start.length, css.indexOf("}", from));
      return body.split(/;\s*/).map((d) => d.trim()).filter(Boolean).sort();
    };
    const system = block(':root:not([data-theme="light"]) {');
    const chosen = block(':root[data-theme="dark"] {');
    expect(system.length).toBeGreaterThan(20);
    expect(chosen).toEqual(system);
    expect(system).toContain(`--panel: ${THEME_COLOR.dark}`);
    expect(css).toContain(`--panel: ${THEME_COLOR.light};`);
  });
});
