import express, { type NextFunction, type Request, type Response } from "express";
import { randomBytes } from "node:crypto";
import { isIP } from "node:net";
import fs from "node:fs";
import path from "node:path";
import { AttemptStore } from "./attempts";
import { notesRouter, NoteStore } from "./notes";
import { backupRouter } from "./backup";
import { FlagStore } from "./flags";
import { cardRoutes, CardStore, PlanStore } from "./cards";
import { leanFactors, openExamHolds, studyQuestions, QUIZ_SOURCES } from "./review-sets";
import { studyRoutes } from "./study-routes";
import { scanPackDirs, pageTitle, type Pack } from "./packs";
import { mockExam, mockPlan, mockSize, mockTimeLimit, quizSelection, shuffle, spread, topicPool, type Rng } from "./sampling";
import { summarize } from "./scoring";
import type { Attempt, AttemptItem, Question } from "./schema";
import { APP_NOTICE } from "../shared/notice";
import type {
  AboutResponse, AnswerResponse, CardFacts, AttemptListItem, AttemptProgress, CurrentResponse, PackListResponse, PackMeta,
  ResultsResponse, ReviewItem, StartRequest,
} from "../shared/types";

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Display letters in presented order: A, B, C... Results use these, never pack option ids. */
const letter = (i: number) => String.fromCharCode(65 + i);

/**
 * Opaque tokens for one question's options. They are random so that nothing the client sees
 * correlates with pack option ids, which a pack may assign in a pattern (the key always "a").
 * A token never equals one of the question's own option ids.
 */
export function newTokens(optionIds: readonly string[]): string[] {
  const used = new Set(optionIds);
  return optionIds.map(() => {
    let t: string;
    do t = randomBytes(4).toString("hex");
    while (used.has(t));
    used.add(t);
    return t;
  });
}

const tokensOf = (item: AttemptItem): string[] => {
  if (!item.optionTokens || item.optionTokens.length !== item.optionOrder.length) item.optionTokens = newTokens(item.optionOrder);
  return item.optionTokens;
};

export interface AppOptions { packsDirs: string[]; dataDir: string; webDir?: string; host?: string; allowedHosts?: string[]; rng?: Rng; now?: () => Date }

function requestHost(value: string | undefined): string | null {
  if (!value) return null;
  const host = value.toLowerCase();
  if (host.startsWith("[")) {
    const match = /^\[([^\]]+)\](?::\d+)?$/.exec(host);
    return match && isIP(match[1]!) === 6 ? match[1]! : null;
  }
  if (isIP(host) === 6) return host;
  return /^([^:\s]+)(?::\d+)?$/.exec(host)?.[1] ?? null;
}

