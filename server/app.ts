import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { AttemptStore } from "./attempts";
import { scanPackDirs, pageTitle, type Pack } from "./packs";
import { mockExam, quizSelection, shuffle, type Rng } from "./sampling";
import { summarize } from "./scoring";
import type { Attempt } from "./schema";
import type {
  AnswerResponse, AttemptListItem, AttemptProgress, CurrentResponse, PackListResponse, PackMeta,
  ResultsResponse, ReviewItem, StartRequest,
} from "../shared/types";

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface AppOptions { packsDirs: string[]; dataDir: string; webDir?: string; rng?: Rng; now?: () => Date }

export function createApp(opts: AppOptions) {
  const rng = opts.rng ?? Math.random;
  const now = opts.now ?? (() => new Date());
  const store = new AttemptStore(opts.dataDir);
  let registry = scanPackDirs(opts.packsDirs);

  const packOf = (id: string): Pack => {
    const p = registry.packs.get(id);
    if (!p) throw new HttpError(404, `unknown pack "${id}"`);
    return p;
  };
  const attemptOf = (id: string): Attempt => {
    const a = /^[A-Za-z0-9._-]+$/.test(id) ? store.get(id) : null;
    if (!a) throw new HttpError(404, "unknown attempt");
    return a;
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
      a.timerExpiredAtIndex = firstUnanswered(a);
      store.save(a);
    }
  };

  const progress = (a: Attempt): AttemptProgress => ({
    id: a.id, packId: a.packId, mode: a.mode, kind: a.kind, formId: a.formId, title: a.title,
    startedAt: a.startedAt, finishedAt: a.finishedAt, total: a.items.length,
    answered: a.items.filter((i) => i.answer !== null).length,
    timeLimitMinutes: a.timeLimitMinutes, timerExpiredAtIndex: a.timerExpiredAtIndex,
    deadline: deadlineOf(a)?.toISOString() ?? null, serverNow: now().toISOString(), note: a.note,
  });

  const app = express();
  app.use(express.json({ limit: "100kb" }));
  const api = express.Router();
  app.use("/api", api);

  api.get("/packs", (_req, res) => {
    registry = scanPackDirs(opts.packsDirs);
    const body: PackListResponse = {
      packs: [...registry.packs.values()].map((p) => ({
        id: p.def.id, title: p.def.title, description: p.def.description,
        disclaimer: p.def.disclaimer, questionCount: p.questions.length,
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
      questionCount: p.questions.length, exam: p.def.exam, rating: p.def.rating,
      domains: p.def.domains.map((d) => ({
        id: d.id, title: d.title, weight: d.weight,
        subdomains: d.subdomains.map((s) => ({ id: s.id, title: s.title, reviewed: count(s.id, "reviewed"), draft: count(s.id, "draft") })),
      })),
      forms: p.def.forms.map((f) => ({
        id: f.id, title: f.title, description: f.description, itemCount: f.questionIds.length,
        timeLimitMinutes: f.timeLimitMinutes ?? null,
      })),
      guide: {
        overview: p.guide.overview.map((o) => ({ slug: o.slug, title: o.title })),
        domains: [...p.guide.domains.keys()],
        subdomains: [...p.guide.subdomains.keys()],
      },
    };
    res.json(body);
  });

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

    if (b.mode === "exam" && b.formId) {
      const f = p.def.forms.find((x) => x.id === b.formId);
      if (!f) throw new HttpError(400, `unknown form "${b.formId}"`);
      kind = "form"; formId = f.id; title = f.title;
      questionIds = f.questionIds;
      limit = f.timeLimitMinutes ?? null;
    } else if (b.mode === "exam" && b.mock) {
      const sel = mockExam(p, includeDrafts, rng);
      if (!sel.questions.length) throw new HttpError(400, "the pack has no questions to draw from");
      kind = "mock"; title = "Mock exam";
      questionIds = sel.questions.map((q) => q.id);
      limit = sel.short
        ? Math.max(1, Math.ceil((p.def.exam.timeLimitMinutes * questionIds.length) / sel.requested))
        : p.def.exam.timeLimitMinutes;
      if (sel.short) note = `The question bank has ${questionIds.length} of the ${sel.requested} questions the real exam asks, so this mock uses all of them with a proportional time limit.`;
    } else if (b.mode === "quiz") {
      const count = Math.max(1, Math.min(500, Math.floor(Number(b.count) || 10)));
      const subs = Array.isArray(b.subdomains) ? b.subdomains.map(String) : [];
      for (const s of subs) if (!p.subdomainDomain.has(s)) throw new HttpError(400, `unknown subdomain "${s}"`);
      const qs = quizSelection(p, subs, count, includeDrafts, rng);
      if (!qs.length) throw new HttpError(400, "no questions match that selection");
      kind = "quiz"; title = "Quiz";
      questionIds = qs.map((q) => q.id);
      if (qs.length < count) note = `Only ${qs.length} questions match that selection.`;
    } else {
      throw new HttpError(400, "choose a form, a mock exam or a quiz");
    }

    const attempt: Attempt = {
      schemaVersion: 1,
      id: store.newId(startedAt, b.mode, formId ?? kind),
      packId: p.def.id, mode: b.mode, kind, formId, title, note,
      startedAt: startedAt.toISOString(), finishedAt: null,
      timeLimitMinutes: b.mode === "exam" ? limit : null,
      timerExpiredAtIndex: null,
      items: questionIds.map((qid) => {
        const q = p.byId.get(qid)!;
        return {
          questionId: qid, subdomain: q.subdomain,
          optionOrder: shuffle(q.options.map((o) => o.id), rng),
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
    const body: AttemptListItem[] = store
      .list()
      .filter((a) => !packId || a.packId === packId)
      .map((a) => ({
        id: a.id, packId: a.packId, mode: a.mode, kind: a.kind, title: a.title, startedAt: a.startedAt,
        finishedAt: a.finishedAt, total: a.items.length,
        answered: a.items.filter((i) => i.answer !== null).length, summary: a.summary ?? null,
      }));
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
    const q = packOf(a.packId).byId.get(item.questionId)!;
    // Only id and text leave the server: no correct flag, rationale or sources.
    const body: CurrentResponse = {
      attempt: progress(a), index,
      question: {
        id: q.id, stem: q.stem,
        options: item.optionOrder.map((oid) => ({ id: oid, text: q.options.find((o) => o.id === oid)!.text })),
      },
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
    const answer = String(req.body?.answer);
    if (!item.optionOrder.includes(answer)) throw new HttpError(400, "answer is not an option of this question");
    const q = packOf(a.packId).byId.get(item.questionId)!;
    item.answer = answer;
    item.guess = req.body?.guess === true;
    item.correct = q.options.find((o) => o.id === answer)?.correct === true;
    const secs = Number(req.body?.secondsSpent);
    item.secondsSpent = Number.isFinite(secs) ? Math.min(Math.max(Math.round(secs), 0), 86_400) : 0;
    store.save(a);
    const answered = a.items.filter((i) => i.answer !== null).length;
    const body: AnswerResponse = { ok: true, answered, total: a.items.length, done: answered === a.items.length };
    if (a.mode === "quiz") {
      body.feedback = {
        correct: item.correct,
        correctOptionId: q.options.find((o) => o.correct)!.id,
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
    const review: ReviewItem[] = a.items.map((it, index) => {
      const q = p.byId.get(it.questionId)!;
      return {
        index, questionId: q.id, subdomain: q.subdomain, stem: q.stem,
        options: it.optionOrder.map((oid) => {
          const o = q.options.find((x) => x.id === oid)!;
          return { id: o.id, text: o.text, correct: o.correct === true };
        }),
        answer: it.answer, guess: it.guess, correct: it.correct, secondsSpent: it.secondsSpent,
        strongestDistractor: q.strongestDistractor ?? null, rationale: q.rationale, sources: q.sources,
      };
    });
    const idx = a.timerExpiredAtIndex;
    const inTime = idx === null ? null : { answered: idx, score: idx ? summarize(p, a.items.slice(0, idx)).overall.score : 0 };
    const body: ResultsResponse = { attempt: progress(a), summary: a.summary ?? summarize(p, a.items), inTime, review };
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
    if (bad && bad < 500) return res.status(bad).json({ error: "bad request" });
    console.error(err);
    res.status(500).json({ error: "internal error" });
  });
  return app;
}
