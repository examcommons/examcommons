import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { PackListResponse, PackMeta, PackProfile } from "../../shared/types";
import { realExamText } from "../../shared/examFacts";
import { ExternalLink } from "./util";

type Sourced = { source: string; lastChecked: string };

export const LEVEL_LABEL = { entry: "Entry", intermediate: "Intermediate", advanced: "Advanced", expert: "Expert" } as const;
const RELATION_LABEL = { prerequisite: "Before this exam", "next-step": "After this exam", sibling: "Alongside this exam" } as const;
const RELATIONS = ["prerequisite", "next-step", "sibling"] as const;

export function money(m: { amount: number; currency: string; note?: string }): string {
  let s: string;
  try {
    s = new Intl.NumberFormat(undefined, { style: "currency", currency: m.currency, maximumFractionDigits: Number.isInteger(m.amount) ? 0 : 2 }).format(m.amount);
  } catch {
    s = `${m.amount} ${m.currency}`;
  }
  // The currency code stays visible so the amount is never read as the wrong currency.
  return `${s} ${m.currency}${m.note ? ` (${m.note})` : ""}`;
}

/** Where a fact came from and when someone last confirmed it. `what` names the fact for screen readers. */
function Cite({ f, what }: { f: Sourced; what: string }) {
  return (
    <span className="fact-src">
      <ExternalLink href={f.source}>Source<span className="sr-only"> for {what}</span></ExternalLink>
      <span className="muted"> · checked <time dateTime={f.lastChecked}>{f.lastChecked}</time></span>
    </span>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fact-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Facts<T extends Sourced>({ label, items, render }: { label: string; items: T[]; render: (f: T) => ReactNode }) {
  if (!items.length) return null;
  return (
    <div className="fact-row">
      <dt>{label}</dt>
      <dd>
        <ul className="plain fact-list">
          {items.map((f, i) => (
            <li key={i}>
              <span>{render(f)}</span> <Cite f={f} what={label} />
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="profile-section" aria-labelledby={`profile-${id}`}>
      <h3 id={`profile-${id}`}>{title}</h3>
      <dl className="facts">{children}</dl>
    </section>
  );
}

/** Open on a desktop, collapsed on a phone, where the page is long enough already. */
const startOpen = () => typeof window === "undefined" || !window.matchMedia || window.matchMedia("(min-width: 600px)").matches;

export default function ProfileSection({ pack, catalog }: { pack: PackMeta; catalog: PackListResponse | null }) {
  const p: PackProfile | null = pack.profile;
  const [open, setOpen] = useState(startOpen);
  if (!p) return null;
  const loaded = new Map((catalog?.packs ?? []).map((x) => [x.id, x]));
  const e = p.eligibility;
  const s = p.stats;
  const k = p.keeping;
  const c = p.careers;
  const examPage = pack.exam.officialUrl;
  const realText = realExamText(pack.exam);

  const who = p.audience || p.level || p.validates;
  const elig = e && (e.experience || e.paths.length || e.waivers.length || e.entryRoute);
  const careers = c && (c.roles.length || c.niceRoles.length || c.dod8140.length);

  return (
    <section aria-labelledby="profile" className="profile">
      <details className="card" open={open} onToggle={(ev) => setOpen(ev.currentTarget.open)}>
        <summary>
          <h2 id="profile">Profile</h2>
          <span className="muted profile-hint"> Is this exam right for you?</span>
        </summary>
        <p className="muted"><small>Each fact links to the page it came from and shows when it was last checked. Fees, rules and dates change, so confirm them with the certifying body before you commit.</small></p>
        <div className="profile-grid">
          {who && (
            <Section id="who" title="Who it is for">
              {p.audience && <Row label="Audience">{p.audience.value} <Cite f={p.audience} what="audience" /></Row>}
              {p.level && <Row label="Level">{LEVEL_LABEL[p.level.value]} <Cite f={p.level} what="level" /></Row>}
              {p.validates && <Row label="What it validates">{p.validates.value} <Cite f={p.validates} what="what it validates" /></Row>}
            </Section>
          )}

          {elig && e && (
            <Section id="eligibility" title="Eligibility">
              {e.experience && <Row label="Experience">{e.experience.value} <Cite f={e.experience} what="experience" /></Row>}
              <Facts label="Ways to qualify" items={e.paths} render={(f) => f.value} />
              <Facts label="Waivers" items={e.waivers} render={(f) => f.value} />
              {e.entryRoute && <Row label="No experience yet">{e.entryRoute.value} <Cite f={e.entryRoute} what="the no-experience route" /></Row>}
            </Section>
          )}

          <Section id="stats" title="Vital stats">
            {realText && <Row label={pack.exam.itemCount !== undefined && pack.exam.timeLimitMinutes !== undefined ? "Items and time" : "Real exam"}>
              {realText}
              {examPage && <> <span className="fact-src"><ExternalLink href={examPage}>Exam page<span className="sr-only"> for items and time</span></ExternalLink></span></>}
            </Row>}
            {s?.format && <Row label="Format">{s.format.value} <Cite f={s.format} what="format" /></Row>}
            {s?.passingScore && <Row label="Passing score">{s.passingScore.value} <Cite f={s.passingScore} what="passing score" /></Row>}
            {s?.languages && <Row label="Languages">{s.languages.value.join(", ")} <Cite f={s.languages} what="languages" /></Row>}
            {s?.delivery && <Row label="Delivery">{s.delivery.value.join(", ")} <Cite f={s.delivery} what="delivery" /></Row>}
            {s?.fee && <Row label="Exam fee">{money(s.fee.value)} <Cite f={s.fee} what="exam fee" /></Row>}
          </Section>

          {k && (k.validity || k.continuingEducation || k.maintenanceFee) && (
            <Section id="keeping" title="Keeping it">
              {k.validity && <Row label="Valid for">{k.validity.value} <Cite f={k.validity} what="validity" /></Row>}
              {k.continuingEducation && <Row label="Continuing education">{k.continuingEducation.value} <Cite f={k.continuingEducation} what="continuing education" /></Row>}
              {k.maintenanceFee && <Row label="Maintenance fee">{money(k.maintenanceFee.value)} <Cite f={k.maintenanceFee} what="maintenance fee" /></Row>}
            </Section>
          )}

          {careers && c && (
            <Section id="careers" title="Career paths">
              <Facts label="Job roles" items={c.roles} render={(f) => f.value} />
              <Facts label="NICE Framework work roles" items={c.niceRoles} render={(f) => <><strong>{f.value.id}</strong>: {f.value.title}</>} />
              <Facts label="DoD 8140 qualification listings" items={c.dod8140} render={(f) => f.value} />
            </Section>
          )}

          {p.related.length > 0 && (
            <Section id="fits" title="Where it fits">
              {RELATIONS.map((rel) => (
                <Facts
                  key={rel}
                  label={RELATION_LABEL[rel]}
                  items={p.related.filter((r) => r.value.relation === rel)}
                  render={(f) => {
                    const { packId, name, url } = f.value;
                    const there = packId ? loaded.get(packId) : undefined;
                    if (there) return <Link to={`/p/${there.id}`}>{there.title}</Link>;
                    const label = name ?? packId ?? "";
                    return url ? <ExternalLink href={url}>{label}</ExternalLink> : <>{label} <span className="muted">(no pack installed)</span></>;
                  }}
                />
              ))}
            </Section>
          )}
        </div>
      </details>
    </section>
  );
}
