import path from "node:path";
import { loadConfig } from "./config";
import { loadPack, relatedWarnings, scanPackDirs } from "./packs";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: npm run validate-pack <pack-dir>");
  process.exit(2);
}
const r = loadPack(path.resolve(dir));
if (r.pack) {
  const known = new Set(scanPackDirs(loadConfig().packsDirs).packs.keys());
  known.add(r.pack.def.id);
  r.warnings.push(...relatedWarnings(r.pack.def, known));
}
for (const w of r.warnings) console.log(`warning: ${w}`);
for (const e of r.errors) console.log(`error: ${e}`);
if (r.pack) {
  console.log(`ok: ${r.pack.def.id}: ${r.pack.questions.length} questions, ${r.pack.subdomainDomain.size} subdomains, ${r.pack.def.forms.length} forms, ${r.pack.cards.length} cards`);
} else {
  console.log(`${r.errors.length} error(s)`);
  process.exit(1);
}
