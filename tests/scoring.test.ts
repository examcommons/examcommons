import { describe, expect, it } from "vitest";
import { ratingFor, summarize } from "../server/scoring";
import type { AttemptItem } from "../server/schema";
import { examplePack } from "./helpers";

const item = (subdomain: string, correct: boolean, guess = false, answered = true): AttemptItem => ({
  questionId: "x", subdomain, optionOrder: ["a"], answer: answered ? "a" : null, guess, correct, secondsSpent: 1,
});

describe("ratingFor", () => {
  const t: [number, number] = [0.5, 0.85];
  it("uses the thresholds as lower bounds of the next rating", () => {
    expect(ratingFor(0.49, t)).toBe(1);
    expect(ratingFor(0.5, t)).toBe(2);
    expect(ratingFor(0.84, t)).toBe(2);
    expect(ratingFor(0.85, t)).toBe(3);
  });
  it("maps a 2-item subdomain 0 -> 1, 1 -> 2, 2 -> 3", () => {
    expect([0, 1, 2].map((n) => ratingFor(n / 2, t))).toEqual([1, 2, 3]);
  });
});

describe("summarize", () => {
  const pack = examplePack();
  it("gives a correct guess the guess credit and wrong or blank answers nothing", () => {
    const s = summarize(pack, [item("1.1", true, true), item("1.1", false), item("1.1", false, false, false)]);
    expect(s.bySubdomain["1.1"]).toMatchObject({ asked: 3, correct: 1, guessed: 1, points: 0.5 });
    expect(s.overall.answered).toBe(2);
  });
  it("rates a 2-item subdomain through the pack thresholds", () => {
    const s = summarize(pack, [item("1.1", false), item("1.1", false), item("1.2", true), item("1.2", false), item("2.1", true), item("2.1", true)]);
    expect([s.bySubdomain["1.1"]?.rating, s.bySubdomain["1.2"]?.rating, s.bySubdomain["2.1"]?.rating]).toEqual([1, 2, 3]);
  });
  it("pulls a rating down when the correct answers were guesses", () => {
    const s = summarize(pack, [item("1.1", true, true), item("1.1", true, true)]);
    expect(s.bySubdomain["1.1"]?.score).toBe(0.5);
    expect(s.bySubdomain["1.1"]?.rating).toBe(2);
    const one = summarize(pack, [item("1.1", true, true), item("1.1", false)]);
    expect(one.bySubdomain["1.1"]?.rating).toBe(1);
  });
  it("weights readiness by domain weight (60/40) over the domains asked", () => {
    const s = summarize(pack, [item("1.1", true), item("2.1", false)]);
    expect(s.readiness).toBeCloseTo(0.6);
    const partial = summarize(pack, [item("2.1", true)]);
    expect(partial.readiness).toBe(1);
  });
  it("ranks study-next by weakness times domain weight", () => {
    const s = summarize(pack, [item("1.1", false), item("2.1", false), item("1.2", true), item("2.2", true), item("1.2", false)]);
    expect(s.studyNext.map((x) => x.subdomain)).toEqual(["1.1", "2.1", "1.2"]);
    expect(s.studyNext[0]?.priority).toBeCloseTo(60);
    expect(s.studyNext.find((x) => x.subdomain === "2.2")).toBeUndefined();
  });
  describe("not-reached areas after an early finish", () => {
    it("leaves results unchanged for a fully answered attempt", () => {
      const s = summarize(pack, [item("1.1", false), item("1.1", false), item("1.2", true), item("1.2", false), item("2.1", true), item("2.1", true)]);
      expect(s.bySubdomain["1.1"]).toMatchObject({ asked: 2, answered: 2, notReached: false, rating: 1 });
      expect(s.bySubdomain["2.1"]).toMatchObject({ asked: 2, answered: 2, notReached: false, rating: 3 });
      expect(s.byDomain["1"]).toMatchObject({ asked: 4, answered: 4, notReached: false });
      expect(s.overall).toMatchObject({ asked: 6, answered: 6 });
    });

    it("gives unreached subdomains no rating and keeps them out of study-next", () => {
      const s = summarize(pack, [item("1.1", true), item("1.1", false, false, false), item("1.2", false, false, false), item("1.2", false, false, false)]);
      expect(s.bySubdomain["1.2"]).toMatchObject({ asked: 2, answered: 0, notReached: true, rating: null, score: 0 });
      expect(s.studyNext.map((x) => x.subdomain)).not.toContain("1.2");
    });

    it("rates a partly answered subdomain over its answered items only", () => {
      const s = summarize(pack, [item("1.1", true), item("1.1", false, false, false)]);
      expect(s.bySubdomain["1.1"]).toMatchObject({ asked: 2, answered: 1, notReached: false, score: 1, rating: 3 });
      expect(s.studyNext).toEqual([]);
    });

    it("still counts unanswered items as zero overall", () => {
      const s = summarize(pack, [item("1.1", true), item("1.1", false, false, false), item("2.1", false, false, false), item("2.1", false, false, false)]);
      expect(s.overall).toMatchObject({ asked: 4, answered: 1, correct: 1, points: 1, score: 0.25 });
    });

    it("leaves a domain with nothing answered out of readiness", () => {
      const s = summarize(pack, [item("1.1", true), item("1.1", true), item("2.1", false, false, false), item("2.2", false, false, false)]);
      expect(s.byDomain["2"]).toMatchObject({ answered: 0, notReached: true });
      expect(s.readiness).toBe(1);
      const none = summarize(pack, [item("1.1", false, false, false)]);
      expect(none.readiness).toBe(0);
      expect(none.studyNext).toEqual([]);
    });
  });
});
