import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const BROWSER_TIMEOUT_MS = 120000;
const DEFAULT_MANAGE_URLS = [
  "https://mp.toutiao.com/profile_v4/manage/content/all",
  "https://mp.toutiao.com/profile_v4/graphic/manage",
  "https://mp.toutiao.com/profile_v4/graphic/manage?from=toutiao_pc",
  "https://mp.toutiao.com/profile_v4/index",
];

function resolveOpenClawPs1() {
  const appData = process.env.APPDATA || "";
  const candidate = path.join(appData, "npm", "openclaw.ps1");
  if (candidate && fs.existsSync(candidate)) return candidate;
  return "";
}

const OPENCLAW_PS1 = resolveOpenClawPs1();

function parseArgs(argv) {
  const args = {
    title: "",
    titleFile: "",
    profile: "openclaw",
    manageUrl: "",
    debug: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--title") {
      args.title = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (token === "--title-file") {
      args.titleFile = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (token === "--profile") {
      args.profile = argv[i + 1] ?? "openclaw";
      i += 1;
      continue;
    }
    if (token === "--manage-url") {
      args.manageUrl = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (token === "--debug") {
      args.debug = true;
      continue;
    }
  }

  return args;
}

function tryReadTextFile(filePath) {
  const p = String(filePath ?? "").trim();
  if (!p) return "";
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return "";
  }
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
        `Command failed (${code}): ${cmd} ${cmdArgs.map((a) => JSON.stringify(a)).join(" ")}\n${stderr}`,
      );
      err.code = code;
      err.stdout = stdout;
      err.stderr = stderr;
      reject(err);
    });
  });
}

function runOpenclawOnce(args, { debug }) {
  if (!OPENCLAW_PS1) {
    const err = new Error("openclaw.ps1 not found under %APPDATA%\\npm\\openclaw.ps1");
    err.code = "OPENCLAW_PS1_NOT_FOUND";
    throw err;
  }
  return run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", OPENCLAW_PS1, ...args], { debug });
}

function isTransientGatewayError(message) {
  const m = String(message ?? "");
  return (
    m.includes("gateway closed (1006") ||
    m.includes("gateway timeout") ||
    m.includes("ECONNRESET") ||
    m.includes("ETIMEDOUT") ||
    m.includes("socket hang up")
  );
}

async function runOpenclaw(args, { debug }) {
  const attemptDelaysMs = [0, 1200, 2500, 5000];
  let lastErr;
  for (let attempt = 0; attempt < attemptDelaysMs.length; attempt += 1) {
    const waitMs = attemptDelaysMs[attempt];
    if (waitMs) await new Promise((r) => setTimeout(r, waitMs));
    try {
      return await runOpenclawOnce(args, { debug });
    } catch (e) {
      lastErr = e;
      const msg = String(e?.stack || e?.message || e);
      if (!isTransientGatewayError(msg) || attempt === attemptDelaysMs.length - 1) throw e;
    }
  }
  throw lastErr;
}

async function listTabs({ profile, debug }) {
  const { stdout } = await runOpenclaw(["browser", "--json", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "tabs"], {
    debug,
  });
  return JSON.parse((stdout || "").trim());
}

function pickPrimaryToutiaoTab(tabs) {
  const pages = tabs.filter((t) => t?.type === "page" && typeof t?.url === "string" && t.url.includes("mp.toutiao.com"));
  return pages[0]?.targetId ?? "";
}

async function focusTab({ profile, targetId, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "focus", targetId], { debug });
}

async function closeTab({ profile, targetId, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "close", targetId], { debug });
}

async function ensureSingleToutiaoPageTab({ profile, debug, manageUrl }) {
  let tabsJson = await listTabs({ profile, debug });
  let tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];
  let keepTargetId = pickPrimaryToutiaoTab(tabs);

  if (!keepTargetId) {
    await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "open", manageUrl], { debug });
    tabsJson = await listTabs({ profile, debug });
    tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];
    keepTargetId = pickPrimaryToutiaoTab(tabs);
  }

  if (!keepTargetId) return "";
  await focusTab({ profile, targetId: keepTargetId, debug });

  const pages = tabs.filter((t) => t?.type === "page" && typeof t?.url === "string" && t.url.includes("mp.toutiao.com"));
  for (const tab of pages) {
    if (tab?.targetId && tab.targetId !== keepTargetId) await closeTab({ profile, targetId: tab.targetId, debug });
  }
  return keepTargetId;
}

async function navigate(url, { profile, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "navigate", url], { debug });
}

async function waitLoad({ profile, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "wait", "--load", "load"], { debug });
}

async function snapshot({ profile, debug, limit = 2400 }) {
  const { stdout } = await runOpenclaw(
    ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "snapshot", "--format", "ai", "--limit", String(limit)],
    { debug },
  );
  return stdout || "";
}

async function currentUrl({ profile, debug }) {
  const { stdout } = await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "url"], { debug });
  return (stdout || "").trim();
}

async function clickRef(ref, { profile, debug }) {
  try {
    await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "click", ref], { debug });
  } catch {
    await runOpenclaw(
      ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "evaluate", "--ref", ref, "--fn", "(el)=>{el.click(); return 'clicked';}"],
      { debug },
    );
  }
}

async function typeInto(ref, value, { profile, debug, submit = false }) {
  const args = ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "type", ref, value];
  if (submit) args.push("--submit");
  await runOpenclaw(args, { debug });
}

