import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import Markdown from "../Markdown";
import { quizFor } from "../guideLinks";
import { NotesError, NotesFor, useNotes } from "../Notes";
import { EmptyState, Loading, ResourcesLink, subdomainTitle, usePageTitle } from "../util";

const WIDE = "(min-width: 800px)";
const wide = () => window.matchMedia(WIDE).matches;

/** A contents entry: the number hangs in its own column so a wrapped title lines up under the title, not the number. */
const Entry = ({ num, title }: { num: string; title: string }) => (
  <><span className="toc-num">{num}</span> <span>{title}</span></>
);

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
  // "On this page" lists the anchors the rendered article actually has, so it cannot drift from them.
  const article = useRef<HTMLElement>(null);
  const [outline, setOutline] = useState<{ id: string; text: string }[]>([]);
  useEffect(() => {
    const found = article.current?.querySelectorAll<HTMLElement>(".prose h2[id]") ?? [];
    setOutline([...found].map((h) => ({ id: h.id, text: h.textContent ?? "" })));
  }, [page.data]);
  // Guide pages may start at any heading level, so focus goes to the article's first heading.
  usePageTitle(p ? (cur && page.data ? `${page.data.title}: ${p.title} guide` : !cur ? `${p.title} guide` : null) : null, {
    target: ".guide article :is(h1, h2, h3)",
  });

  if (!p) return <Loading error={pack.error} />;
  const base = `/p/${packId}/guide`;
  const hasDomain = new Set(p.guide.domains);
  const hasSub = new Set(p.guide.subdomains);
  const sub = page.data && cur?.kind === "subdomain" ? cur.id : null;
  const domain = page.data && cur?.kind === "domain" ? p.domains.find((d) => d.id === cur.id) : undefined;
  const domainSubs = domain?.subdomains.filter((s) => s.reviewed > 0).map((s) => s.id) ?? [];
  const showOutline = outline.length > 1;
  const rail = Boolean(sub || domainSubs.length || showOutline);
  return (
    <div className={rail ? "guide has-rail" : "guide"}>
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
            <div key={d.id} className="toc-domain">
              <h3>
                {hasDomain.has(d.id)
                  ? <NavLink className="toc-entry" to={`${base}/domain/${d.id}`}><Entry num={`${d.id}.`} title={d.title} /></NavLink>
                  : <span className="toc-entry"><Entry num={`${d.id}.`} title={d.title} /></span>}
              </h3>
              <ul className="plain">
                {d.subdomains.filter((s) => hasSub.has(s.id)).map((s) => (
                  <li key={s.id}><NavLink className="toc-entry" to={`${base}/subdomain/${s.id}`}><Entry num={s.id} title={s.title} /></NavLink></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </details>
      <article ref={article}>
        {!cur ? <EmptyState title="This pack has no guide pages" /> : !page.data ? <Loading error={page.error} back={{ to: base, label: "Back to the guide" }} /> : (
          <Markdown anchors>{page.data.markdown}</Markdown>
        )}
      </article>
      {rail && (
        <div className="guide-aside">
          {sub && (
            <p className="actions">
              <Link className="btn primary" to={quizFor(packId, [sub])}>Practice this subdomain</Link>
              <ResourcesLink pack={p} subdomainId={sub} />
            </p>
          )}
          {domain && domainSubs.length > 0 && (
            <p className="actions">
              <Link className="btn primary" to={quizFor(packId, domainSubs)}>Practice this domain</Link>
            </p>
          )}
          {showOutline && (
            <nav className="on-this-page" aria-labelledby="on-this-page">
              <h2 id="on-this-page">On this page</h2>
              <ul className="plain">
                {outline.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>)}
              </ul>
            </nav>
          )}
          {sub && (
            <section className="guide-notes" aria-labelledby="my-notes">
              <h2 id="my-notes">My notes</h2>
              <NotesError store={notes} />
              <NotesFor store={notes} target={{ kind: "subdomain", id: sub }} label={subdomainTitle(p, sub)} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