export function createApp(opts: AppOptions) {
  const rng = opts.rng ?? Math.random;
  const now = opts.now ?? (() => new Date());
  const store = new AttemptStore(opts.dataDir);
  const flags = new FlagStore(opts.dataDir);
  const cards = new CardStore(opts.dataDir);
  const plans = new PlanStore(opts.dataDir);
  let registry = scanPackDirs(opts.packsDirs);

  const packOf = (id: string): Pack => {
    const p = registry.packs.get(id);
    if (!p) throw new HttpError(404, `unknown pack "${id}"`);
    return p;
  };
  const attemptOf = (id: string): Attempt => {
    const a = /^[A-Za-z0-9._-]+$/.test(id) ? store.get(id) : null;
    if (!a) throw new HttpError(404, "unknown attempt");
    // Records written before option tokens existed get them on first load, so they can be resumed.
    if (!a.finishedAt && a.items.some((i) => i.optionTokens?.length !== i.optionOrder.length)) {
      a.items.forEach(tokensOf);
      store.save(a);
    }
    return a;
  };

  /** The pack may have changed since the attempt started; a missing question or option is a 409, not a crash. */
  const questionOf = (a: Attempt, item: AttemptItem) => {
    const q = packOf(a.packId).byId.get(item.questionId);
    if (!q) throw new HttpError(409, `this attempt refers to question "${item.questionId}", which its pack no longer has`);
    return q;
  };
  const optionOf = (q: Question, optionId: string, a: Attempt) => {
    const o = q.options.find((x) => x.id === optionId);
    if (!o) throw new HttpError(409, `this attempt refers to an option of question "${q.id}" that its pack no longer has (attempt ${a.id})`);
    return o;
  };

  const deadlineOf = (a: Attempt): Date | null =>
    a.timeLimitMinutes ? new Date(new Date(a.startedAt).getTime() + a.timeLimitMinutes * 60_000) : null;
  const firstUnanswered = (a: Attempt) => {
    const i = a.items.findIndex((x) => x.answer === null);
    return i < 0 ? a.items.length : i;
  };

  /** The first request after the deadline fixes the index the user had reached; the exam then continues untimed. */
  const checkExpiry = (a: Attempt): void => {
    const dl = deadlineOf(a);
    if (dl && a.timerExpiredAtIndex === null && !a.finishedAt && now() >= dl) {
      const reached = firstUnanswered(a);
      // A fully answered attempt reached the end in time; there is nothing to mark.
      if (reached < a.items.length) {
        a.timerExpiredAtIndex = reached;
        store.save(a);
      }
    }
  };

  const progress = (a: Attempt): AttemptProgress => ({
    id: a.id, packId: a.packId, mode: a.mode, kind: a.kind, formId: a.formId, title: a.title,
    startedAt: a.startedAt, finishedAt: a.finishedAt, total: a.items.length,
    answered: a.items.filter((i) => i.answer !== null).length,
    timeLimitMinutes: a.timeLimitMinutes, timerExpiredAtIndex: a.timerExpiredAtIndex,
    deadline: deadlineOf(a)?.toISOString() ?? null, serverNow: now().toISOString(), note: a.note,
  });

  /** Level, format and fee for a catalog card; null when the pack has no profile. */
  const cardFacts = (def: Pack["def"]): CardFacts | null => {
    const pr = def.profile;
    if (!pr) return null;
    const out: CardFacts = {};
    if (pr.level) out.level = pr.level.value;
    const { itemCount, timeLimitMinutes } = def.exam;
    const counted = itemCount !== undefined && timeLimitMinutes !== undefined ? `${itemCount} items, ${timeLimitMinutes} min` : undefined;
    const format = pr.stats?.format?.value ?? counted ?? def.exam.summary;
    if (format) out.format = format;
    if (pr.stats?.fee) out.fee = { amount: pr.stats.fee.value.amount, currency: pr.stats.fee.value.currency };
    return out;
  };

  const app = express();
  const allowedHosts = new Set(["localhost", "127.0.0.1", "::1", ...(opts.allowedHosts ?? []).map((host) => host.trim().toLowerCase())]);
  if (opts.host && opts.host !== "0.0.0.0" && opts.host !== "::") allowedHosts.add(opts.host.toLowerCase());
  app.use((req, res, next) => {
    const host = requestHost(req.headers.host);
    if (host && allowedHosts.has(host)) return next();
    res.status(421).type("text/plain").send("Host not allowed. Set EXAMCOMMONS_ALLOWED_HOSTS to allow this name.");
  });
  // Backup and restore carry their own JSON parser (restore takes a large body), so they come before the default one.
  app.use("/api", backupRouter({
    attempts: store, notes: new NoteStore(opts.dataDir), flags, cards, plans, now,
    isInstalled: (id) => registry.packs.has(id),
    fail: (status, message) => new HttpError(status, message),
  }));
  app.use(express.json({ limit: "100kb" }));
  const api = express.Router();
  app.use("/api", api);

  api.get("/about", (_req, res) => {
    const body: AboutResponse = { notice: APP_NOTICE };
    res.json(body);
  });

  api.get("/packs", (_req, res) => {
    registry = scanPackDirs(opts.packsDirs);
    const body: PackListResponse = {
      packs: [...registry.packs.values()].map((p) => ({
        id: p.def.id, title: p.def.title, description: p.def.description,
        disclaimer: p.def.disclaimer, questionCount: p.questions.length,
        provider: p.def.provider ?? null, examCode: p.def.exam.code ?? null, examName: p.def.exam.name ?? null,
        card: cardFacts(p.def),
      })),
      invalid: registry.invalid,
    };
    res.json(body);
  });

  api.get("/packs/:packId", (req, res) => {
    const p = packOf(req.params.packId);
    const count = (sid: string, status: string) => p.questions.filter((q) => q.subdomain === sid && q.status === status).length;
    const body: PackMeta = {
      id: p.def.id, title: p.def.title, description: p.def.description, disclaimer: p.def.disclaimer,
      questionCount: p.questions.length, exam: p.def.exam, rating: p.def.rating, resources: p.def.resources,
      profile: p.def.profile ?? null, card: cardFacts(p.def),
      provider: p.def.provider ?? null, examCode: p.def.exam.code ?? null, examName: p.def.exam.name ?? null,
      domains: p.def.domains.map((d) => ({
        id: d.id, title: d.title, weight: d.weight,
        subdomains: d.subdomains.map((s) => ({ id: s.id, title: s.title, reviewed: count(s.id, "reviewed"), draft: count(s.id, "draft") })),
      })),
      mockSize: mockSize(p),
      mock: { reviewed: mockPlan(p, false), withDrafts: mockPlan(p, true) },
      forms: p.def.forms.map((f) => ({
        id: f.id, title: f.title, description: f.description, itemCount: f.questionIds.length,
        timeLimitMinutes: f.timeLimitMinutes ?? null,
      })),
      cardCount: p.cards.filter((c) => c.status === "reviewed").length,
      guide: {
        overview: p.guide.overview.map((o) => ({ slug: o.slug, title: o.title })),
        domains: [...p.guide.domains.keys()],
        subdomains: [...p.guide.subdomains.keys()],
      },
    };
    res.json(body);
  });

  api.use(studyRoutes({ packOf, attempts: store, flags, now, fail: (status, message) => new HttpError(status, message) }));

  api.use(cardRoutes({ packOf, attempts: store, cards, plans, now, fail: (status, message) => new HttpError(status, message) }));

  api.get("/packs/:packId/guide/:kind/:id", (req, res) => {
    const p = packOf(req.params.packId);
    const { kind, id } = req.params;
    let markdown: string | undefined;
    let title = id;
    if (kind === "overview") markdown = p.guide.overview.find((o) => o.slug === id)?.markdown;
    else if (kind === "domain") {
      markdown = p.guide.domains.get(id);
      title = p.def.domains.find((d) => d.id === id)?.title ?? id;
    } else if (kind === "subdomain") {
      markdown = p.guide.subdomains.get(id);
      title = p.subdomainTitle.get(id) ?? id;
    }
    if (markdown === undefined) throw new HttpError(404, "no such guide page");
    res.json({ title: pageTitle(markdown, title), markdown });
  });

  api.use("/packs/:packId/notes", notesRouter({
    dataDir: opts.dataDir, packOf, now,
    fail: (status, message) => {
      throw new HttpError(status, message);
    },
  }));

  api.post("/attempts", (req, res) => {
    const b = req.body as StartRequest;
    const p = packOf(String(b?.packId));
    const includeDrafts = b.includeDrafts === true;
    const startedAt = now();
    let questionIds: string[];
    let kind: Attempt["kind"];
    let title: string;
    let formId: string | null = null;
    let limit: number | null = null;
    let note: string | null = null;
    const length = b.length ?? "full";
    const lean = b.lean === true;
    if (!["quick", "half", "full"].includes(length)) throw new HttpError(400, `Unknown length "${String(length)}"`);
    if ((length !== "full" || lean) && (b.mode !== "exam" || b.formId || !b.mock)) throw new HttpError(400, "Only a mock exam has a length or leans toward weak domains");
    if (lean && length === "full") throw new HttpError(400, "Only a quick or half-length exam can lean toward weak domains");
    const source = b.source ?? "topics";
    if (!QUIZ_SOURCES.includes(source)) throw new HttpError(400, `Unknown source "${String(source)}"`);
    if (source !== "topics" && b.mode !== "quiz") throw new HttpError(400, "Only a quiz can draw from missed or flagged questions");

    if (b.mode === "exam" && b.formId) {
      const f = p.def.forms.find((x) => x.id === b.formId);
      if (!f) throw new HttpError(400, `Unknown form "${b.formId}"`);
      kind = "form"; formId = f.id; title = f.title;
      questionIds = f.questionIds;
      limit = f.timeLimitMinutes ?? null;
    } else if (b.mode === "exam" && b.mock) {
      const factors = lean ? leanFactors(p, store.list()) : null;
      const sel = mockExam(p, includeDrafts, rng, length, factors ?? undefined);
      if (!sel.questions.length) throw new HttpError(400, length === "full" ? "The pack has no questions to draw from" : "The question bank is too small for that length");
      kind = "mock";
      title = `${{ quick: "Quick exam", half: "Half-length exam", full: "Mock exam" }[length]}${lean ? ", weak domains first" : ""}`;
      questionIds = sel.questions.map((q) => q.id);
      limit = mockTimeLimit(p, questionIds.length);
      if (sel.short) note = `The question bank has ${questionIds.length} of the ${sel.requested} questions a full mock exam has, so this mock uses all of them with a proportional time limit.`;
      if (length !== "full") {
        note = `This is a ${length === "quick" ? "quick" : "half-length"} exam of ${questionIds.length} questions. It asks something from every domain that has questions, and its time limit is scaled to match.`;
        if (lean) {
          note += factors
            ? " It asks more from the domains where your results so far are weakest."
            : " There are no earlier results it can use yet, so it follows the exam's domain weights.";
        }
      }
    } else if (b.mode === "quiz") {
      const count = Math.max(1, Math.min(500, Math.floor(Number(b.count) || 10)));
      if (b.subdomains !== undefined && (!Array.isArray(b.subdomains) || b.subdomains.some((s) => typeof s !== "string"))) {
        throw new HttpError(400, "Subdomains must be an array of subdomain id strings");
      }
      const subs = b.subdomains ?? [];
      for (const s of subs) if (!p.subdomainDomain.has(s)) throw new HttpError(400, `Unknown subdomain "${s}"`);
      let qs: Question[];
      let heldCount = 0;
      if (source === "topics") {
        // Leave out questions unanswered in an open exam of this pack so quiz feedback cannot reveal them.
        const heldIds = openExamHolds(store.list())({ packId: p.def.id, finishedAt: null });
        const matching = topicPool(p, subs, includeDrafts);
        heldCount = matching.filter((q) => heldIds.has(q.id)).length;
        qs = quizSelection(p, subs, count, includeDrafts, rng, heldIds);
        if (!qs.length) {
          throw new HttpError(400, heldCount
            ? "The matching questions are all unanswered in an exam you have not finished. Finish or end that exam first."
            : "No questions match that selection.");
        }
        title = "Quiz";
      } else {
        if (subs.length) throw new HttpError(400, "Subdomains apply only to a quiz drawn from topics");
        // The server builds the set from finished attempts and stored flags; the client names no questions.
        const { questions: pool, held } = studyQuestions(p, source, store.list(), flags.ids(p.def.id), includeDrafts);
        heldCount = held;
        if (!pool.length) {
          throw new HttpError(400, held
            ? `The ${source === "missed" ? "missed" : "flagged"} questions are all unanswered in an exam you have not finished. Finish or end that exam first.`
            : source === "missed"
              ? "There are no missed questions to review. Finish an exam or quiz first, or answer them correctly already."
              : "There are no flagged questions. Flag a question for later first.");
        }
        qs = spread(pool, count, rng);
        title = source === "missed" ? "Review my misses" : "Flagged questions";
      }
      kind = "quiz";
      questionIds = qs.map((q) => q.id);
      const notes: string[] = [];
      if (qs.length < count) {
        notes.push(heldCount > 0
          ? `Only ${qs.length} ${qs.length === 1 ? "question is" : "questions are"} available.`
          : `Only ${qs.length} ${qs.length === 1 ? "question matches" : "questions match"} that selection.`);
      }
      if (heldCount > 0) {
        notes.push(`${heldCount} ${heldCount === 1 ? "question was" : "questions were"} held back because ${heldCount === 1 ? "it is" : "they are"} unanswered in an exam you have not finished.`);
      }
      if (notes.length) note = notes.join(" ");
    } else {
      throw new HttpError(400, "Choose a form, a mock exam or a quiz");
    }

    const attempt: Attempt = {
      schemaVersion: 1,
      id: store.newId(startedAt, b.mode, formId ?? kind),
      packId: p.def.id, mode: b.mode, kind, formId, title, note, source, length, lean,
      startedAt: startedAt.toISOString(), finishedAt: null,
      timeLimitMinutes: b.mode === "exam" ? limit : null,
      timerExpiredAtIndex: null,
      items: questionIds.map((qid) => {
        const q = p.byId.get(qid)!;
        const optionOrder = shuffle(q.options.map((o) => o.id), rng);
        return {
          questionId: qid, subdomain: q.subdomain, optionOrder, optionTokens: newTokens(optionOrder),
          answer: null, guess: false, correct: false, secondsSpent: 0,
        };
      }),
      summary: null,
    };
    store.save(attempt);
    res.status(201).json(progress(attempt));
  });

  api.get("/attempts", (req, res) => {
    const packId = typeof req.query.packId === "string" ? req.query.packId : null;
    const all = store.list();
    const heldFor = openExamHolds(all);
    const body: AttemptListItem[] = all
      .filter((a) => !packId || a.packId === packId)
      .map((a) => {
        let summary = a.summary ?? null;
        const held = heldFor(a);
        const visible = held.size ? a.items.filter((it) => !held.has(it.questionId)) : a.items;
        const heldCount = a.items.length - visible.length;
        // Recompute the listed score without held items so the score cannot reveal their answers.
        if (summary && a.finishedAt !== null && heldCount > 0) {
          const p = registry.packs.get(a.packId);
          summary = p ? summarize(p, visible) : null;
        }
        return {
          id: a.id, packId: a.packId, mode: a.mode, kind: a.kind, length: a.length, title: a.title, startedAt: a.startedAt,
          finishedAt: a.finishedAt, total: a.items.length,
          answered: a.items.filter((i) => i.answer !== null).length, heldCount, summary,
        };
      });
    res.json(body);
  });

  api.get("/attempts/:id", (req, res) => {
    const a = attemptOf(req.params.id);
    checkExpiry(a);
    res.json(progress(a));
  });

  api.get("/attempts/:id/current", (req, res) => {
    const a = attemptOf(req.params.id);
    if (a.finishedAt) throw new HttpError(409, "attempt is finished");
    checkExpiry(a);
    const index = firstUnanswered(a);
    const item = a.items[index];
    if (!item) throw new HttpError(409, "every question is answered; finish the attempt");
    const q = questionOf(a, item);
    // Only a per-attempt token and the text leave the server: no pack option id, correct flag,
    // rationale or sources.
    const tokens = tokensOf(item);
    const body: CurrentResponse = {
      attempt: progress(a), index,
      question: {
        id: q.id, stem: q.stem,
        options: item.optionOrder.map((oid, i) => ({ id: tokens[i]!, text: optionOf(q, oid, a).text })),
      },
      flagged: flags.ids(a.packId).has(q.id),
    };
    res.json(body);
  });

  api.post("/attempts/:id/answer", (req, res) => {
    const a = attemptOf(req.params.id);
    if (a.finishedAt) throw new HttpError(409, "attempt is finished");
    checkExpiry(a);
    const index = firstUnanswered(a);
    const item = a.items[index];
    if (!item) throw new HttpError(409, "every question is answered");
    const q = questionOf(a, item);
    const tokens = tokensOf(item);
    const pos = tokens.indexOf(String(req.body?.answer));
    if (pos < 0) throw new HttpError(400, "answer is not an option of this question");
    const answer = item.optionOrder[pos]!;
    const keyed = optionOf(q, answer, a);
    item.answer = answer;
    item.guess = req.body?.guess === true;
    item.correct = keyed.correct === true;
    const secs = Number(req.body?.secondsSpent);
    item.secondsSpent = Number.isFinite(secs) ? Math.min(Math.max(Math.round(secs), 0), 86_400) : 0;
    store.save(a);
    const answered = a.items.filter((i) => i.answer !== null).length;
    const body: AnswerResponse = { ok: true, answered, total: a.items.length, done: answered === a.items.length };
    if (a.mode === "quiz") {
      // Never send the key, correctness, rationale or sources while an open exam of this pack has this question unanswered.
      const held = openExamHolds(store.list())(a);
      body.feedback = held.has(q.id)
        ? { held: true }
        : {
            correct: item.correct,
            correctOption: tokens[item.optionOrder.indexOf(q.options.find((o) => o.correct)?.id ?? "")] ?? "",
            rationale: q.rationale, sources: q.sources, subdomain: q.subdomain,
          };
    }
    res.json(body);
  });

  api.post("/attempts/:id/finish", (req, res) => {
    const a = attemptOf(req.params.id);
    if (!a.finishedAt) {
      checkExpiry(a);
      if (a.mode === "quiz") a.items = a.items.filter((i) => i.answer !== null);
      if (a.items.length === 0) throw new HttpError(400, "nothing was answered");
      a.finishedAt = now().toISOString();
      a.summary = summarize(packOf(a.packId), a.items);
      store.save(a);
    }
    res.json(progress(a));
  });

  api.get("/attempts/:id/results", (req, res) => {
    const a = attemptOf(req.params.id);
    if (!a.finishedAt) throw new HttpError(409, "attempt is not finished");
    const p = packOf(a.packId);
    const flagged = flags.ids(a.packId);
    const held = openExamHolds(store.list())(a);
    const hasHeld = a.items.some((it) => held.has(it.questionId));
    const review: ReviewItem[] = a.items.map((it, index) => {
      const q = questionOf(a, it);
      const letterOf = (oid: string | null | undefined) => {
        const i = oid == null ? -1 : it.optionOrder.indexOf(oid);
        return i < 0 ? null : letter(i);
      };
      const base = {
        index, questionId: q.id, subdomain: q.subdomain, stem: q.stem,
        answer: letterOf(it.answer), guess: it.guess, secondsSpent: it.secondsSpent,
        flagged: flagged.has(q.id),
      };
      if (held.has(q.id)) {
        return {
          ...base,
          held: true,
          options: it.optionOrder.map((oid, i) => ({ letter: letter(i), text: optionOf(q, oid, a).text })),
        };
      }
      return {
        ...base,
        options: it.optionOrder.map((oid, i) => {
          const o = optionOf(q, oid, a);
          return { letter: letter(i), text: o.text, correct: o.correct === true };
        }),
        correct: it.correct,
        strongestDistractor: letterOf(q.strongestDistractor), rationale: q.rationale, sources: q.sources,
      };
    });
    const idx = a.timerExpiredAtIndex;
    const inTimeItems = idx === null ? [] : a.items.slice(0, idx).filter((it) => !held.has(it.questionId));
    const inTime = idx === null ? null : { answered: idx, score: inTimeItems.length ? summarize(p, inTimeItems).overall.score : null };
    // Compute the returned summary over non-held items only so the score cannot reveal a held answer; the stored summary stays intact.
    const summary = hasHeld ? summarize(p, a.items.filter((it) => !held.has(it.questionId))) : (a.summary ?? summarize(p, a.items));
    const body: ResultsResponse = { attempt: progress(a), summary, inTime, review };
    res.json(body);
  });

  if (opts.webDir && fs.existsSync(opts.webDir)) {
    const webDir = opts.webDir;
    app.use(express.static(webDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api")) return next();
      res.sendFile(path.join(webDir, "index.html"));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    const bad = (err as { status?: number })?.status;
    const type = (err as { type?: string })?.type;
    if (type === "entity.too.large") return res.status(413).json({ error: "the request body is too large" });
    if (type === "entity.parse.failed") return res.status(400).json({ error: "the request body is not valid JSON" });
    if (bad && bad < 500) return res.status(bad).json({ error: "bad request" });
    console.error(err);
    res.status(500).json({ error: "internal error" });
  });
  return app;
}