async function screenshotBestEffort({ profile, debug }) {
  try {
    const { stdout } = await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "screenshot"], { debug });
    const mediaLine = (stdout || "").split(/\r?\n/).find((l) => l.trim().startsWith("MEDIA:")) || "";
    return { ok: true, media: mediaLine.trim(), snapshot: null, url: null };
  } catch (e) {
    const url = await currentUrl({ profile, debug }).catch(() => null);
    const shotErr = String(e?.message || e);
    try {
      const snap = await snapshot({ profile, debug, limit: 1200 });
      return { ok: false, error: shotErr, snapshot: snap, url };
    } catch (snapErr) {
      return { ok: false, error: `${shotErr}; snapshot failed: ${String(snapErr?.message || snapErr)}`, snapshot: null, url };
    }
  }
}

function findTextboxRef(snapshotText, keyword) {
  const lines = snapshotText.split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes("textbox")) continue;
    if (keyword && !line.includes(keyword)) continue;
    const m = line.match(/\[ref=(e\d+)\]/);
    if (m) return m[1];
  }
  return "";
}

function findRefNearText(snapshotText, keywords) {
  const lines = snapshotText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!keywords.some((k) => line.includes(k))) continue;
    for (let j = i; j >= Math.max(0, i - 10); j -= 1) {
      const l = lines[j];
      const m = l.match(/\[ref=(e\d+)\]/);
      if (!m) continue;
      if (l.includes("cursor=pointer") || l.includes("button") || l.includes("textbox")) return m[1];
    }
    for (let j = i; j <= Math.min(lines.length - 1, i + 10); j += 1) {
      const l = lines[j];
      const m = l.match(/\[ref=(e\d+)\]/);
      if (!m) continue;
      if (l.includes("cursor=pointer") || l.includes("button") || l.includes("textbox")) return m[1];
    }
  }
  return "";
}

function classifySnapshot(snapshotText, title) {
  const found = snapshotText.includes(title);
  if (!found) return { found: false };
  if (snapshotText.includes("审核中")) return { found: true, status: "审核中" };
  if (snapshotText.includes("未通过")) return { found: true, status: "未通过" };
  if (snapshotText.includes("已发布")) return { found: true, status: "已发布" };
  if (snapshotText.includes("草稿")) return { found: true, status: "草稿" };
  return { found: true, status: "未知" };
}

async function openAndSearchOnce({ profile, debug, url, title }) {
  await navigate(url, { profile, debug });
  await waitLoad({ profile, debug });
  const s = await snapshot({ profile, debug, limit: 2600 });

  const searchRef =
    findTextboxRef(s, "搜索关键词") ||
    findTextboxRef(s, "搜索") ||
    findTextboxRef(s, "标题") ||
    findRefNearText(s, ["搜索"]) ||
    "";
  if (!searchRef) return { ok: false, reason: "missing_search_ref", snapshot: s };

  await clickRef(searchRef, { profile, debug });
  await typeInto(searchRef, title, { profile, debug, submit: true });
  await waitLoad({ profile, debug });
  const s2 = await snapshot({ profile, debug, limit: 2600 });
  return { ok: true, snapshot: s2 };
}

async function main() {
  const args = parseArgs(process.argv);
  const titleRaw = args.titleFile ? tryReadTextFile(args.titleFile) : args.title;
  const title = String(titleRaw ?? "").trim();
  if (!title) {
    process.stderr.write("Missing required --title\n");
    process.exit(2);
  }

  const urls = (args.manageUrl ? [args.manageUrl] : []).concat(DEFAULT_MANAGE_URLS);

  try {
    await runOpenclaw(["browser", "--browser-profile", args.profile, "--timeout", String(BROWSER_TIMEOUT_MS), "start"], { debug: args.debug });
    await ensureSingleToutiaoPageTab({ profile: args.profile, debug: args.debug, manageUrl: urls[0] });

    let best = null;
    for (const url of urls) {
      const r = await openAndSearchOnce({ profile: args.profile, debug: args.debug, url, title }).catch((e) => ({
        ok: false,
        reason: String(e?.message || e),
        snapshot: null,
      }));
      best = r;
      if (r.ok) {
        const result = classifySnapshot(r.snapshot, title);
        const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
        process.stdout.write(
          JSON.stringify(
            {
              title,
              ...result,
              screenshot: shot.ok ? shot.media : null,
              screenshotError: shot.ok ? null : shot.error,
              snapshot: shot.ok ? null : shot.snapshot,
              url: shot.ok ? null : shot.url,
            },
            null,
            2,
          ) + "\n",
        );
        return;
      }
    }

    const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
    process.stdout.write(
      JSON.stringify(
        {
          title,
          found: false,
          reason: best?.reason ?? "unknown",
          screenshot: shot.ok ? shot.media : null,
          screenshotError: shot.ok ? null : shot.error,
          snapshot: shot.ok ? null : shot.snapshot,
          url: shot.ok ? null : shot.url,
        },
        null,
        2,
      ) + "\n",
    );
  } catch (err) {
    const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
    process.stdout.write(
      JSON.stringify(
        {
          title,
          found: false,
          status: "failed",
          error: String(err?.message || err),
          screenshot: shot.ok ? shot.media : null,
          screenshotError: shot.ok ? null : shot.error,
          snapshot: shot.ok ? null : shot.snapshot,
          url: shot.ok ? null : shot.url,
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
