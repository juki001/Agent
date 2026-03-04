import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const VERSION = "1.3";

const PUBLISH_URL =
  "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image";
const NOTE_MANAGER_URL = "https://creator.xiaohongshu.com/new/note-manager";

function parseArgs(argv) {
  const args = {
    op: "上传图文",
    body: "",
    title: "",
    approve: false,
    cdpPort: 18800,
    session: `xhs-${Date.now()}`,
    outDir: "",
    debug: false,
    version: false,
    plan: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const t = argv[i];
    if (t === "--op" || t === "--operation") {
      args.op = argv[i + 1] ?? "上传图文";
      i += 1;
      continue;
    }
    if (t === "--body") {
      args.body = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (t === "--title") {
      args.title = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (t === "--approve") {
      args.approve = true;
      continue;
    }
    if (t === "--cdp") {
      args.cdpPort = Number.parseInt(argv[i + 1] ?? "18800", 10);
      i += 1;
      continue;
    }
    if (t === "--session") {
      args.session = argv[i + 1] ?? args.session;
      i += 1;
      continue;
    }
    if (t === "--out-dir") {
      args.outDir = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (t === "--plan") {
      args.plan = true;
      continue;
    }
    if (t === "--version") {
      args.version = true;
      continue;
    }
    if (t === "--debug") {
      args.debug = true;
      continue;
    }
  }

  return args;
}

function sliceByCodepoints(text, max) {
  const s = String(text ?? "");
  let out = "";
  let i = 0;
  for (const ch of s) {
    if (i >= max) break;
    out += ch;
    i += 1;
  }
  return out;
}

function normalizeOneLine(text) {
  return String(text ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function computeTitle({ title, body }) {
  const t = normalizeOneLine(title);
  if (t) return sliceByCodepoints(t, 20);
  const b = normalizeOneLine(body);
  if (!b) return "";
  return sliceByCodepoints(b, 20);
}

function run(cmd, cmdArgs, { debug }) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, cmdArgs, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      const s = chunk.toString("utf8");
      stdout += s;
      if (debug) process.stdout.write(s);
    });
    child.stderr.on("data", (chunk) => {
      const s = chunk.toString("utf8");
      stderr += s;
      if (debug) process.stderr.write(s);
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      const err = new Error(
        `Command failed (${code}): ${cmd} ${cmdArgs.join(" ")}\n${stderr || stdout}`,
      );
      err.exitCode = code;
      err.stdout = stdout;
      err.stderr = stderr;
      reject(err);
    });
  });
}

async function ab(args, { session, cdpPort, debug }) {
  return run("agent-browser", ["--session", session, "--cdp", String(cdpPort), ...args], {
    debug,
  });
}

function buildOutDir(outDirRaw) {
  const base =
    outDirRaw?.trim() ||
    path.join(process.cwd(), "artifacts", "xiaohongshu-publisher", String(Date.now()));
  fs.mkdirSync(base, { recursive: true });
  return base;
}

function buildPlan({ title, body, approve, cdpPort, op }) {
  const plan = {
    version: VERSION,
    target: "xiaohongshu",
    operation: op,
    mode: "text_to_image",
    cdpPort,
    input: { title, body, approve },
    steps: [
      { op: "open", url: PUBLISH_URL },
      { op: "waitLoad", load: "networkidle" },
      { op: "fillBody", locator: "role:textbox:first", value: body },
      { op: "click", locator: "role:button", name: "生成图片" },
      { op: "waitText", text: "下一步", timeoutMs: 90000 },
      { op: "click", locator: "role:button", name: "下一步" },
      { op: "waitLoad", load: "networkidle" },
      { op: "fillTitle", locator: "role:textbox:first", value: title },
      ...(approve
        ? [
            { op: "click", locator: "role:button", name: "发布" },
            { op: "waitLoad", load: "networkidle" },
          ]
        : []),
      { op: "open", url: NOTE_MANAGER_URL },
      { op: "waitLoad", load: "networkidle" },
      { op: "searchInManager", query: title },
      { op: "snapshot" },
      { op: "screenshot", name: "note_manager.png" },
    ],
    assertions: [{ op: "mustFindInManagerList", title }],
  };
  return plan;
}

async function fillFirstTextbox(value, ctx) {
  await ab(["snapshot", "-i"], ctx);
  await ab(["find", "role", "textbox", "click"], ctx);
  await ab(["find", "role", "textbox", "fill", value], ctx);
}

