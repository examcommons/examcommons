import { Router } from "express";
import { z } from "zod";
import type { AttemptStore } from "./attempts";
import { PackFile } from "./pack-file";
import type { Pack } from "./packs";
import { isoDate } from "./schema";
import {
  CARD_GAPS_DAYS, CARD_SESSION_MAX, type CardReview, type CardReviewRequest, type CardsResponse, type ExamPlan, type PlanResponse,
} from "../shared/cards";

const ID = /^[A-Za-z0-9._-]+$/;
/** Far past the last gap. A saved step may never pass it, or the whole file would fail to load. */
const STEP_MAX = 1000;
const instant = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "must be a date and time");
export const cardReviewSchema = z.object({
  cardId: z.string().regex(ID), step: z.number().int().min(0).max(STEP_MAX), dueAt: instant, reviewedAt: instant,
});
export const examPlanSchema = z.object({ examDate: isoDate, setAt: instant });

export class CardStore extends PackFile<{ reviews: CardReview[] }> {
  constructor(dataDir: string) {
    super(dataDir, "cards", z.object({ reviews: z.array(cardReviewSchema) }));
  }
  /** One entry per card. An edited file may repeat a card; its last entry counts, everywhere. */
  list(packId: string): CardReview[] {
    return [...new Map((this.read(packId)?.reviews ?? []).map((r) => [r.cardId, r])).values()];
  }
}
export class PlanStore extends PackFile<ExamPlan> {
  constructor(dataDir: string) {
    super(dataDir, "plans", examPlanSchema);
  }
}

const HOUR = 3_600_000;
/** Someone who studies at about the same time each day may start a little earlier than yesterday. */
const EARLY_HOURS = 4;

/** A known card waits for the next, longer gap; a missed one starts over and is due at once. */
export function nextReview(cardId: string, previous: CardReview | undefined, knew: boolean, at: Date): CardReview {
  const step = knew ? Math.min((previous?.step ?? 0) + 1, STEP_MAX) : 0;
  const days = CARD_GAPS_DAYS[Math.min(step, CARD_GAPS_DAYS.length) - 1];
  const wait = days === undefined ? 0 : (days * 24 - EARLY_HOURS) * HOUR;
  return { cardId, step, dueAt: new Date(at.getTime() + wait).toISOString(), reviewedAt: at.toISOString() };
}

export interface CardDeps {
  packOf: (id: string) => Pack;
  attempts: AttemptStore;
  cards: CardStore;
  plans: PlanStore;
  now: () => Date;
  /** Builds the error the app's handler turns into a JSON response with this status. */
  fail: (status: number, message: string) => Error;
}

export function cardRoutes({ packOf, attempts, cards, plans, now, fail }: CardDeps): Router {
  const r = Router();

  /**
   * A card states facts about its subdomain and nothing ties it to single questions, so while an
   * open exam has an unanswered question on a subdomain, none of that subdomain's cards leave the
   * server: any of them could answer it. The subdomain counts both as the attempt recorded it and
   * as the pack has it now, since an update may have moved the question.
   */
  const heldSubdomains = (pack: Pack): Set<string> => {
    const open = attempts.list().filter((a) => a.packId === pack.def.id && a.mode === "exam" && a.finishedAt === null);
    const pending = open.flatMap((a) => a.items.filter((i) => i.answer === null));
    return new Set(pending.flatMap((i) => [i.subdomain, pack.byId.get(i.questionId)?.subdomain ?? i.subdomain]));
  };

  r.get("/packs/:packId/cards", (req, res) => {
    const pack = packOf(req.params.packId);
    const held = heldSubdomains(pack);
    const all = pack.cards.filter((c) => c.status === "reviewed");
    const open = all.filter((c) => !held.has(c.subdomain));
    const reviews = new Map(cards.list(pack.def.id).map((x) => [x.cardId, x]));
    const at = now().getTime();
    const rated = open.filter((c) => reviews.has(c.id)).map((c) => ({ c, dueAt: Date.parse(reviews.get(c.id)!.dueAt) })).sort((a, b) => a.dueAt - b.dueAt);
    const due = rated.filter((x) => x.dueAt <= at);
    const fresh = open.filter((c) => !reviews.has(c.id));
    const later = rated.find((x) => x.dueAt > at);
    const body: CardsResponse = {
      total: all.length, held: all.length - open.length, due: due.length, fresh: fresh.length,
      nextDueAt: later && !due.length ? new Date(later.dueAt).toISOString() : null,
      session: [...due.map((x) => x.c), ...fresh].slice(0, CARD_SESSION_MAX).map((c) => ({
        id: c.id, subdomain: c.subdomain, front: c.front, back: c.back, sources: c.sources, isNew: !reviews.has(c.id),
      })),
    };
    res.json(body);
  });

  r.post("/packs/:packId/cards/:cardId/review", (req, res) => {
    const pack = packOf(req.params.packId);
    const card = pack.cards.find((c) => c.id === req.params.cardId && c.status === "reviewed");
    if (!card) throw fail(404, "unknown card");
    const knew = (req.body as CardReviewRequest | undefined)?.knew;
    if (typeof knew !== "boolean") throw fail(400, "Say whether you knew the card");
    const list = cards.list(pack.def.id);
    const previous = list.find((x) => x.cardId === card.id);
    // Only due and new cards are served, so a rating for one that is not due repeats a request
    // already recorded (a retry, or a second tab). Counting it again would stretch the gap.
    if (previous && Date.parse(previous.dueAt) > now().getTime()) return void res.json(previous);
    const review = nextReview(card.id, previous, knew, now());
    cards.write(pack.def.id, { reviews: [...list.filter((x) => x.cardId !== card.id), review] });
    res.json(review);
  });

  const plan = (pack: Pack): PlanResponse => {
    const answered = new Set(attempts.list().filter((a) => a.packId === pack.def.id).flatMap((a) => a.items.filter((i) => i.answer !== null).map((i) => i.questionId)));
    const bank = pack.questions.filter((q) => q.status === "reviewed");
    return { examDate: plans.read(pack.def.id)?.examDate ?? null, bank: bank.length, remaining: bank.filter((q) => !answered.has(q.id)).length };
  };

  r.get("/packs/:packId/plan", (req, res) => {
    res.json(plan(packOf(req.params.packId)));
  });

  r.put("/packs/:packId/plan", (req, res) => {
    const pack = packOf(req.params.packId);
    const date = isoDate.safeParse((req.body as { examDate?: unknown } | undefined)?.examDate);
    if (!date.success) throw fail(400, "Give the exam date as a real date, year first (YYYY-MM-DD)");
    plans.write(pack.def.id, { examDate: date.data, setAt: now().toISOString() });
    res.json(plan(pack));
  });

  r.delete("/packs/:packId/plan", (req, res) => {
    const pack = packOf(req.params.packId);
    plans.remove(pack.def.id);
    res.json(plan(pack));
  });

  return r;
}
