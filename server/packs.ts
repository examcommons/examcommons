import fs from "node:fs";
import path from "node:path";
import { cardSchema, packSchema, questionSchema, type Card, type PackDef, type Question } from "./schema";

export interface GuideOverview { slug: string; title: string; markdown: string }
export interface Pack {
  dir: string;
  def: PackDef;
  questions: Question[];
  byId: Map<string, Question>;
  cards: Card[];
  subdomainDomain: Map<string, string>;
  subdomainTitle: Map<string, string>;
  guide: {
    overview: GuideOverview[];
    domains: Map<string, string>;
    subdomains: Map<string, string>;
  };
}
export interface PackResult { dir: string; pack: Pack | null; errors: string[]; warnings: string[] }

function readJson(file: string): { value?: unknown; error?: string } {
  try {
    return { value: JSON.parse(fs.readFileSync(file, "utf8")) };
  } catch (e) {
    return { error: `${path.basename(file)}: ${(e as Error).message}` };
  }
}

function listFiles(dir: string, ext: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(ext) && !f.startsWith("."))
    .sort();
}

/** A `{name}` token left over from a question template, such as `{S}` for a distractor's letter. */
const PLACEHOLDER = /\{[A-Za-z_][A-Za-z0-9_]*\}/g;

/** Below this many questions a skewed key is too likely to be chance to be worth a warning. */
const KEY_SKEW_MIN_QUESTIONS = 8;

export function pageTitle(markdown: string, fallback: string): string {
  const m = /^#\s+(.+)$/m.exec(markdown);
  return m?.[1]?.trim() ?? fallback;
}

