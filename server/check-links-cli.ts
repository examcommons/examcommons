import path from "node:path";
import { checkPack } from "./check-links";

const args = process.argv.slice(2);
const update = args.includes("--update");
const dir = args.find((a) => !a.startsWith("--"));
if (!dir) {
  console.error("usage: npm run check-links <pack-dir> [--update]");
  process.exit(2);
}
const report = await checkPack(path.resolve(dir), { update });
let failed = 0;
report.results.forEach((r) => {
  if (r.ok) console.log(`ok     ${r.status}  ${r.url}${r.redirectedTo ? `  (redirects to ${r.redirectedTo})` : ""}`);
  else {
    failed++;
    console.log(`FAILED ${r.status ?? "---"}  ${r.url}  (${r.error})`);
  }
});
console.log(`${report.results.length - failed} of ${report.results.length} links ok, ${failed} failed.`);
if (update) console.log(`Updated lastChecked on ${report.updated} resource(s). Nothing was removed.`);
process.exit(failed ? 1 : 0);
