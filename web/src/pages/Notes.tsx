import { Link, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import { NoteItem, NotesError, useNotes, type NotesStore } from "../Notes";
import type { PackMeta } from "../../../shared/types";
import type { NoteView } from "../../../shared/notes";
import { EmptyState, ExternalLink, Loading, subdomainTitle, usePageTitle } from "../util";

const KIND = { resource: "Resource", subdomain: "Subdomain", question: "Question" } as const;

/** Where a note was written, as a link back to that place. */
function Origin({ n, pack }: { n: NoteView; pack: PackMeta }) {
  const guide = n.subdomain && pack.guide.subdomains.includes(n.subdomain) ? `/p/${pack.id}/guide/subdomain/${n.subdomain}` : null;
  if (n.target.kind === "resource") {
    return <Link to={`/p/${pack.id}/resources${n.subdomain ? `?sub=${encodeURIComponent(n.subdomain)}` : ""}`}>Show in Resources<span className="sr-only">: {n.label}</span></Link>;
  }
  if (n.target.kind === "subdomain") {
    return guide ? <Link to={guide}>Open the guide page<span className="sr-only"> for {n.label}</span></Link> : null;
  }
  return (
    <>
      {guide && <><Link to={guide}>Open the guide page<span className="sr-only"> for {n.label}</span></Link>{" "}</>}
      <Link to={`/p/${pack.id}/history`}>Find it in your History<span className="sr-only">: {n.label}</span></Link>
    </>
  );
}

function NoteCard({ n, pack, store }: { n: NoteView; pack: PackMeta; store: NotesStore }) {
  const about = `${KIND[n.target.kind].toLowerCase()} ${n.label.length > 80 ? `${n.label.slice(0, 79)}…` : n.label}`;
  return (
    <li className="card note-card">
      <p className="note-target">
        <strong>{KIND[n.target.kind]}:</strong>{" "}
        {n.target.kind === "resource" && !n.orphan ? <ExternalLink href={n.target.url}>{n.label}</ExternalLink> : n.label}
      </p>
      {!n.orphan && <p className="note-origin"><small><Origin n={n} pack={pack} /></small></p>}
      <NoteItem note={n} store={store} about={about} />
    </li>
  );
}

export default function Notes() {
  const { packId = "" } = useParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const store = useNotes(packId);
  usePageTitle(pack.data ? `My notes: ${pack.data.title}` : null);
  if (!pack.data || (!store.notes && !store.error)) return <Loading error={pack.error} back={{ to: `/p/${packId}`, label: "Back to Home" }} />;
  const p = pack.data;
  const notes = store.notes ?? [];
  const live = notes.filter((n) => !n.orphan);
  const groups = p.domains.map((d) => ({
    d,
    subs: d.subdomains.map((s) => ({ s, items: live.filter((n) => n.subdomain === s.id) })).filter((g) => g.items.length > 0),
  })).filter((g) => g.subs.length > 0);
  const loose = live.filter((n) => n.subdomain === null);
  const gone = notes.filter((n) => n.orphan);

  return (
    <>
      <h1>My notes</h1>
      <p className="muted">
        Notes you wrote while studying {p.examName ?? p.title}. They stay on this computer, in your data folder, and are grouped by
        the part of the exam they belong to. Add notes from the Resources and Guide pages, and on a question once you have seen its answer.
      </p>
      <NotesError store={store} />
      {notes.length === 0 && !store.error ? (
        <EmptyState
          title="No notes yet"
          action={<><Link className="btn primary" to={`/p/${p.id}/guide`}>Open the study guide</Link><Link className="btn" to={`/p/${p.id}/resources`}>Study resources</Link></>}
        >
          Write a note on a resource, on a guide page or on a question you have just reviewed, and it will appear here.
        </EmptyState>
      ) : (
        <>
          <p className="actions">
            <a className="btn primary" href={api.notesExportUrl(p.id)} download>Download as Markdown</a>
            <span className="muted" role="status">{notes.length} {notes.length === 1 ? "note" : "notes"}</span>
          </p>
          {/* One flow of columns for the whole list, so a subdomain with one note does not hold a row alone. */}
          <div className="notes-flow">
            {groups.map(({ d, subs }) => (
              <section key={d.id} aria-labelledby={`nd-${d.id}`}>
                <h2 id={`nd-${d.id}`}>{d.id}. {d.title}</h2>
                {subs.map(({ s, items }) => (
                  <div key={s.id} className="note-group">
                    <h3>{subdomainTitle(p, s.id)}</h3>
                    <ul className="plain note-list">{items.map((n) => <NoteCard key={n.id} n={n} pack={p} store={store} />)}</ul>
                  </div>
                ))}
              </section>
            ))}
            {loose.length > 0 && (
              <section aria-labelledby="nd-loose">
                <h2 id="nd-loose">Not tied to a subdomain</h2>
                <ul className="plain note-list">{loose.map((n) => <NoteCard key={n.id} n={n} pack={p} store={store} />)}</ul>
              </section>
            )}
            {gone.length > 0 && (
              <section aria-labelledby="nd-gone">
                <h2 id="nd-gone">No longer in this pack</h2>
                <p className="muted">The pack no longer lists what these notes were written on. You can still read, edit and delete them.</p>
                <ul className="plain note-list">{gone.map((n) => <NoteCard key={n.id} n={n} pack={p} store={store} />)}</ul>
              </section>
            )}
          </div>
        </>
      )}
    </>
  );
}
