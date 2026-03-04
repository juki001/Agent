import { spawnSync } from "node:child_process";

const r = spawnSync(
  "node",
  [
    "e:/VScodePY/Agent/skills/xiaohongshu-publisher/scripts/publish.ab.mjs",
    "--body",
    "test",
    "--plan",
  ],
  { encoding: "utf8" },
);

if (r.status !== 0) {
  process.stderr.write(r.stderr || r.stdout || "");
  process.exit(r.status || 1);
}

JSON.parse(r.stdout);
process.stdout.write("plan-json-ok\n");
