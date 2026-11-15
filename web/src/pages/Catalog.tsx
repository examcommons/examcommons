import { Link } from "react-router-dom";
import { api, useLoad } from "../api";
import type { PackSummary } from "../../../shared/types";
import { Welcome } from "../Participation";
import { LEVEL_LABEL, money } from "../ProfileSection";
import { EmptyState, ExternalLink, Loading, usePageTitle } from "../util";

const OTHER = "other";
const SHOWN_ERRORS = 3;

/** Groups by provider name, alphabetically, with packs that name no provider last under "Other". */
function groupByProvider(packs: PackSummary[]) {
  const groups = new Map<string, { name: string; url?: string; packs: PackSummary[] }>();
  for (const p of packs) {
    const key = p.provider?.id ?? OTHER;
    const g = groups.get(key) ?? { name: p.provider?.name ?? "Other", url: p.provider?.url, packs: [] };
    g.packs.push(p);
    groups.set(key, g);
  }
  return [...groups.entries()]
    .sort(([a, x], [b, y]) => (a === OTHER ? 1 : b === OTHER ? -1 : x.name.localeCompare(y.name)))
    .map(([key, g]) => ({ key, ...g }));
}

export default function Catalog() {
  const { data, error } = useLoad(api.packs, "packs");
  usePageTitle(data ? "Catalog" : null);
  if (!data) return <Loading error={error} />;
  const groups = groupByProvider(data.packs);
  return (
    <>
      <header className="page-head">
        <h1>Choose a pack</h1>
        <p className="muted">Each pack prepares you for one exam. Your attempts stay separate for each pack.</p>
      </header>
      <Welcome />
      {data.packs.length === 0 && (
        <EmptyState title="No packs were loaded">
          Add a content pack folder to a directory listed in <code>EXAMCOMMONS_PACKS_DIR</code>, then reload this page.
        </EmptyState>
      )}
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`prov-${g.key}`}>
          <h2 id={`prov-${g.key}`}>
            {g.name}
            {g.url && <small className="provider-site"> <ExternalLink href={g.url}>Provider site</ExternalLink></small>}
          </h2>
          <ul className="catalog packs">
            {g.packs.map((p) => (
              <li key={p.id} className="card link-card">
                <h3><Link to={`/p/${p.id}`}>{p.title}</Link></h3>
                {/* Every card keeps the same five parts, empty or not, so each part lines up across a row. */}
                <p className="exam-id">
                  {p.examCode && <strong>{p.examCode}</strong>}{p.examCode && p.examName ? ": " : ""}{p.examName}
                </p>
                <p className="muted summary">{p.description}</p>
                <p className="chips">
                  <span className="badge meta">{p.questionCount} questions</span>
                  {p.card?.level && <span className="badge meta">Level: {LEVEL_LABEL[p.card.level]}</span>}
                </p>
                <dl className="card-facts">
                  {p.card?.format && <><dt>Format</dt><dd>{p.card.format}</dd></>}
                  {p.card?.fee && <><dt>Fee</dt><dd>{money(p.card.fee)}</dd></>}
                </dl>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {data.invalid.length > 0 && (
        <section aria-labelledby="invalid">
          <h2 id="invalid">Packs that could not be loaded</h2>
          <p className="muted">These folders hold a <code>pack.json</code> that did not pass validation. Fix them, then reload this page.</p>
          <ul className="catalog">
            {data.invalid.map((i) => (
              <li key={i.dir} className="card invalid">
                <h3>{i.dir}</h3>
                <p className="error">
                  {i.errors.length} {i.errors.length === 1 ? "problem" : "problems"} found
                </p>
                <ul>
                  {i.errors.slice(0, SHOWN_ERRORS).map((e) => <li key={e}>{e}</li>)}
                </ul>
                {i.errors.length > SHOWN_ERRORS && (
                  <p className="muted"><small>and {i.errors.length - SHOWN_ERRORS} more. Run <code>npm run validate-pack</code> on the folder to see all of them.</small></p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
