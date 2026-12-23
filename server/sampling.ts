import type { Pack } from "./packs";
import type { Question } from "./schema";
import type { MockLength, MockPlan } from "../shared/types";

export type Rng = () => number;

export function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Takes `n` questions from the pool, cycling through subdomains so each is covered evenly. */
export function spread(pool: Question[], n: number, rng: Rng): Question[] {
  const groups = new Map<string, Question[]>();
  for (const q of shuffle(pool, rng)) {
    if (!groups.has(q.subdomain)) groups.set(q.subdomain, []);
    groups.get(q.subdomain)!.push(q);
  }
  const queues = shuffle([...groups.values()], rng);
  const out: Question[] = [];
  while (out.length < n && queues.some((g) => g.length)) {
    for (const g of queues) {
      const q = g.shift();
      if (q && out.length < n) out.push(q);
    }
  }
  return out;
}

export interface MockSelection { questions: Question[]; requested: number; short: boolean }

/** Splits `total` across weights by largest remainder. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const exact = weights.map((w) => (total * w) / sum);
  const base = exact.map(Math.floor);
  let left = total - base.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r);
  for (const { i } of order) {
    if (left <= 0) break;
    base[i] = (base[i] as number) + 1;
    left--;
  }
  return base;
}

/** Questions in a quick exam. */
export const QUICK_ITEMS = 20;

const eligibleFor = (pack: Pack, includeDrafts: boolean) => pack.questions.filter((q) => includeDrafts || q.status === "reviewed");

/**
 * Draws a mock exam's questions, spread across domains by weight. A domain with too few questions
 * gives up what it has and its shortfall moves to the heaviest domains with spare questions.
 * When the whole bank is smaller than a full mock, a full one uses every question and sets `short`.
 * A shorter exam still asks at least one question from every domain that has any. `lean` holds a
 * multiplier for each domain's weight, from `leanFactors`.
 */
export function mockExam(pack: Pack, includeDrafts: boolean, rng: Rng, length: MockLength = "full", lean?: ReadonlyMap<string, number>): MockSelection {
  const eligible = eligibleFor(pack, includeDrafts);
  const full = mockSize(pack).itemCount;
  if (length === "full" && eligible.length <= full) {
    return { questions: shuffle(eligible, rng), requested: full, short: eligible.length < full };
  }
  const requested = length === "full" ? full : mockPlan(pack, includeDrafts).shorter.find((s) => s.length === length)?.itemCount ?? 0;
  if (!requested) return { questions: [], requested, short: false };
  const domains = pack.def.domains;
  const pools = domains.map((d) => eligible.filter((q) => pack.subdomainDomain.get(q.subdomain) === d.id));
  const want = allocate(requested, domains.map((d) => d.weight * (lean?.get(d.id) ?? 1)));
  if (length !== "full") {
    want.forEach((w, i) => {
      if (w > 0 || !pools[i]!.length) return;
      const most = want.indexOf(Math.max(...want));
      want[most] = want[most]! - 1;
      want[i] = 1;
    });
  }
  const take = want.map((w, i) => Math.min(w, (pools[i] as Question[]).length));
  let shortfall = requested - take.reduce((x, y) => x + y, 0);
  const byWeight = domains.map((d, i) => ({ i, w: d.weight })).sort((x, y) => y.w - x.w);
  while (shortfall > 0) {
    let moved = false;
    for (const { i } of byWeight) {
      if (shortfall > 0 && (take[i] as number) < (pools[i] as Question[]).length) {
        take[i] = (take[i] as number) + 1;
        shortfall--;
        moved = true;
      }
    }
    if (!moved) break;
  }
  const picked = pools.flatMap((p, i) => spread(p, take[i] as number, rng));
  return { questions: shuffle(picked, rng), requested, short: false };
}

/** Eligible questions for a topic quiz: in the chosen subdomains (or all when none are chosen), respecting drafts. */
export function topicPool(pack: Pack, subdomains: string[], includeDrafts: boolean): Question[] {
  const chosen = new Set(subdomains);
  return pack.questions.filter((q) => (chosen.size === 0 || chosen.has(q.subdomain)) && (includeDrafts || q.status === "reviewed"));
}

/** A focus quiz: up to `count` questions from the chosen subdomains (all subdomains when none are chosen), leaving out excluded ids. */
export function quizSelection(
  pack: Pack, subdomains: string[], count: number, includeDrafts: boolean, rng: Rng, exclude?: ReadonlySet<string>,
): Question[] {
  const pool = exclude?.size ? topicPool(pack, subdomains, includeDrafts).filter((q) => !exclude.has(q.id)) : topicPool(pack, subdomains, includeDrafts);
  return spread(pool, count, rng);
}

/** The size a full mock exam has: the pack's `mock` block when present, else its `exam` block (the schema guarantees one of them). */
export function mockSize(pack: Pack): { itemCount: number; timeLimitMinutes: number } {
  const { mock, exam } = pack.def;
  return mock ?? { itemCount: exam.itemCount as number, timeLimitMinutes: exam.timeLimitMinutes as number };
}

/** A mock exam's time limit: the full mock's limit, scaled down when the bank holds fewer questions. */
export function mockTimeLimit(pack: Pack, count: number): number {
  const { itemCount, timeLimitMinutes } = mockSize(pack);
  return count < itemCount ? Math.max(1, Math.ceil((timeLimitMinutes * count) / itemCount)) : timeLimitMinutes;
}

/**
 * What a mock exam drawn now would hold, so the UI can state the real count and time before it
 * starts. A shorter exam is offered only when it is shorter than the next one up and has room for
 * every domain.
 */
export function mockPlan(pack: Pack, includeDrafts: boolean): MockPlan {
  const eligible = eligibleFor(pack, includeDrafts).length;
  const full = mockSize(pack).itemCount;
  const itemCount = Math.min(eligible, full);
  const half = Math.ceil(itemCount / 2);
  const shorter: MockPlan["shorter"] = [];
  const offer = (length: "quick" | "half", n: number) => {
    if (n >= pack.def.domains.length && n < itemCount) shorter.push({ length, itemCount: n, timeLimitMinutes: mockTimeLimit(pack, n) });
  };
  offer("half", half);
  if (QUICK_ITEMS < half) offer("quick", QUICK_ITEMS);
  return { itemCount, timeLimitMinutes: mockTimeLimit(pack, itemCount), short: itemCount < full, shorter };
}
