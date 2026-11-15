import { Router } from "express";
import type { AttemptStore } from "./attempts";
import type { FlagStore } from "./flags";
import type { Pack } from "./packs";
import { studySets } from "./review-sets";
import type { FlagList, FlagResponse, StudySets } from "../shared/types";

export interface StudyDeps {
  packOf: (id: string) => Pack;
  attempts: AttemptStore;
  flags: FlagStore;
  now: () => Date;
  /** Builds the error the app's handler turns into a JSON response with this status. */
  fail: (status: number, message: string) => Error;
}

/**
 * Flags and the counts behind "Review my misses" and "Flagged questions". Setting or clearing a
 * flag reveals nothing about a question, so these routes are safe to call during an open exam.
 */
export function studyRoutes({ packOf, attempts, flags, now, fail }: StudyDeps): Router {
  const r = Router();

  /** A flag may only name a question the pack has; anything else is a 404 before any file is touched. */
  const questionOf = (pack: Pack, id: string): string => {
    if (!/^[A-Za-z0-9._-]+$/.test(id)) throw fail(400, "bad question id");
    if (!pack.byId.has(id)) throw fail(404, `unknown question "${id}"`);
    return id;
  };

  r.get("/packs/:packId/flags", (req, res) => {
    const pack = packOf(req.params.packId);
    const body: FlagList = { flags: flags.list(pack.def.id).filter((f) => pack.byId.has(f.questionId)) };
    res.json(body);
  });

  r.put("/packs/:packId/flags/:questionId", (req, res) => {
    const pack = packOf(req.params.packId);
    const qid = questionOf(pack, req.params.questionId);
    const body: FlagResponse = { flag: flags.add(pack.def.id, qid, now().toISOString()) };
    res.json(body);
  });

  r.delete("/packs/:packId/flags/:questionId", (req, res) => {
    const pack = packOf(req.params.packId);
    flags.remove(pack.def.id, questionOf(pack, req.params.questionId));
    res.status(204).end();
  });

  r.get("/packs/:packId/study-sets", (req, res) => {
    const pack = packOf(req.params.packId);
    const body: StudySets = studySets(pack, attempts.list(), flags.ids(pack.def.id));
    res.json(body);
  });

  return r;
}
