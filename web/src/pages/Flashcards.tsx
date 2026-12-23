import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { CardsResponse, CardView } from "../../../shared/cards";
import type { PackMeta } from "../../../shared/types";
import { EmptyState, Loading, fmtDate, subdomainTitle, usePageTitle } from "../util";

const cardsOf = (n: number) => `${n} ${n === 1 ? "card" : "cards"}`;

/** One sitting: a missed card goes to the back of the line and returns until it is known. */
function Sitting({ pack, first, onDone }: { pack: PackMeta; first: CardView[]; onDone: () => void }) {
  const [line, setLine] = useState(first);
  const [shown, setShown] = useState(false);
  const [missed, setMissed] = useState(0);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const front = useRef<HTMLHeadingElement>(null);
  const back = useRef<HTMLDivElement>(null);
  // The button just pressed goes away, so focus follows the content: the answer, then the next card.
  useEffect(() => {
    if (shown) back.current?.focus();
    else if (turn > 0) front.current?.focus();
  }, [shown, turn]);
  const card = line[0];

  async function rate(knew: boolean) {
    if (!card || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.reviewCard(pack.id, card.id, knew);
      setLine(knew ? line.slice(1) : [...line.slice(1), card]);
      if (!knew) setMissed((n) => n + 1);
      setShown(false);
      setTurn((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!card) {
    return (
      <div className="card">
        <h2 ref={front} tabIndex={-1}>Sitting finished</h2>
        <p>
          You went through {cardsOf(first.length)}{missed > 0 ? ` and missed ${missed === 1 ? "once" : `${missed} times`} along the way` : " without a miss"}.
          Each card comes back later, after a longer gap every time you know it.
        </p>
        <p className="actions">
          <button className="btn primary" onClick={onDone}>Check for more cards</button>
          <Link className="btn" to={`/p/${pack.id}`}>Back to Home</Link>
        </p>
      </div>
    );
  }
  return (
    <section className="card flashcard" aria-labelledby="front">
      <p className="muted">{cardsOf(line.length)} left in this sitting. {subdomainTitle(pack, card.subdomain)}{card.isNew && turn < first.length ? " (new)" : ""}</p>
      <h2 id="front" ref={front} tabIndex={-1}>{card.front}</h2>
      {shown ? (
        <>
          <div ref={back} tabIndex={-1} className="card-back" role="group" aria-label="Answer">
            <p>{card.back}</p>
            <p className="muted"><small>{card.sources.length === 1 ? "Source" : "Sources"}: {card.sources.join("; ")}</small></p>
          </div>
          <p className="actions">
            <button className="btn" disabled={busy} onClick={() => void rate(false)}>Missed it</button>
            <button className="btn primary" disabled={busy} onClick={() => void rate(true)}>Knew it</button>
          </p>
        </>
      ) : (
        <p className="actions"><button className="btn primary" onClick={() => setShown(true)}>Show answer</button></p>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}

function Nothing({ data, packId }: { data: CardsResponse; packId: string }) {
  if (data.total === 0) {
    return (
      <EmptyState title="This pack has no flashcards yet" action={<Link className="btn primary" to={`/p/${packId}/quiz`}>Take a focus quiz</Link>}>
        Anyone can add some: see the contributing guide linked from Home.
      </EmptyState>
    );
  }
  if (data.held === data.total) {
    return (
      <EmptyState title="Flashcards are paused" action={<Link className="btn primary" to={`/p/${packId}`}>Go to Home</Link>}>
        You have an exam in progress and these cards could give its answers away. They return when you finish or end it.
      </EmptyState>
    );
  }
  return (
    <EmptyState title="No cards are due" action={<Link className="btn primary" to={`/p/${packId}`}>Back to Home</Link>}>
      {data.nextDueAt ? `The next one comes back ${fmtDate(data.nextDueAt)}.` : "Check again later."}
    </EmptyState>
  );
}

export default function Flashcards() {
  const { packId = "" } = useParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const [round, setRound] = useState(0);
  const cards = useLoad(() => api.cards(packId), `${packId}#${round}`);
  const d = cards.data;
  // "Check for more cards" goes away with its sitting, so focus moves to what replaced it.
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (round > 0 && (d || cards.error)) (area.current?.querySelector<HTMLElement>("#front") ?? area.current)?.focus();
  }, [round, d, cards.error]);
  usePageTitle(pack.data ? `Flashcards: ${pack.data.title}` : null);
  if (!pack.data) return <Loading error={pack.error} />;
  return (
    <div ref={area} tabIndex={-1}>
      <h1>Flashcards</h1>
      <p className="muted">Answer from memory, then show the card and say honestly how you did. Cards you know come back after longer and longer gaps; cards you miss come back right away.</p>
      {!d ? <Loading error={cards.error} back={{ to: `/p/${packId}`, label: "Back to Home" }} /> : (
        <>
          {d.session.length > 0 && <p>{cardsOf(d.due)} due and {d.fresh} new. This sitting has {d.session.length}.</p>}
          {d.held > 0 && d.held < d.total && (
            <p className="notice">{cardsOf(d.held)} {d.held === 1 ? "is" : "are"} paused, because an exam you have not finished still has questions on the same topics.</p>
          )}
          {d.session.length > 0
            ? <Sitting key={round} pack={pack.data} first={d.session} onDone={() => setRound((n) => n + 1)} />
            : <Nothing data={d} packId={packId} />}
        </>
      )}
    </div>
  );
}
