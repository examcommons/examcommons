import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTRIBUTING_URL, REPO_URL, improvePackUrl, newExamUrl, questionIssueUrl } from "../shared/project";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) walk(rel, out);
    else if (/\.(tsx?|css|html)$/.test(e.name)) out.push(rel);
  }
  return out;
}

describe("the project links", () => {
  it("builds the question issue link from the one repository URL, with both ids prefilled", () => {
    const u = new URL(questionIssueUrl("pack-1", "q-0001"));
    expect(u.origin + u.pathname).toBe(`${REPO_URL}/issues/new`);
    expect(Object.fromEntries(u.searchParams)).toEqual({ template: "question_error.yml", pack: "pack-1", "question-id": "q-0001" });
  });

  it("encodes ids so they cannot add or change a query parameter", () => {
    const evil = "a&template=bug_report.yml#x y=1";
    const u = new URL(questionIssueUrl(evil, "q?1&pack=z"));
    expect(u.searchParams.getAll("template")).toEqual(["question_error.yml"]);
    expect(u.searchParams.get("pack")).toBe(evil);
    expect(u.searchParams.get("question-id")).toBe("q?1&pack=z");
    expect(u.hash).toBe("");
  });

  it("prefills only what it knows", () => {
    expect(Object.fromEntries(new URL(questionIssueUrl()).searchParams)).toEqual({ template: "question_error.yml" });
    expect(Object.fromEntries(new URL(questionIssueUrl("p")).searchParams)).toEqual({ template: "question_error.yml", pack: "p" });
  });

  it("names templates and field ids that exist in the issue forms", () => {
    const form = read(".github/ISSUE_TEMPLATE/question_error.yml");
    for (const id of ["pack", "question-id"]) expect(form).toMatch(new RegExp(`^\\s+id: ${id}$`, "m"));
    for (const url of [questionIssueUrl("p", "q"), newExamUrl()]) {
      const template = new URL(url).searchParams.get("template")!;
      expect(fs.existsSync(path.join(root, ".github/ISSUE_TEMPLATE", template))).toBe(true);
    }
  });

  it("points at a contributing section that exists, in the repository the issue forms name", () => {
    expect(improvePackUrl).toBe(`${CONTRIBUTING_URL}#add-questions-to-an-existing-exam`);
    expect(read("CONTRIBUTING.md")).toMatch(/^## Add questions to an existing exam$/m);
    expect(read(".github/ISSUE_TEMPLATE/config.yml")).toContain(`${REPO_URL}/security/advisories/new`);
  });

  it("states the repository URL in one place in the app", () => {
    const hits = [...walk("web/src"), ...walk("shared"), ...walk("server")].filter((f) => read(f).includes("github.com/examcommons"));
    expect(hits).toEqual([path.join("shared", "project.ts")]);
  });
});

describe("the question screen", () => {
  it("renders the report link only inside the quiz feedback, never beside an open question", () => {
    const run = read("web/src/pages/Run.tsx");
    expect(run.match(/<ReportQuestion/g)).toHaveLength(1);
    const between = run.slice(run.indexOf("{feedback && ("), run.indexOf("<ReportQuestion"));
    expect(between.length).toBeGreaterThan(0);
    expect(between).not.toContain("</section>");
    // The feedback state is set only for a quiz answer, which is checked before the learner moves on.
    expect(run).toMatch(/if \(quiz && r\.feedback\) setFeedback\(r\.feedback\)/);
  });
});

describe("the web client's server calls", () => {
  it("names a server path only in web/src/api.ts", () => {
    const offenders = walk("web/src")
      .filter((f) => f !== path.join("web", "src", "api.ts") && /\.tsx?$/.test(f))
      .filter((f) => /["'`]\/api[/"'`]/.test(read(f)));
    expect(offenders).toEqual([]);
  });
});

describe("the citation file", () => {
  // GitHub's "Cite this repository" and Zenodo's archive of each release read CITATION.cff, so it
  // must be well formed and name the same version, license and repository as the project. There is
  // no YAML parser among the dependencies; these checks read top-level `key: value` lines, which is
  // the only shape the file uses, and fail on a duplicated key or an unbalanced quote.
  const lines = read("CITATION.cff").replace(/\r/g, "").split("\n");
  const top = (k: string) =>
    lines.filter((l) => l.startsWith(`${k}:`)).map((l) => l.slice(k.length + 1).trim().replace(/^(["'])(.*)\1$/, "$2"));
  const pkg = JSON.parse(read("package.json"));

  it("has each required CFF 1.2.0 key once, and every author has a name", () => {
    expect(top("cff-version")).toEqual(["1.2.0"]);
    for (const k of ["message", "title", "authors"]) expect(top(k)).toHaveLength(1);
    const from = lines.indexOf("authors:") + 1;
    const end = lines.findIndex((l, i) => i >= from && /^\S/.test(l));
    const entries = lines.slice(from, end).join("\n").split(/^ {2}- /m).slice(1);
    expect(entries.length).toBeGreaterThan(0);
    for (const e of entries) expect(e).toMatch(/^(family-names|name): \S/m);
  });

  it("carries the package version", () => {
    expect(top("version")).toEqual([pkg.version]);
  });

  it("points at the one repository URL, and names the license in package.json and LICENSE", () => {
    expect(top("repository-code")).toEqual([REPO_URL]);
    expect(top("license")).toEqual([pkg.license]);
    expect(read("LICENSE").split("\n")[0]).toBe(`${pkg.license} License`);
  });
});
