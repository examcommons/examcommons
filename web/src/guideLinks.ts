// Links within and out of guide pages. Plain TypeScript (no JSX) so tests can import it directly.

/**
 * Turns heading text into an anchor id. The prefix keeps a heading named, say, "main" or "my notes"
 * from taking an id the app itself uses, and a repeated heading gets -2, -3 so ids stay unique.
 */
export function headingSlugger() {
  const seen = new Map<string, number>();
  return (text: string): string => {
    const words = text.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
    const base = `sec-${words || "section"}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
}

/** A focus quiz with these subdomains already chosen. */
export const quizFor = (packId: string, subdomainIds: string[]) =>
  `/p/${packId}/quiz?${subdomainIds.map((s) => `sub=${encodeURIComponent(s)}`).join("&")}`;
