import { createApp } from "./app";
import { loadConfig } from "./config";

const cfg = loadConfig();
const app = createApp(cfg);
app.listen(cfg.port, cfg.host, () => {
  console.log(`Exam Commons listening on http://${cfg.host}:${cfg.port}`);
  console.log(`packs: ${cfg.packsDirs.join(", ")}`);
  console.log(`data:  ${cfg.dataDir}`);
});