/** Load and fully validate one pack directory. Reports every problem found, not only the first. */
export function loadPack(dir: string): PackResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (): PackResult => ({ dir, pack: null, errors, warnings });

  const packFile = path.join(dir, "pack.json");
  const parsed = readJson(packFile);
  if (parsed.error) {
    errors.push(parsed.error);
    return fail();
  }
  const def = packSchema.safeParse(parsed.value);
  if (!def.success) {
    for (const i of def.error.issues) errors.push(`pack.json: ${i.path.join(".") || "(root)"}: ${i.message}`);
    return fail();
  }
  const d = def.data;

  const total = d.domains.reduce((s, x) => s + x.weight, 0);
  if (Math.abs(total - 100) > 1e-9) errors.push(`pack.json: domain weights add up to ${total}, expected 100`);
  if (d.rating.thresholds[0] >= d.rating.thresholds[1]) errors.push("pack.json: rating.thresholds must be increasing");

  const subdomainDomain = new Map<string, string>();
  const subdomainTitle = new Map<string, string>();
  const domainIds = new Set<string>();
  for (const dom of d.domains) {
    if (domainIds.has(dom.id)) errors.push(`pack.json: duplicate domain id "${dom.id}"`);
    domainIds.add(dom.id);
    for (const s of dom.subdomains) {
      if (subdomainDomain.has(s.id)) errors.push(`pack.json: duplicate subdomain id "${s.id}"`);
      subdomainDomain.set(s.id, dom.id);
      subdomainTitle.set(s.id, s.title);
    }
  }

  d.resources.forEach((r, i) => {
    for (const sid of r.subdomains) {
      if (!subdomainDomain.has(sid)) errors.push(`pack.json: resources.${i}.subdomains: unknown subdomain "${sid}" in "${r.title}"`);
    }
  });

  const questions: Question[] = [];
  const byId = new Map<string, Question>();
  const qdir = path.join(dir, "questions");
  const qfiles = listFiles(qdir, ".json");
  if (qfiles.length === 0) errors.push("questions/: no question files found");
  for (const f of qfiles) {
    const r = readJson(path.join(qdir, f));
    if (r.error) {
      errors.push(`questions/${r.error}`);
      continue;
    }
    if (!Array.isArray(r.value)) {
      errors.push(`questions/${f}: must contain an array of questions`);
      continue;
    }
    r.value.forEach((raw, i) => {
      const label = `questions/${f}[${i}]${typeof raw?.id === "string" ? ` (${raw.id})` : ""}`;
      const q = questionSchema.safeParse(raw);
      if (!q.success) {
        for (const iss of q.error.issues) errors.push(`${label}: ${iss.path.join(".")}: ${iss.message}`);
        return;
      }
      const qq = q.data;
      let bad = false;
      const problem = (msg: string) => {
        errors.push(`${label}: ${msg}`);
        bad = true;
      };
      if (byId.has(qq.id)) problem(`duplicate question id "${qq.id}"`);
      if (!subdomainDomain.has(qq.subdomain)) problem(`unknown subdomain "${qq.subdomain}"`);
      const correct = qq.options.filter((o) => o.correct === true);
      if (correct.length !== 1) problem(`needs exactly one correct option, found ${correct.length}`);
      const optionIds = qq.options.map((o) => o.id);
      if (new Set(optionIds).size !== optionIds.length) problem("duplicate option ids");
      if (qq.strongestDistractor !== undefined) {
        if (!optionIds.includes(qq.strongestDistractor)) problem(`strongestDistractor "${qq.strongestDistractor}" is not an option`);
        else if (correct[0]?.id === qq.strongestDistractor) problem("strongestDistractor is the correct option");
      }
      const fields: [string, string][] = [["stem", qq.stem], ...qq.options.map((o, k): [string, string] => [`options[${k}].text`, o.text]), ["rationale", qq.rationale]];
      for (const [field, text] of fields) {
        const found = [...new Set(text.match(PLACEHOLDER) ?? [])];
        if (found.length) warnings.push(`${label}: ${field}: placeholder ${found.join(", ")} would be shown as written`);
      }
      if (!bad) {
        byId.set(qq.id, qq);
        questions.push(qq);
      }
    });
  }

  const cards: Card[] = [];
  const cardIds = new Set<string>();
  const cdir = path.join(dir, "cards");
  const cardsIsFile = fs.existsSync(cdir) && !fs.statSync(cdir).isDirectory();
  if (cardsIsFile) errors.push("cards: must be a folder of card files");
  for (const f of cardsIsFile ? [] : listFiles(cdir, ".json")) {
    const r = readJson(path.join(cdir, f));
    if (r.error) {
      errors.push(`cards/${r.error}`);
      continue;
    }
    if (!Array.isArray(r.value)) {
      errors.push(`cards/${f}: must contain an array of cards`);
      continue;
    }
    r.value.forEach((raw, i) => {
      const label = `cards/${f}[${i}]${typeof raw?.id === "string" ? ` (${raw.id})` : ""}`;
      const c = cardSchema.safeParse(raw);
      if (!c.success) {
        for (const iss of c.error.issues) errors.push(`${label}: ${iss.path.join(".")}: ${iss.message}`);
        return;
      }
      if (cardIds.has(c.data.id)) errors.push(`${label}: duplicate card id "${c.data.id}"`);
      if (!subdomainDomain.has(c.data.subdomain)) errors.push(`${label}: unknown subdomain "${c.data.subdomain}"`);
      cardIds.add(c.data.id);
      cards.push(c.data);
    });
  }

  for (const form of d.forms) {
    const seen = new Set<string>();
    for (const qid of form.questionIds) {
      if (!byId.has(qid)) errors.push(`pack.json: form "${form.id}" lists unknown question "${qid}"`);
      if (seen.has(qid)) errors.push(`pack.json: form "${form.id}" lists "${qid}" twice`);
      seen.add(qid);
    }
  }
  const formIds = d.forms.map((f) => f.id);
  if (new Set(formIds).size !== formIds.length) errors.push("pack.json: duplicate form ids");

  for (const [sid] of subdomainDomain) {
    if (!questions.some((q) => q.subdomain === sid)) warnings.push(`subdomain ${sid} has no questions`);
  }
  if (questions.length >= KEY_SKEW_MIN_QUESTIONS) {
    const keyCount = new Map<string, number>();
    for (const q of questions) {
      const k = q.options.find((o) => o.correct)!.id;
      keyCount.set(k, (keyCount.get(k) ?? 0) + 1);
    }
    for (const [k, n] of keyCount) {
      if (n / questions.length > 0.5) {
        warnings.push(`option id "${k}" is the correct answer in ${n} of ${questions.length} questions; spread the keys so the ids carry no pattern`);
      }
    }
  }

  const guide = { overview: [] as GuideOverview[], domains: new Map<string, string>(), subdomains: new Map<string, string>() };
  const gdir = path.join(dir, "guide");
  for (const f of listFiles(path.join(gdir, "overview"), ".md")) {
    const markdown = fs.readFileSync(path.join(gdir, "overview", f), "utf8");
    const slug = f.replace(/\.md$/, "");
    guide.overview.push({ slug, title: pageTitle(markdown, slug), markdown });
  }
  for (const f of listFiles(path.join(gdir, "domains"), ".md")) {
    const key = f.replace(/\.md$/, "");
    if (!domainIds.has(key)) errors.push(`guide/domains/${f}: no domain with id "${key}"`);
    else guide.domains.set(key, fs.readFileSync(path.join(gdir, "domains", f), "utf8"));
  }
  for (const f of listFiles(path.join(gdir, "subdomains"), ".md")) {
    const key = f.replace(/\.md$/, "");
    if (!subdomainDomain.has(key)) errors.push(`guide/subdomains/${f}: no subdomain with id "${key}"`);
    else guide.subdomains.set(key, fs.readFileSync(path.join(gdir, "subdomains", f), "utf8"));
  }
  for (const [sid] of subdomainDomain) {
    if (!guide.subdomains.has(sid)) warnings.push(`subdomain ${sid} has no guide page`);
  }

  if (errors.length) return fail();
  return { dir, pack: { dir, def: d, questions, byId, cards, subdomainDomain, subdomainTitle, guide }, errors, warnings };
}

