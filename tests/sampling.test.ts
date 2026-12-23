import { describe, expect, it } from "vitest";
import { allocate, mockExam, mockPlan, quizSelection } from "../server/sampling";
import { leanFactors } from "../server/review-sets";
import type { Attempt } from "../server/schema";
import { examplePack, mulberry32 } from "./helpers";

describe("allocate", () => {
  it("splits by largest remainder and always sums to the total", () => {
    expect(allocate(10, [60, 40])).toEqual([6, 4]);
    expect(allocate(7, [50, 30, 20])).toEqual([4, 2, 1]);
    expect(allocate(5, [1, 1, 1]).reduce((a, b) => a + b)).toBe(5);
  });
});

describe("mockExam", () => {
  const pack = examplePack();
  it("draws itemCount questions spread by domain weight", () => {
    pack.def.exam.itemCount = 10;
    const sel = mockExam(pack, false, mulberry32(1));
    expect(sel.short).toBe(false);
    expect(sel.questions).toHaveLength(10);
    expect(new Set(sel.questions.map((q) => q.id)).size).toBe(10);
    const d1 = sel.questions.filter((q) => pack.subdomainDomain.get(q.subdomain) === "1").length;
    expect(d1).toBe(6);
  });
  it("moves a domain's shortfall to domains with spare questions", () => {
    pack.def.exam.itemCount = 11;
    const sel = mockExam(pack, false, mulberry32(2));
    expect(sel.questions).toHaveLength(11);
    pack.def.exam.itemCount = 10;
  });
  it("uses the whole bank and says so when it is too small", () => {
    pack.def.exam.itemCount = 100;
    const sel = mockExam(pack, false, mulberry32(3));
    expect(sel.short).toBe(true);
    expect(sel.questions).toHaveLength(12);
    expect(sel.requested).toBe(100);
    pack.def.exam.itemCount = 10;
  });
  it("leaves out draft questions unless asked", () => {
    const p = examplePack();
    p.questions.slice(0, 4).forEach((q) => (q.status = "draft"));
    p.def.exam.itemCount = 50;
    expect(mockExam(p, false, mulberry32(4)).questions).toHaveLength(8);
    expect(mockExam(p, true, mulberry32(4)).questions).toHaveLength(12);
  });
});

describe("quizSelection", () => {
  const pack = examplePack();
  it("stays inside the chosen subdomains and caps at the pool", () => {
    const qs = quizSelection(pack, ["1.1", "2.2"], 10, false, mulberry32(5));
    expect(qs).toHaveLength(6);
    expect(qs.every((q) => ["1.1", "2.2"].includes(q.subdomain))).toBe(true);
  });
  it("covers each chosen subdomain evenly", () => {
    const qs = quizSelection(pack, ["1.1", "2.2"], 2, false, mulberry32(6));
    expect(new Set(qs.map((q) => q.subdomain)).size).toBe(2);
  });
  it("uses every subdomain when none is chosen", () => {
    expect(quizSelection(pack, [], 12, false, mulberry32(7))).toHaveLength(12);
  });
  it("leaves out excluded question ids", () => {
    const exclude = new Set(["ex-0001", "ex-0004"]);
    const qs = quizSelection(pack, [], 12, false, mulberry32(8), exclude);
    expect(qs).toHaveLength(10);
    for (const id of exclude) expect(qs.map((q) => q.id)).not.toContain(id);
  });
});

describe("mockPlan", () => {
  it("states the real count and a proportional time when the bank is short", () => {
    const pack = examplePack();
    pack.def.exam.itemCount = 160;
    pack.def.exam.timeLimitMinutes = 180;
    const reviewed = pack.questions.filter((q) => q.status === "reviewed").length;
    expect(mockPlan(pack, false)).toMatchObject({ itemCount: reviewed, timeLimitMinutes: Math.ceil((180 * reviewed) / 160), short: true });
    pack.def.exam.itemCount = 10;
    pack.def.exam.timeLimitMinutes = 12;
    expect(mockPlan(pack, false)).toMatchObject({ itemCount: 10, timeLimitMinutes: 12, short: false });
  });
});

describe("mock block", () => {
  it("sizes the mock from mock, not from the real exam facts", () => {
    const pack = examplePack();
    pack.def.exam.itemCount = undefined;
    pack.def.exam.timeLimitMinutes = undefined;
    pack.def.mock = { itemCount: 8, timeLimitMinutes: 10 };
    expect(mockPlan(pack, false)).toMatchObject({ itemCount: 8, timeLimitMinutes: 10, short: false });
    expect(mockExam(pack, false, mulberry32(1)).questions).toHaveLength(8);
  });
  it("prefers mock over exam when both are present and scales time when short", () => {
    const pack = examplePack();
    pack.def.exam.itemCount = 3;
    pack.def.exam.timeLimitMinutes = 3;
    pack.def.mock = { itemCount: 160, timeLimitMinutes: 180 };
    const reviewed = pack.questions.filter((q) => q.status === "reviewed").length;
    expect(mockPlan(pack, false)).toMatchObject({ itemCount: reviewed, timeLimitMinutes: Math.ceil((180 * reviewed) / 160), short: true });
  });
});

