import { useSyncExternalStore } from "react";

/**
 * The color theme: follow the system, or force light or dark. The choice is stored per browser and set on
 * <html data-theme> before the bundle loads by the inline script in web/index.html, which must use the same
 * key, values and colors as this file (a test checks it). "system" is stored as no entry at all.
 */
export type ThemeChoice = "system" | "light" | "dark";
export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];
export const THEME_KEY = "examcommons.theme";
/** The header panel color in each scheme (the --panel token in styles.css), for the browser's theme-color. */
export const THEME_COLOR = { light: "#ffffff", dark: "#17192d" } as const;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function parseTheme(value: unknown): ThemeChoice {
  return value === "light" || value === "dark" ? value : "system";
}

/** Reads the saved choice. Storage that is missing or blocked (it can throw on access) means "system". */
export function loadTheme(storage: () => Store | null | undefined): ThemeChoice {
  try {
    return parseTheme(storage()?.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

/** Saves the choice; returns false when storage is unavailable, in which case it lasts only for this page. */
export function saveTheme(storage: () => Store | null | undefined, choice: ThemeChoice): boolean {
  try {
    const s = storage();
    if (!s) return false;
    if (choice === "system") s.removeItem(THEME_KEY);
    else s.setItem(THEME_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

const browserStorage = () => (typeof window === "undefined" ? null : window.localStorage);

/** Sets data-theme on <html> and points both theme-color tags at the chosen scheme, or back at their own. */
export function applyTheme(doc: Document, choice: ThemeChoice) {
  if (choice === "system") doc.documentElement.removeAttribute("data-theme");
  else doc.documentElement.setAttribute("data-theme", choice);
  doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const own = m.media.includes("dark") ? THEME_COLOR.dark : THEME_COLOR.light;
    m.content = choice === "system" ? own : THEME_COLOR[choice];
  });
}

let current: ThemeChoice = loadTheme(browserStorage);
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export function setTheme(choice: ThemeChoice) {
  current = choice;
  saveTheme(browserStorage, choice);
  if (typeof document !== "undefined") applyTheme(document, choice);
  listeners.forEach((fn) => fn());
}

/** The current choice, re-rendering when it changes. */
export function useTheme(): ThemeChoice {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