/**
 * Related certifications that name a pack id the catalog does not hold. Only a warning: a pack
 * may point at one that is not installed, and the app then shows the name without a link.
 */
export function relatedWarnings(def: PackDef, knownIds: ReadonlySet<string>): string[] {
  const out: string[] = [];
  (def.profile?.related ?? []).forEach((r, i) => {
    const id = r.value.packId;
    if (id !== undefined && !knownIds.has(id)) {
      out.push(`pack.json: profile.related.${i}.value.packId: "${id}" is not a pack in the scanned catalog`);
    }
  });
  return out;
}

/** Packs are the subdirectories (holding a pack.json) of each configured directory. */
export function scanPackDirs(roots: string[]): { packs: Map<string, Pack>; invalid: { dir: string; errors: string[] }[] } {
  const packs = new Map<string, Pack>();
  const invalid: { dir: string; errors: string[] }[] = [];
  const subdirs = (dir: string) =>
    fs.readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !e.name.startsWith("_"))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => e.name);
  // Packs sit at <root>/<pack> or <root>/<provider>/<pack>. Two levels only, so a pack's own
  // guide/ and questions/ folders are never mistaken for packs.
  const visit = (dir: string, label: string, depth: number) => {
    if (fs.existsSync(path.join(dir, "pack.json"))) {
      const r = loadPack(dir);
      if (!r.pack) {
        invalid.push({ dir: label, errors: r.errors });
      } else if (packs.has(r.pack.def.id)) {
        invalid.push({ dir: label, errors: [`duplicate pack id "${r.pack.def.id}"`] });
      } else {
        packs.set(r.pack.def.id, r.pack);
      }
      return;
    }
    if (depth < 2) for (const name of subdirs(dir)) visit(path.join(dir, name), `${label}/${name}`, depth + 1);
  };
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const name of subdirs(root)) visit(path.join(root, name), name, 1);
  }
  return { packs, invalid };
}
