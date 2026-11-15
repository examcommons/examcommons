import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, useLoad } from "../api";
import { Loading, usePageTitle } from "../util";

export default function QuizSetup() {
  const { packId = "" } = useParams();
  const nav = useNavigate();
  const [search] = useSearchParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(search.getAll("sub")));
  const [count, setCount] = useState(10);
  const [drafts, setDrafts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  usePageTitle(pack.data ? `Focus quiz: ${pack.data.title}` : null);

  const available = useMemo(() => {
    const m = new Map<string, number>();
    pack.data?.domains.forEach((d) => d.subdomains.forEach((s) => m.set(s.id, s.reviewed + (drafts ? s.draft : 0))));
    return m;
  }, [pack.data, drafts]);

  if (!pack.data) return <Loading error={pack.error} />;
  const p = pack.data;
  const toggle = (ids: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      ids.forEach((i) => (on ? next.add(i) : next.delete(i)));
      return next;
    });
  const pool = [...(picked.size ? picked : available.keys())].reduce((n, id) => n + (available.get(id) ?? 0), 0);

  async function start() {
    setError(null);
    try {
      const a = await api.start({ packId, mode: "quiz", subdomains: [...picked], count, includeDrafts: drafts });
      nav(`/attempt/${a.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <h1>Focus quiz</h1>
      <p>Choose domains or subdomains, or leave everything unchecked to draw from the whole bank. You see the answer and rationale after each question.</p>
      <form onSubmit={(e) => { e.preventDefault(); void start(); }}>
        <div className="quiz-domains">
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
        </div>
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
          <span className="muted" role="status">{pool} questions match your selection.</span>
        </div>
      </form>
    </>
  );
}
