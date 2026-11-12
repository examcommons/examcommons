import path from "node:path";
import { checkPack } from "./check-links";

const args = process.argv.slice(2);
const update = args.includes("--update");
const dir = args.find((a) => !a.startsWith("--"));
if (!dir) {
  console.error("usage: npm run check-links -- <pack-dir> [--update]");
  process.exit(2);
}
const report = await checkPack(path.resolve(dir), { update });
// A profile source is often cited by many facts and a resource may repeat one; report each distinct URL once.
const seen = new Set<string>();
const shown = report.results.filter((r) => !seen.has(r.url) && !!seen.add(r.url));
let failed = 0;
for (const r of shown) {
  if (r.ok) console.log(`ok     ${r.status}  ${r.url}${r.redirectedTo ? `  (redirects to ${r.redirectedTo})` : ""}`);
  else {
    failed++;
    console.log(`FAILED ${r.status ?? "---"}  ${r.url}  (${r.error})`);
  }
}
console.log(`${shown.length - failed} of ${shown.length} links ok, ${failed} failed.`);
if (update) console.log(`Updated lastChecked on ${report.updated} resource and profile entries. Nothing was removed.`);
process.exit(failed ? 1 : 0);
