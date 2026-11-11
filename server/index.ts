import { createApp } from "./app";
import { loadConfig } from "./config";

const cfg = loadConfig();
const app = createApp(cfg);
app.listen(cfg.port, "127.0.0.1", () => {
  console.log(`exam-prep listening on http://localhost:${cfg.port}`);
  console.log(`packs: ${cfg.packsDirs.join(", ")}`);
  console.log(`data:  ${cfg.dataDir}`);
});
