import { useEffect, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import Markdown from "../Markdown";
import { NotesError, NotesFor, useNotes } from "../Notes";
import { EmptyState, Loading, ResourcesLink, subdomainTitle, usePageTitle } from "../util";

const WIDE = "(min-width: 800px)";
const wide = () => window.matchMedia(WIDE).matches;

export default function Guide() {
  const { packId = "", kind, id } = useParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const p = pack.data;
  const notes = useNotes(packId);
  const first = p?.guide.overview[0] ? { kind: "overview", id: p.guide.overview[0].slug } : p?.guide.domains[0] ? { kind: "domain", id: p.guide.domains[0] } : null;
  const cur = kind && id ? { kind, id } : first;
  const page = useLoad(() => api.guide(packId, cur!.kind, cur!.id), p && cur ? `${packId}/${cur.kind}/${cur.id}` : null);
  // The contents sit above the article on narrow screens, so they close once a page is chosen;
  // usePageTitle then moves focus (and the view) to the new page's heading.
  const [open, setOpen] = useState(wide);
  useEffect(() => {
    if (!wide()) setOpen(false);
  }, [kind, id]);
  // Guide pages may start at any heading level, so focus goes to the article's first heading.
  usePageTitle(p ? (cur && page.data ? `${page.data.title}: ${p.title} guide` : !cur ? `${p.title} guide` : null) : null, {
    target: ".guide article :is(h1, h2, h3)",
  });

  if (!p) return <Loading error={pack.error} />;
  const base = `/p/${packId}/guide`;
  const hasDomain = new Set(p.guide.domains);
  const hasSub = new Set(p.guide.subdomains);
  return (
    <div className="guide">
      <details className="guide-nav" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Guide contents</summary>
        <nav aria-label="Guide">
          {p.guide.overview.length > 0 && (
            <>
              <h2>Overview</h2>
              <ul className="plain">
                {p.guide.overview.map((o) => <li key={o.slug}><NavLink to={`${base}/overview/${o.slug}`}>{o.title}</NavLink></li>)}
              </ul>
            </>
          )}
          <h2>Domains</h2>
          {p.domains.map((d) => (
            <div key={d.id}>
              <h3>{hasDomain.has(d.id) ? <NavLink to={`${base}/domain/${d.id}`}>{d.id}. {d.title}</NavLink> : <>{d.id}. {d.title}</>}</h3>
              <ul className="plain">
                {d.subdomains.filter((s) => hasSub.has(s.id)).map((s) => (
                  <li key={s.id}><NavLink to={`${base}/subdomain/${s.id}`}>{s.id} {s.title}</NavLink></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </details>
      <article>
        {!cur ? <EmptyState title="This pack has no guide pages" /> : !page.data ? <Loading error={page.error} back={{ to: base, label: "Back to the guide" }} /> : (
          <>
            <Markdown>{page.data.markdown}</Markdown>
            {cur.kind === "subdomain" && (
              <p className="actions">
                <Link className="btn primary" to={`/p/${packId}/quiz?sub=${cur.id}`}>Practice this subdomain</Link>
                <ResourcesLink pack={p} subdomainId={cur.id} />
              </p>
            )}
            {cur.kind === "subdomain" && (
              <section className="guide-notes" aria-labelledby="my-notes">
                <h2 id="my-notes">My notes</h2>
                <NotesError store={notes} />
                <NotesFor store={notes} target={{ kind: "subdomain", id: cur.id }} label={subdomainTitle(p, cur.id)} />
              </section>
            )}
          </>
        )}
      </article>
    </div>
  );
}
