import path from "node:path";
import { checkPack, summarize } from "./check-links";

const args = process.argv.slice(2);
const update = args.includes("--update");
const dir = args.find((a) => !a.startsWith("--"));
if (!dir) {
  console.error("usage: npm run check-links -- <pack-dir> [--update]");
  process.exit(2);
}
const report = await checkPack(path.resolve(dir), { update });
const summary = summarize(report, update);
for (const line of summary.lines) console.log(line);
process.exit(summary.exitCode);