describe("shorter exams", () => {
  /** A pack with `n` questions in each domain, so weights of 90 and 10 can be told apart. */
  const big = (n: number, weights = [90, 10]) => {
    const pack = examplePack();
    pack.questions = pack.def.domains.flatMap((d) => Array.from({ length: n }, (_, i) => ({ ...pack.questions[0]!, id: `${d.id}-${i}`, subdomain: d.subdomains[i % 2]!.id })));
    pack.byId = new Map(pack.questions.map((q) => [q.id, q]));
    pack.def.domains.forEach((d, i) => (d.weight = weights[i]!));
    pack.def.mock = { itemCount: 100, timeLimitMinutes: 120 };
    return pack;
  };
  const perDomain = (pack: ReturnType<typeof big>, qs: { subdomain: string }[]) => pack.def.domains.map((d) => qs.filter((q) => pack.subdomainDomain.get(q.subdomain) === d.id).length);

  it("offers half and quick with the time scaled, and only when each is really shorter", () => {
    const pack = big(100);
    expect(mockPlan(pack, false).shorter).toEqual([{ length: "half", itemCount: 50, timeLimitMinutes: 60 }, { length: "quick", itemCount: 20, timeLimitMinutes: 24 }]);
    pack.def.mock!.itemCount = 40;
    expect(mockPlan(pack, false).shorter.map((x) => x.length)).toEqual(["half"]);
    pack.def.mock!.itemCount = 3;
    expect(mockPlan(pack, false).shorter.map((x) => x.itemCount)).toEqual([2]);
    pack.def.mock!.itemCount = 2;
    expect(mockPlan(pack, false).shorter).toEqual([]);
  });
  it("halves the mock a small bank really gives", () => {
    const pack = big(15);
    expect(mockPlan(pack, false)).toMatchObject({ itemCount: 30, short: true, shorter: [{ length: "half", itemCount: 15, timeLimitMinutes: 18 }] });
    expect(mockExam(pack, false, mulberry32(1), "half")).toMatchObject({ short: false, requested: 15 });
  });
  it("follows the weights and still asks something from every domain", () => {
    expect(perDomain(big(100), mockExam(big(100), false, mulberry32(1), "quick").questions)).toEqual([18, 2]);
    const tiny = big(100, [99.5, 0.5]);
    const qs = mockExam(tiny, false, mulberry32(1), "quick").questions;
    expect(perDomain(tiny, qs)).toEqual([19, 1]);
    expect(new Set(qs.map((q) => q.id)).size).toBe(20);
  });
  it("leans toward the weaker domain, and never drops the strong one", () => {
    const pack = big(100, [50, 50]);
    const lean = new Map([["1", 0.2], ["2", 0.8]]);
    expect(perDomain(pack, mockExam(pack, false, mulberry32(1), "quick", lean).questions)).toEqual([4, 16]);
    const extreme = new Map([["1", 0.001], ["2", 1]]);
    expect(perDomain(pack, mockExam(pack, false, mulberry32(1), "quick", extreme).questions)).toEqual([1, 19]);
  });

  const attempt = (over: Partial<Attempt>, answers: [string, string, string | null, boolean, boolean][]): Attempt => ({
    schemaVersion: 1, id: "a", packId: "example", mode: "exam", kind: "mock", formId: null, title: "", note: null, source: "topics", length: "full", lean: false,
    startedAt: "2026-01-01T10:00:00Z", finishedAt: "2026-01-01T11:00:00Z", timeLimitMinutes: null, timerExpiredAtIndex: null, summary: null,
    items: answers.map(([questionId, subdomain, answer, correct, guess]) => ({ questionId, subdomain, optionOrder: [], answer, correct, guess, secondsSpent: 1 })), ...over,
  });
  it("weighs a domain by the credit missed there, with no history giving no lean", () => {
    const pack = examplePack();
    expect(leanFactors(pack, [])).toBeNull();
    expect(leanFactors(pack, [attempt({ finishedAt: null }, [["ex-0001", "1.1", "a", false, false]])])).toBeNull();
    const f = leanFactors(pack, [attempt({}, [["x1", "1.1", "a", true, false], ["x2", "1.1", "a", true, true], ["x3", "2.1", "a", false, false], ["x4", "2.1", null, false, false]])])!;
    expect(f.get("1")).toBeCloseTo(1 - 2.5 / 4);
    expect(f.get("2")).toBeCloseTo(1 - 1 / 3);
  });
  it("ignores answers an open exam holds, so the draw cannot hint at them", () => {
    const pack = examplePack();
    const wrong: [string, string, string, boolean, boolean] = ["ex-0001", "1.1", "a", false, false];
    const open = attempt({ id: "open", startedAt: "2026-01-01T09:00:00Z", finishedAt: null }, [["ex-0001", "1.1", null, false, false]]);
    expect(leanFactors(pack, [attempt({}, [wrong])])).not.toBeNull();
    expect(leanFactors(pack, [attempt({}, [wrong]), open])).toBeNull();
  });
});