async function clickButtonByName(name, ctx) {
  await ab(["find", "role", "button", "click", "--name", name], ctx);
}

async function waitForText(text, timeoutMs, ctx) {
  const started = Date.now();
  const stepMs = 1200;
  while (Date.now() - started < timeoutMs) {
    const { stdout } = await ab(["snapshot", "-c"], ctx);
    if (String(stdout || "").includes(text)) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return false;
}

async function snapshotText(ctx) {
  const { stdout } = await ab(["snapshot", "-c"], ctx);
  return String(stdout || "");
}

function classifyManagerSnapshot(text, title) {
  if (!text.includes(title)) return { found: false, status: "unknown" };
  if (text.includes("审核中")) return { found: true, status: "审核中" };
  if (text.includes("未通过")) return { found: true, status: "未通过" };
  if (text.includes("已发布")) return { found: true, status: "已发布" };
  if (text.includes("发布于")) return { found: true, status: "已发布" };
  return { found: true, status: "未知" };
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.version) {
    process.stdout.write(JSON.stringify({ version: VERSION }, null, 2) + "\n");
    process.exit(0);
  }

  if (!args.body.trim()) {
    process.stderr.write("Missing required --body\n");
    process.exit(2);
  }

  const title = computeTitle({ title: args.title, body: args.body });
  if (!title) {
    process.stderr.write("Title is empty after fallback generation.\n");
    process.exit(2);
  }

  if (args.op !== "上传图文") {
    process.stdout.write(
      JSON.stringify(
        {
          status: "not_implemented",
          version: VERSION,
          operation: args.op,
          supportedOperations: ["上传图文"],
          registry: "file:///e:/VScodePY/Agent/docs/publish-operations.md",
        },
        null,
        2,
      ) + "\n",
    );
    process.exit(2);
  }

  const plan = buildPlan({
    title,
    body: args.body,
    approve: args.approve,
    cdpPort: args.cdpPort,
    op: args.op,
  });

  if (args.plan) {
    process.stdout.write(JSON.stringify({ status: "plan", plan }, null, 2) + "\n");
    process.exit(0);
  }

  const outDir = buildOutDir(args.outDir);
  const shotPath = path.join(outDir, "note_manager.png");
  const ctx = { session: args.session, cdpPort: args.cdpPort, debug: args.debug };

  try {
    await ab(["open", PUBLISH_URL], ctx);
    await ab(["wait", "--load", "networkidle"], ctx);

    await fillFirstTextbox(args.body, ctx);

    await clickButtonByName("生成图片", ctx);
    const okNext = await waitForText("下一步", 90000, ctx);
    if (!okNext) throw new Error("Timed out waiting for '下一步' after clicking 生成图片.");

    await clickButtonByName("下一步", ctx);
    await ab(["wait", "--load", "networkidle"], ctx);

    await fillFirstTextbox(title, ctx);

    if (!args.approve) {
      process.stdout.write(
        JSON.stringify(
          {
            status: "draft_ready",
            version: VERSION,
            title,
            plan,
            outDir,
            message: "Draft prepared. Re-run with --approve to click 发布 and then verify in 笔记管理.",
          },
          null,
          2,
        ) + "\n",
      );
      process.exit(0);
    }

    await clickButtonByName("发布", ctx);
    await ab(["wait", "--load", "networkidle"], ctx);

    await ab(["open", NOTE_MANAGER_URL], ctx);
    await ab(["wait", "--load", "networkidle"], ctx);

    await fillFirstTextbox(title, ctx);
    await ab(["press", "Enter"], ctx);
    await ab(["wait", 1200], ctx);

    const snap = await snapshotText(ctx);
    const verify = classifyManagerSnapshot(snap, title);

    await ab(["screenshot", shotPath], ctx);

    process.stdout.write(
      JSON.stringify(
        {
          status: verify.found ? (verify.status === "审核中" ? "reviewing" : "published") : "submitted_unverified",
          version: VERSION,
          title,
          verify,
          screenshotPath: shotPath,
          outDir,
          plan,
        },
        null,
        2,
      ) + "\n",
    );
  } catch (err) {
    const msg = String(err?.message || err);
    process.stdout.write(
      JSON.stringify(
        {
          status: "failed",
          version: VERSION,
          title,
          error: msg,
          outDir,
          plan,
        },
        null,
        2,
      ) + "\n",
    );
    process.stderr.write(`${err?.stack || err}\n`);
    process.exit(1);
  }
}

main();
