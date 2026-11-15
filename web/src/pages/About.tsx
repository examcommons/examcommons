import { APP_NOTICE } from "../../../shared/notice";
import { GetInvolved } from "../Participation";
import YourData from "../YourData";
import { BrandMark, usePageTitle } from "../util";

export default function About() {
  usePageTitle("About");
  return (
    <div className="prose">
      <div className="about-head">
        <BrandMark size={72} />
        <h1>About Exam Commons</h1>
      </div>
      <p>
        Exam Commons is a local app for preparing for a certification exam. It runs timed practice exams, focus quizzes and a study guide,
        shows your results by domain and subdomain, and keeps every attempt on your own machine.
      </p>
      <p>
        The app knows nothing about any one exam. Each exam comes from a <strong>content pack</strong>: a folder of questions, study pages
        and a curated list of public study resources. Packs are folders of JSON and Markdown in the repository's packs directory, grouped by provider, and are checked against a schema when the app starts.
      </p>
      <h2>Notice</h2>
      <p className="notice">{APP_NOTICE}</p>
      <p className="muted">A pack may add its own disclaimer, which appears beside this notice on that pack's pages. It cannot replace or hide this one.</p>
      <h2>How packs are built</h2>
      <ul>
        <li>Questions are original, with one defensible best answer, a rationale and sources.</li>
        <li>Every source and every study resource is publicly available. Resource links carry the date someone last checked them.</li>
        <li>Option ids and answers stay on the server until you answer, so a practice exam stays honest.</li>
      </ul>
      <GetInvolved heading="Get involved">
        Exam Commons exists so that anyone can study for an exam on their own, from public sources, and so that the questions get better
        the more people use them. You can help in three ways.
      </GetInvolved>
      <YourData />
    </div>
  );
}
