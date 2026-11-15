import type { ReactNode } from "react";
import { improvePackUrl, newExamUrl, questionIssueUrl } from "../../shared/project";
import { ExternalLink } from "./util";

/** "Report a problem with this question": only ever rendered for a question that has been reviewed. */
export function ReportQuestion({ packId, questionId, context }: { packId: string; questionId: string; context?: string }) {
  return (
    <p className="report-question">
      <ExternalLink href={questionIssueUrl(packId, questionId)}>
        Report a problem with this question{context && <span className="sr-only">, {context}</span>}
      </ExternalLink>
    </p>
  );
}

const Reach = ({ packId }: { packId?: string }) => (
  <ul className="participate-links">
    <li><ExternalLink href={questionIssueUrl(packId)}>Report a question that looks wrong</ExternalLink></li>
    <li><ExternalLink href={improvePackUrl}>{packId ? "Add questions or improve this pack" : "Improve a pack"}</ExternalLink></li>
    <li><ExternalLink href={newExamUrl()}>{packId ? "Request or start a pack for another exam" : "Request or start a pack for a new exam"}</ExternalLink></li>
  </ul>
);

const Public = () => (
  <small className="muted">
    These open a form or guide on GitHub, where reports are public and need a free GitHub account. Share only public sources, never anything from a real exam.
  </small>
);

/** The welcome above the catalog: what the project is for, and three ways in. */
export function Welcome() {
  return (
    <section className="card participate" aria-labelledby="welcome">
      <h2 id="welcome">Welcome</h2>
      <p>
        Exam Commons is free, independent study for certification exams, built from public sources and made better by the people who use it.
        If a question looks wrong, a pack could be stronger, or your exam is missing, you are welcome to help.
      </p>
      <Reach />
      <p><Public /></p>
    </section>
  );
}

/** A short invitation with the same three links. On a pack's Home it prefills that pack. */
export function GetInvolved({ heading, packId, children }: { heading: string; packId?: string; children: ReactNode }) {
  const id = packId ? "help-pack" : "get-involved";
  return (
    <section className="participate" aria-labelledby={id}>
      <h2 id={id}>{heading}</h2>
      <p>{children}</p>
      <Reach packId={packId} />
      <p><Public /></p>
    </section>
  );
}
