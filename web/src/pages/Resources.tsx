import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { ResourceCategory, ResourceCost, ResourceItem } from "../../../shared/types";
import { NotesError, NotesFor, useNotes, type NotesStore } from "../Notes";
import { EmptyState, ExternalLink, Loading, subdomainTitle, usePageTitle } from "../util";

/** The order categories are shown in, with the heading each one gets. */
const CATEGORIES: { id: ResourceCategory; heading: string; blurb: string }[] = [
  { id: "official", heading: "Official", blurb: "From the certifying body: the outline, the FAQ and the reference list." },
  { id: "free", heading: "Free", blurb: "Open standards, documentation and free courses." },
  { id: "book", heading: "Books", blurb: "Books with a public listing." },
  { id: "course", heading: "Courses", blurb: "Instructor-led and self-paced courses." },
  { id: "lab", heading: "Labs", blurb: "Hands-on practice environments: free ranges, paid lab platforms and build-your-own labs." },
  { id: "community", heading: "Community", blurb: "Forums, study groups and discussions." },
  { id: "tool", heading: "Tools", blurb: "Software for practice and review." },
];
const COST: Record<ResourceCost, string> = { free: "Free", paid: "Paid", mixed: "Free and paid" };

export default function Resources() {
  const { packId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const notes = useNotes(packId);
  usePageTitle(pack.data ? `${pack.data.title} resources` : null);
  if (!pack.data) return <Loading error={pack.error} />;
  const p = pack.data;

  const known = new Set(p.domains.flatMap((d) => d.subdomains.map((s) => s.id)));
  const raw = params.get("sub") ?? "";
  const sub = known.has(raw) ? raw : "";
  const shown = p.resources.filter((r) => !sub || r.subdomains.includes(sub));
  const nameOf = (id: string) => subdomainTitle(p, id);

  return (
    <>
      <h1>Study resources</h1>
      <p className="muted">
        Public sources for {p.examName ?? p.title}, chosen by the pack's author. Links open in a new tab.
        {p.exam.officialUrl && <> The certifying body's page: <ExternalLink href={p.exam.officialUrl}>exam page</ExternalLink>.</>}
      </p>
      {p.resources.length === 0 ? (
        <EmptyState title="No study resources yet" action={<Link className="btn" to={`/p/${packId}/guide`}>Open the study guide</Link>}>
          This pack's author has not listed any study resources.
        </EmptyState>
      ) : (
        <>
          <div className="card filter">
            <label>
              <span className="label-text">Show resources for</span>
              <select value={sub} onChange={(e) => setParams(e.target.value ? { sub: e.target.value } : {}, { replace: true })}>
                <option value="">All subdomains</option>
                {p.domains.map((d) => (
                  <optgroup key={d.id} label={`${d.id}. ${d.title}`}>
                    {d.subdomains.map((s) => <option key={s.id} value={s.id}>{s.id} {s.title}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <p role="status" className="muted filter-count">
              Showing {shown.length} of {p.resources.length} resources{sub && <> for {nameOf(sub)}</>}.
            </p>
          </div>
          <NotesError store={notes} />
          {shown.length === 0 && (
            <p>Nothing is tagged with that subdomain. Choose "All subdomains" to see every resource.</p>
          )}
          {CATEGORIES.map((c) => {
            const items = shown.filter((r) => r.category === c.id);
            if (!items.length) return null;
            return (
              <section key={c.id} aria-labelledby={`cat-${c.id}`}>
                <h2 id={`cat-${c.id}`}>{c.heading}</h2>
                <p className="muted"><small>{c.blurb}</small></p>
                <ul className="catalog resource-list">
                  {items.map((r) => <ResourceCard key={r.url} r={r} nameOf={nameOf} notes={notes} />)}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </>
  );
}

function ResourceCard({ r, nameOf, notes }: { r: ResourceItem; nameOf: (id: string) => string; notes: NotesStore }) {
  return (
    <li className="card resource link-card">
      <h3><ExternalLink href={r.url}>{r.title}</ExternalLink></h3>
      {/* Always three parts, so the cost line lines up across a row even when a note is missing. */}
      <p>{r.note}</p>
      <p className="muted res-meta">
        <small>
          <span className="badge cost">Cost: {COST[r.cost]}</span>{" "}
          {r.lastChecked ? <>Last checked <time dateTime={r.lastChecked}>{r.lastChecked}</time></> : "Not checked yet"}
          {r.subdomains.length > 0 && <>. Covers {r.subdomains.map(nameOf).join("; ")}</>}
        </small>
      </p>
      <div className="card-notes"><NotesFor store={notes} target={{ kind: "resource", url: r.url }} label={r.title} /></div>
    </li>
  );
}
