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
 * Scores the items of an attempt. Unanswered items count as asked and earn nothing.
 * Readiness is the weighted mean of domain scores over the domains that were asked, so a
 * partial quiz is not dragged down by domains it never touched.
 */
export function summarize(pack: Pack, items: AttemptItem[]): Summary {
  const { guessCredit, thresholds } = pack.def.rating;
  const bySubdomain: Summary["bySubdomain"] = {};
  const byDomain: Summary["byDomain"] = {};
  const domainTitleOf = pack.subdomainDomain;

  for (const [sid] of domainTitleOf) {
    const subset = items.filter((i) => i.subdomain === sid);
    if (!subset.length) continue;
    const t = tally(subset, guessCredit);
    bySubdomain[sid] = { ...t, rating: ratingFor(t.score, thresholds) };
  }
  for (const dom of pack.def.domains) {
    const subset = items.filter((i) => domainTitleOf.get(i.subdomain) === dom.id);
    if (!subset.length) continue;
    byDomain[dom.id] = { ...tally(subset, guessCredit), weight: dom.weight };
  }

  const asked = Object.values(byDomain);
  const weightSum = asked.reduce((s, d) => s + d.weight, 0);
  const readiness = weightSum ? asked.reduce((s, d) => s + d.score * d.weight, 0) / weightSum : 0;

  const studyNext = Object.entries(bySubdomain)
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
