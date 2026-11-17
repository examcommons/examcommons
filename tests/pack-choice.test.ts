import { describe, expect, it } from "vitest";
import { knownPack } from "../web/src/packChoice";

describe("the pack the header shows", () => {
  it("shows a pack the list confirms and none for a pack the list lacks", () => {
    expect(knownPack(["a", "b"], "b")).toBe("b");
    expect(knownPack(["a", "b"], "missing")).toBe("");
  });

  it("keeps the asked-for pack while the list is loading, and shows none when none is asked for", () => {
    expect(knownPack(undefined, "a")).toBe("a");
    expect(knownPack(["a"], null)).toBe("");
    expect(knownPack(undefined, undefined)).toBe("");
  });
});
