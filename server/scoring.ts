import type { Pack } from "./packs";
import type { AttemptItem } from "./schema";
import type { Rating, Score, Summary } from "../shared/types";

export function ratingFor(score: number, thresholds: [number, number]): Rating {
  if (score < thresholds[0]) return 1;
  if (score < thresholds[1]) return 2;
  return 3;
}

export function itemPoints(item: AttemptItem, guessCredit: number): number {
  if (!item.correct) return 0;
  return item.guess ? guessCredit : 1;
}

function tally(items: AttemptItem[], guessCredit: number): Score {
  const asked = items.length;
  const points = items.reduce((s, i) => s + itemPoints(i, guessCredit), 0);
  return {
    asked,
    correct: items.filter((i) => i.correct).length,
    guessed: items.filter((i) => i.guess).length,
    points,
    score: asked ? points / asked : 0,
  };
}

/**
 * Subdomain and domain results are computed over answered items only, so an area the
 * attempt never reached is untested rather than weak. `asked` stays the number of items
 * the area had and `answered` is how many were answered; with none answered the area is
 * `notReached` and has score 0 and no rating.
 */
function areaTally(items: AttemptItem[], guessCredit: number) {
  const answeredItems = items.filter((i) => i.answer !== null);
  const t = tally(answeredItems, guessCredit);
  return { ...t, asked: items.length, answered: answeredItems.length, notReached: answeredItems.length === 0 };
}

/**
 * Scores the items of an attempt. Overall, unanswered items count as asked and earn nothing.
 * Subdomain and domain results use answered items only (see areaTally). Readiness is the
 * weighted mean of domain scores over the domains with answered items, so a partial quiz or
 * an early finish is not dragged down by domains it never touched.
 */
export function summarize(pack: Pack, items: AttemptItem[]): Summary {
  const { guessCredit, thresholds } = pack.def.rating;
  const bySubdomain: Summary["bySubdomain"] = {};
  const byDomain: Summary["byDomain"] = {};
  const domainTitleOf = pack.subdomainDomain;

  for (const [sid] of domainTitleOf) {
    const subset = items.filter((i) => i.subdomain === sid);
    if (!subset.length) continue;
    const t = areaTally(subset, guessCredit);
    bySubdomain[sid] = { ...t, rating: t.notReached ? null : ratingFor(t.score, thresholds) };
  }
  for (const dom of pack.def.domains) {
    const subset = items.filter((i) => domainTitleOf.get(i.subdomain) === dom.id);
    if (!subset.length) continue;
    byDomain[dom.id] = { ...areaTally(subset, guessCredit), weight: dom.weight };
  }

  const reached = Object.values(byDomain).filter((d) => !d.notReached);
  const weightSum = reached.reduce((s, d) => s + d.weight, 0);
  const readiness = weightSum ? reached.reduce((s, d) => s + d.score * d.weight, 0) / weightSum : 0;

  const studyNext = Object.entries(bySubdomain)
    .flatMap(([subdomain, r]) => (r.rating === null ? [] : [[subdomain, r as typeof r & { rating: Rating }] as const]))
    .map(([subdomain, r]) => {
      const weight = pack.def.domains.find((d) => d.id === domainTitleOf.get(subdomain))?.weight ?? 0;
      return { subdomain, rating: r.rating, score: r.score, weight, priority: (1 - r.score) * weight };
    })
    .filter((s) => s.priority > 0)
    .sort((a, b) => b.priority - a.priority || a.subdomain.localeCompare(b.subdomain, undefined, { numeric: true }));

  return {
    overall: { ...tally(items, guessCredit), answered: items.filter((i) => i.answer !== null).length },
    byDomain,
    bySubdomain,
    readiness,
    studyNext,
  };
}
