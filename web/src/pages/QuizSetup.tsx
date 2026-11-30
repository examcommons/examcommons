import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { QuizSource } from "../../../shared/types";
import { Loading, usePageTitle } from "../util";

const SOURCES = [
  {
    id: "topics" as const, name: "Choose topics",
    blurb: "Pick domains or subdomains, or draw from the whole bank.",
  },
  {
    id: "missed" as const, name: "Review my misses",
    blurb: "Questions you got wrong or marked as a guess in finished exams and quizzes. Answer one correctly without guessing and it leaves the list.",
    none: "Nothing to review yet. Questions you miss or guess on in a finished exam or quiz appear here.",
  },
  {
    id: "flagged" as const, name: "Flagged questions",
    blurb: "Questions you flagged for later. They stay flagged until you unflag them.",
    none: "No flagged questions yet. Use Flag for later on a question.",
  },
];

// A quiz shows each answer, so questions still unanswered in an open exam wait for that exam to end.
const HELD_SOME = "Questions you have not yet answered in an unfinished exam are left out until you answer them there or the exam ends.";
const HELD_ALL = "These are all questions you have not yet answered in an unfinished exam. Answer them there, or finish or end that exam, to practice them here.";

export default function QuizSetup() {
  const { packId = "" } = useParams();
  const nav = useNavigate();
  const [search] = useSearchParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(search.getAll("sub")));
  const [count, setCount] = useState(10);
  const [drafts, setDrafts] = useState(false);
  const sets = useLoad(() => api.studySets(packId), packId);
  const asked = search.get("source");
  const [chosen, setChosen] = useState<QuizSource>(asked === "missed" || asked === "flagged" ? asked : "topics");
  const [error, setError] = useState<string | null>(null);
  usePageTitle(pack.data ? `Focus quiz: ${pack.data.title}` : null);

  const available = useMemo(() => {
    const m = new Map<string, number>();
    pack.data?.domains.forEach((d) => d.subdomains.forEach((s) => m.set(s.id, s.reviewed + (drafts ? s.draft : 0))));
    return m;
  }, [pack.data, drafts]);

  if (!pack.data || (!sets.data && !sets.error)) return <Loading error={pack.error ?? sets.error} />;
  const p = pack.data;
  const setSize = (id: QuizSource) => (id === "topics" || !sets.data ? 0 : sets.data[id][drafts ? "withDrafts" : "reviewed"]);
  const heldOf = (id: QuizSource) => (id === "topics" || !sets.data ? 0 : sets.data[id][drafts ? "heldWithDrafts" : "held"]);
  // A set that has run dry (for example after hiding drafts) falls back to topics rather than leaving a disabled choice selected.
  const source: QuizSource = chosen !== "topics" && setSize(chosen) === 0 ? "topics" : chosen;
  const toggle = (ids: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      ids.forEach((i) => (on ? next.add(i) : next.delete(i)));
      return next;
    });
  const pool = source === "topics"
    ? [...(picked.size ? picked : available.keys())].reduce((n, id) => n + (available.get(id) ?? 0), 0)
    : setSize(source);

  async function start() {
    setError(null);
    try {
      const a = await api.start({ packId, mode: "quiz", source, subdomains: source === "topics" ? [...picked] : [], count, includeDrafts: drafts });
      nav(`/attempt/${a.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <h1>Focus quiz</h1>
      <p>You see the answer and rationale after each question.</p>
      <form onSubmit={(e) => { e.preventDefault(); void start(); }}>
        {sets.data && (
          <fieldset className="source-choices">
            <legend>What to practice</legend>
            <div className="source-grid">
              {SOURCES.map((o) => {
                const n = setSize(o.id);
                const off = o.id !== "topics" && n === 0;
                const held = heldOf(o.id) > 0;
                const text = off ? (held ? HELD_ALL : o.none) : held ? `${o.blurb} ${HELD_SOME}` : o.blurb;
                return (
                  <label key={o.id} className={`source-choice${off ? " off" : ""}`}>
                    <input
                      type="radio" name="source" value={o.id} checked={source === o.id} disabled={off}
                      aria-describedby={`source-${o.id}`} onChange={() => setChosen(o.id)}
                    />
                    <span>
                      <strong>{o.name}{o.id !== "topics" && ` (${n})`}</strong>
                      <small id={`source-${o.id}`} className="muted">{text}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        {source === "topics" && <p>Choose domains or subdomains, or leave everything unchecked to draw from the whole bank.</p>}
        {source === "topics" && <div className="quiz-domains">
          {p.domains.map((d) => {
            const ids = d.subdomains.map((s) => s.id);
            const all = ids.every((i) => picked.has(i));
            return (
              <fieldset key={d.id} className="card">
                <legend>
                  <label className="check">
                    <input type="checkbox" checked={all} onChange={(e) => toggle(ids, e.target.checked)} />
                    <span><strong>{d.id}. {d.title}</strong> <span className="muted nowrap">({d.weight}%)</span></span>
                  </label>
                </legend>
                {d.subdomains.map((s) => (
                  <label key={s.id} className="check indent">
                    <input type="checkbox" checked={picked.has(s.id)} onChange={(e) => toggle([s.id], e.target.checked)} />
                    <span>{s.id} {s.title} <span className="muted nowrap">({available.get(s.id)} {available.get(s.id) === 1 ? "question" : "questions"})</span></span>
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>}
        <p>
          <label>
            Number of questions{" "}
            <input type="number" min={1} max={200} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </label>
        </p>
        {p.domains.some((d) => d.subdomains.some((s) => s.draft > 0)) && (
          <label className="check">
            <input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} /> Include draft questions
          </label>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        <div className="actions">
          <button className="btn primary" type="submit" disabled={pool === 0}>Start quiz</button>
          <span className="muted" role="status">{pool} {pool === 1 ? "question matches" : "questions match"} your selection.</span>
        </div>
      </form>
    </>
  );
}
