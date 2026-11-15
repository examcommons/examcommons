// Where the project lives. The repository URL is stated once, here, and every link the app offers
// (report a question, improve a pack, start a pack) is built from it. Issue links name a template
// file and the form field ids in `.github/ISSUE_TEMPLATE/`; `tests/project.test.ts` checks both.
export const REPO_URL = "https://github.com/examcommons/examcommons";

/** Contributor guide on the default branch. `improvePackUrl` points at its section on adding questions. */
export const CONTRIBUTING_URL = `${REPO_URL}/blob/HEAD/CONTRIBUTING.md`;
export const improvePackUrl = `${CONTRIBUTING_URL}#add-questions-to-an-existing-exam`;

const issueForm = (template: string, fields: Record<string, string> = {}): string =>
  `${REPO_URL}/issues/new?${new URLSearchParams({ template, ...fields })}`;

/** The question-error form, with the pack and question prefilled when they are known. */
export const questionIssueUrl = (packId?: string, questionId?: string): string =>
  issueForm("question_error.yml", packId && questionId ? { pack: packId, "question-id": questionId } : packId ? { pack: packId } : {});

/** The form that asks for a pack for an exam that has none. */
export const newExamUrl = (): string => issueForm("new_exam_request.yml");
