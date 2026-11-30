import { describe, expect, it } from "vitest";
import { allocate, mockExam, mockPlan, quizSelection } from "../server/sampling";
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
    expect(mockPlan(pack, false)).toEqual({ itemCount: reviewed, timeLimitMinutes: Math.ceil((180 * reviewed) / 160), short: true });
    pack.def.exam.itemCount = 10;
    pack.def.exam.timeLimitMinutes = 12;
    expect(mockPlan(pack, false)).toEqual({ itemCount: 10, timeLimitMinutes: 12, short: false });
  });
});

describe("mock block", () => {
  it("sizes the mock from mock, not from the real exam facts", () => {
    const pack = examplePack();
    pack.def.exam.itemCount = undefined;
    pack.def.exam.timeLimitMinutes = undefined;
    pack.def.mock = { itemCount: 8, timeLimitMinutes: 10 };
    expect(mockPlan(pack, false)).toEqual({ itemCount: 8, timeLimitMinutes: 10, short: false });
    expect(mockExam(pack, false, mulberry32(1)).questions).toHaveLength(8);
  });
  it("prefers mock over exam when both are present and scales time when short", () => {
    const pack = examplePack();
    pack.def.exam.itemCount = 3;
    pack.def.exam.timeLimitMinutes = 3;
    pack.def.mock = { itemCount: 160, timeLimitMinutes: 180 };
    const reviewed = pack.questions.filter((q) => q.status === "reviewed").length;
    expect(mockPlan(pack, false)).toEqual({ itemCount: reviewed, timeLimitMinutes: Math.ceil((180 * reviewed) / 160), short: true });
  });
});
