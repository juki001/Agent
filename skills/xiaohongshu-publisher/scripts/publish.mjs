import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const BROWSER_TIMEOUT_MS = 90000;
const PUBLISH_URL_IMAGE = "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image";
const PUBLISH_URL_VIDEO = "https://creator.xiaohongshu.com/publish/publish?from=menu&target=video";
const NOTE_MANAGER_URL = "https://creator.xiaohongshu.com/new/note-manager";
const MISSING_PAGE_TEXT = "你访问的页面不见了";
const VERSION = "1.3";

function resolveOpenClawPs1() {
  const appData = process.env.APPDATA || "";
  const candidate = path.join(appData, "npm", "openclaw.ps1");
  if (candidate && fs.existsSync(candidate)) return candidate;
  return "";
}

const OPENCLAW_PS1 = resolveOpenClawPs1();

function parseArgs(argv) {
  const args = {
    op: "上传图文",
    body: "",
    title: "",
    profile: "openclaw",
    approve: false,
    resume: false,
    dryRun: false,
    version: false,
    debug: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--op" || token === "--operation") {
      args.op = argv[i + 1] ?? "上传图文";
      i += 1;
      continue;
    }
    if (token === "--body") {
      args.body = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (token === "--title") {
      args.title = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (token === "--profile") {
      args.profile = argv[i + 1] ?? "openclaw";
      i += 1;
      continue;
    }
    if (token === "--approve") {
      args.approve = true;
      continue;
    }
    if (token === "--resume") {
      args.resume = true;
      continue;
    }
    if (token === "--dry-run") {
      args.dryRun = true;
      continue;
    }
    if (token === "--version") {
      args.version = true;
      continue;
    }
    if (token === "--debug") {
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

function normalizeTitleInput(text) {
  return String(text ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function computeTitle({ title, body }) {
  const trimmed = normalizeTitleInput(title);
  if (trimmed) return trimmed;
  const b = normalizeTitleInput(body);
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

function runOpenclawOnce(args, { debug }) {
  if (!OPENCLAW_PS1) {
    const err = new Error("openclaw.ps1 not found under %APPDATA%\\npm\\openclaw.ps1");
    err.code = "OPENCLAW_PS1_NOT_FOUND";
    throw err;
  }
  return run(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", OPENCLAW_PS1, ...args],
    { debug },
  );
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
      if (!isTransientGatewayError(msg) || attempt === attemptDelaysMs.length - 1) {
        throw e;
      }
    }
  }
  throw lastErr;
}

async function listTabs({ profile, debug }) {
  const { stdout } = await runOpenclaw(
    ["browser", "--json", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "tabs"],
    { debug },
  );
  const text = (stdout || "").trim();
  return JSON.parse(text);
}

async function closeTab({ profile, targetId, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "close", targetId], {
    debug,
  });
}

async function focusTab({ profile, targetId, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "focus", targetId], {
    debug,
  });
}

function pickPrimaryXhsTab(tabs) {
  const pages = tabs.filter((t) => t?.type === "page" && typeof t?.url === "string" && t.url.includes("creator.xiaohongshu.com"));
  const nonPicker = pages.filter((t) => !t.url.includes("openFilePicker=true"));
  const candidates = nonPicker.length > 0 ? nonPicker : pages;

  const prefer = [
    PUBLISH_URL,
    NOTE_MANAGER_URL,
    "https://creator.xiaohongshu.com/new/home",
    "https://creator.xiaohongshu.com/publish/publish?",
  ];

  for (const p of prefer) {
    const hit = candidates.find((t) => t.url.startsWith(p) || t.url.includes(p));
    if (hit?.targetId) return hit.targetId;
  }

  return candidates[0]?.targetId ?? "";
}

async function ensureSingleXhsPageTab({ profile, debug, bootstrapUrl }) {
  let tabsJson = await listTabs({ profile, debug });
  let tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];

  let keepTargetId = pickPrimaryXhsTab(tabs);
  if (!keepTargetId) {
    await runOpenclaw(
      ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "open", bootstrapUrl],
      { debug },
    );
    tabsJson = await listTabs({ profile, debug });
    tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];
    keepTargetId = pickPrimaryXhsTab(tabs);
  }

  if (!keepTargetId) return "";

  await focusTab({ profile, targetId: keepTargetId, debug });

  const pages = tabs.filter((t) => t?.type === "page" && typeof t?.url === "string" && t.url.includes("creator.xiaohongshu.com"));
  for (const tab of pages) {
    if (tab?.targetId && tab.targetId !== keepTargetId) {
      await closeTab({ profile, targetId: tab.targetId, debug });
    }
  }

  return keepTargetId;
}

async function sanitizeOpenFilePickerTabs({ profile, debug }) {
  let tabsJson;
  try {
    tabsJson = await listTabs({ profile, debug });
  } catch (e) {
    return;
  }

  const tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];
  const pickerTabs = tabs.filter((t) => typeof t?.url === "string" && t.url.includes("openFilePicker=true"));
  for (const tab of pickerTabs) {
    if (typeof tab?.targetId === "string" && tab.targetId) {
      await focusTab({ profile, targetId: tab.targetId, debug });
      try {
        await runOpenclaw(
          [
            "browser",
            "--browser-profile",
            profile,
            "--timeout",
            String(BROWSER_TIMEOUT_MS),
            "navigate",
            "https://creator.xiaohongshu.com/new/home",
          ],
          { debug },
        );
        await runOpenclaw(
          ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "wait", "--load", "load"],
          { debug },
        );
      } catch (e) {
      }
      await closeTab({ profile, targetId: tab.targetId, debug });
    }
  }

  const refreshed = await listTabs({ profile, debug });
  const remaining = Array.isArray(refreshed?.tabs)
    ? refreshed.tabs.filter((t) => typeof t?.url === "string" && t.url.includes("creator.xiaohongshu.com"))
    : [];
  if (remaining.length > 0 && typeof remaining[0]?.targetId === "string") {
    await focusTab({ profile, targetId: remaining[0].targetId, debug });
  }
}

function findRefNearText(snapshot, keywords) {
  const lines = snapshot.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!keywords.some((k) => line.includes(k))) continue;

    for (let j = i; j >= Math.max(0, i - 10); j -= 1) {
      const l = lines[j];
      const refMatch = l.match(/\[ref=(e\d+)\]/);
      if (!refMatch) continue;
      if (l.includes("cursor=pointer") || l.includes("button")) return refMatch[1];
    }

    for (let j = i; j <= Math.min(lines.length - 1, i + 10); j += 1) {
      const l = lines[j];
      const refMatch = l.match(/\[ref=(e\d+)\]/);
      if (!refMatch) continue;
      if (l.includes("cursor=pointer") || l.includes("button")) return refMatch[1];
    }
  }
  return "";
}

function findFirstTextboxRef(snapshot) {
  const m = snapshot.match(/textbox[^\n]*\[ref=(e\d+)\]/);
  return m?.[1] ?? "";
}

function findTextboxRef(snapshot, placeholderKeyword) {
  const lines = snapshot.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.includes("textbox")) continue;
    if (placeholderKeyword && !line.includes(placeholderKeyword)) continue;
    const m = line.match(/\[ref=(e\d+)\]/);
    if (m) return m[1];
  }
  return "";
}

function findTextboxRefNearText(snapshot, keywords) {
  const lines = snapshot.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!keywords.some((k) => line.includes(k))) continue;

    for (let j = i; j <= Math.min(lines.length - 1, i + 12); j += 1) {
      const l = lines[j];
      if (!l.includes("textbox")) continue;
      const m = l.match(/\[ref=(e\d+)\]/);
      if (m) return m[1];
    }

    for (let j = i; j >= Math.max(0, i - 12); j -= 1) {
      const l = lines[j];
      if (!l.includes("textbox")) continue;
      const m = l.match(/\[ref=(e\d+)\]/);
      if (m) return m[1];
    }
  }
  return "";
}

function classifyNoteManagerSnapshot(snapshotText, title) {
  if (snapshotText.includes("没有找到相关笔记")) return { found: false };
  if (!snapshotText.includes(title)) return { found: false };
  if (snapshotText.includes("审核中")) return { found: true, status: "审核中" };
  if (snapshotText.includes("未通过")) return { found: true, status: "未通过" };
  if (snapshotText.includes("已发布")) return { found: true, status: "已发布" };
  if (snapshotText.includes("发布于")) return { found: true, status: "已发布" };
  return { found: true, status: "未知" };
}

function findButtonRefExact(snapshot, label) {
  const escaped = label.replaceAll(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
  const re = new RegExp(`button\\s+\\"${escaped}\\"[^\\n]*\\[ref=(e\\d+)\\]`, "m");
  const m = snapshot.match(re);
  return m?.[1] ?? "";
}

async function clickRef(ref, { profile, debug }) {
  try {
    await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "click", ref], {
      debug,
    });
  } catch (e) {
    await runOpenclaw(
      [
        "browser",
        "--browser-profile",
        profile,
        "--timeout",
        String(BROWSER_TIMEOUT_MS),
        "evaluate",
        "--ref",
        ref,
        "--fn",
        "(el)=>{el.click(); return 'clicked';}",
      ],
      { debug },
    );
  }
}

async function snapshot({ profile, limit = 1800, debug }) {
  const { stdout } = await runOpenclaw(
    [
      "browser",
      "--browser-profile",
      profile,
      "--timeout",
      String(BROWSER_TIMEOUT_MS),
      "snapshot",
      "--format",
      "ai",
      "--limit",
      String(limit),
    ],
    { debug },
  );
  return stdout;
}

async function currentUrl({ profile, debug }) {
  const { stdout } = await runOpenclaw(
    [
      "browser",
      "--browser-profile",
      profile,
      "--timeout",
      String(BROWSER_TIMEOUT_MS),
      "evaluate",
      "--fn",
      "() => location.href",
    ],
    { debug },
  );
  return (stdout || "").trim();
}

async function ensureNoOpenFilePicker({ profile, debug }) {
  let tabsJson;
  try {
    tabsJson = await listTabs({ profile, debug });
  } catch (e) {
    return;
  }

  const tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];
  const pickerTabs = tabs.filter((t) => typeof t?.url === "string" && t.url.includes("openFilePicker=true"));
  if (pickerTabs.length === 0) return;

  for (const tab of pickerTabs) {
    if (typeof tab?.targetId !== "string" || !tab.targetId) continue;
    await focusTab({ profile, targetId: tab.targetId, debug });
    try {
      await runOpenclaw(
        [
          "browser",
          "--browser-profile",
          profile,
          "--timeout",
          String(BROWSER_TIMEOUT_MS),
          "navigate",
          "https://creator.xiaohongshu.com/new/home",
        ],
        { debug },
      );
      await waitNetworkIdle({ profile, debug });
    } catch (e) {
    }
    await closeTab({ profile, targetId: tab.targetId, debug });
  }
}

async function navigateInFocusedTab(url, { profile, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "navigate", url], { debug });
}

async function waitNetworkIdle({ profile, debug }) {
  await runOpenclaw(
    ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "wait", "--load", "load"],
    { debug },
  );
}

async function waitText(text, { profile, timeoutMs = 60000, debug }) {
  await runOpenclaw(
    [
      "browser",
      "--browser-profile",
      profile,
      "--timeout",
      String(Math.max(BROWSER_TIMEOUT_MS, timeoutMs)),
      "wait",
      "--timeout-ms",
      String(timeoutMs),
      "--text",
      text,
    ],
    { debug },
  );
}

async function typeInto(ref, value, { profile, submit = false, debug }) {
  const args = [
    "browser",
    "--browser-profile",
    profile,
    "--timeout",
    String(BROWSER_TIMEOUT_MS),
    "type",
    ref,
    value,
  ];
  if (submit) args.push("--submit");
  await runOpenclaw(args, { debug });
}

async function screenshotBestEffort({ profile, debug }) {
  try {
    const { stdout } = await runOpenclaw(
      ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "screenshot"],
      { debug },
    );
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

async function ensureNotOnMissingPage(params) {
  const url = await currentUrl(params).catch(() => "");
  let s = "";
  try {
    s = await snapshot({ profile: params.profile, debug: params.debug, limit: 1400 });
  } catch {
  }
  if (url.includes("/publish/note") || s.includes(MISSING_PAGE_TEXT)) {
    throw new Error(`Landed on missing page: ${url || "(url n/a)"}`);
  }
}

async function ensurePublishComposerPage({ profile, debug }) {
  const url = await currentUrl({ profile, debug }).catch(() => "");
  if (url && url.includes("/publish/publish")) {
    await ensureNotOnMissingPage({ profile, debug });
    return;
  }
  await navigateInFocusedTab(PUBLISH_URL_IMAGE, { profile, debug });
  await waitNetworkIdle({ profile, debug });
  await ensureNotOnMissingPage({ profile, debug });
}

function findButtonRefContains(snapshot, keyword, { exclude = [] } = {}) {
  const lines = snapshot.split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes("button")) continue;
    if (!line.includes(keyword)) continue;
    if (exclude.some((x) => x && line.includes(x))) continue;
    const m = line.match(/\[ref=(e\d+)\]/);
    if (m) return m[1];
  }
  return "";
}

async function ensureTextToImageEditorReady({ profile, debug }) {
  let lastSnapshot = "";
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await ensurePublishComposerPage({ profile, debug });
    await waitNetworkIdle({ profile, debug });
    await ensureNoOpenFilePicker({ profile, debug });
    await sanitizeOpenFilePickerTabs({ profile, debug });

    let s = await snapshot({ profile, debug, limit: 2400 });
    lastSnapshot = s;

    const isFlip =
      s.includes("封面写上才能增加页面") ||
      s.includes("正文页-1") ||
      s.includes("正文页-2") ||
      s.includes("再写一张");
    const editorReady = s.includes("写文字") || s.includes("生成图片") || Boolean(findRefNearText(s, ["生成图片"]));
    if (editorReady) {
      const genRef = findButtonRefExact(s, "生成图片") || findRefNearText(s, ["生成图片"]);
      if (isFlip) {
        const coverRef =
          findTextboxRefNearText(s, ["封面写上才能增加页面"]) || findTextboxRefNearText(s, ["封面"]) || "";
        const pageRef =
          findTextboxRefNearText(s, ["正文页-1"]) ||
          findTextboxRefNearText(s, ["正文"]) ||
          "";
        const addPageRef = findRefNearText(s, ["再写一张"]) || "";
        if (genRef) return { snapshot: s, mode: "flip", coverRef, pageRef, addPageRef, genRef };
      } else {
        const editorInputRef = findFirstTextboxRef(s);
        if (editorInputRef && genRef) return { snapshot: s, mode: "classic", editorInputRef, genRef };
      }
    }

    const uploadImageTabRef = findRefNearText(s, ["上传图文"]) || "";
    if (uploadImageTabRef) {
      try {
        await clickRef(uploadImageTabRef, { profile, debug });
        await waitNetworkIdle({ profile, debug });
      } catch {
      }
    }

    s = await snapshot({ profile, debug, limit: 2400 });
    lastSnapshot = s;

    const textToImageRef = findRefNearText(s, ["文字配图"]) || "";
    if (textToImageRef) {
      await clickRef(textToImageRef, { profile, debug });
      await waitNetworkIdle({ profile, debug });
      await ensureNoOpenFilePicker({ profile, debug });
      await sanitizeOpenFilePickerTabs({ profile, debug });
      s = await snapshot({ profile, debug, limit: 2400 });
      lastSnapshot = s;
      const isFlip =
        s.includes("封面写上才能增加页面") ||
        s.includes("正文页-1") ||
        s.includes("正文页-2") ||
        s.includes("再写一张");
      const genRef = findButtonRefExact(s, "生成图片") || findRefNearText(s, ["生成图片"]);
      if (isFlip) {
        const coverRef =
          findTextboxRefNearText(s, ["封面写上才能增加页面"]) || findTextboxRefNearText(s, ["封面"]) || "";
        const pageRef = findTextboxRefNearText(s, ["正文页-1"]) || findTextboxRefNearText(s, ["正文"]) || "";
        const addPageRef = findRefNearText(s, ["再写一张"]) || "";
        if (genRef) return { snapshot: s, mode: "flip", coverRef, pageRef, addPageRef, genRef };
      } else {
        const editorInputRef = findFirstTextboxRef(s);
        if (editorInputRef && genRef) return { snapshot: s, mode: "classic", editorInputRef, genRef };
      }
    }

    await navigateInFocusedTab(PUBLISH_URL, { profile, debug });
  }

  throw new Error(`Cannot enter text-to-image editor. Snapshot excerpt: ${lastSnapshot.slice(0, 600)}`);
}

async function tryResumePublishFromCurrentPage({ profile, debug }) {
  const url = await currentUrl({ profile, debug }).catch(() => "");
  if (!url.includes("/publish/publish")) return null;

  const s = await snapshot({ profile, debug, limit: 2400 });
  const publishRef =
    findButtonRefExact(s, "发布") ||
    findButtonRefContains(s, "发布", { exclude: ["发布笔记", "草稿箱"] }) ||
    findRefNearText(s, ["发布"]);
  if (!publishRef) return null;

  await clickRef(publishRef, { profile, debug });
  await waitNetworkIdle({ profile, debug });

  const s2 = await snapshot({ profile, debug, limit: 2400 });
  const confirmRef =
    findButtonRefExact(s2, "确认发布") || findButtonRefExact(s2, "确定") || findRefNearText(s2, ["确认发布", "确定"]);
  if (confirmRef) {
    await clickRef(confirmRef, { profile, debug });
    await waitNetworkIdle({ profile, debug });
  }

  return { resumed: true };
}

async function verifyInNoteManager({ profile, title, debug }) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  for (let attempt = 1; attempt <= 10; attempt += 1) {
    await runOpenclaw(
      [
        "browser",
        "--browser-profile",
        profile,
        "--timeout",
        String(BROWSER_TIMEOUT_MS),
        "open",
        NOTE_MANAGER_URL,
      ],
      { debug },
    );
    await waitNetworkIdle({ profile, debug });

    let s = await snapshot({ profile, debug, limit: 2200 });
    const searchRef = findTextboxRef(s, "搜索已发布笔记") || findTextboxRef(s, "搜索");
    if (!searchRef) return { found: false, status: "unknown", reason: "missing_search_textbox" };

    await clickRef(searchRef, { profile, debug });
    await typeInto(searchRef, title, { profile, debug, submit: true });
    await waitNetworkIdle({ profile, debug });

    s = await snapshot({ profile, debug, limit: 2200 });
    let result = classifyNoteManagerSnapshot(s, title);
    if (result.found) return result;

    const publishedRef = findRefNearText(s, ["已发布"]);
    if (publishedRef) {
      await clickRef(publishedRef, { profile, debug });
      await waitNetworkIdle({ profile, debug });
      const sPublished = await snapshot({ profile, debug, limit: 2200 });
      result = classifyNoteManagerSnapshot(sPublished, title);
      if (result.found) return result;
    }

    const reviewingRef = findRefNearText(s, ["审核中"]);
    if (reviewingRef) {
      await clickRef(reviewingRef, { profile, debug });
      await waitNetworkIdle({ profile, debug });
      const s2 = await snapshot({ profile, debug, limit: 2200 });
      result = classifyNoteManagerSnapshot(s2, title);
      if (result.found) return result;
    }

    const rejectedRef = findRefNearText(s, ["未通过"]);
    if (rejectedRef) {
      await clickRef(rejectedRef, { profile, debug });
      await waitNetworkIdle({ profile, debug });
      const s3 = await snapshot({ profile, debug, limit: 2200 });
      result = classifyNoteManagerSnapshot(s3, title);
      if (result.found) return result;
    }

    if (attempt < 10) await sleep(8000);
  }

  return { found: false, status: "unknown" };
}

async function main() {
  const args = parseArgs(process.argv);

  if (args.version) {
    process.stdout.write(JSON.stringify({ version: VERSION, engine: "openclaw-browser" }, null, 2) + "\n");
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

  if (args.dryRun) {
    process.stdout.write(
      JSON.stringify(
        {
          status: "dry_run",
          version: VERSION,
          operation: args.op,
          title,
          approve: args.approve,
          profile: args.profile,
        },
        null,
        2,
      ) + "\n",
    );
    process.exit(0);
  }

  try {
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
    await runOpenclaw(["browser", "--browser-profile", args.profile, "--timeout", String(BROWSER_TIMEOUT_MS), "start"], {
      debug: args.debug,
    });
    await ensureSingleXhsPageTab({
      profile: args.profile,
      debug: args.debug,
      bootstrapUrl: "https://creator.xiaohongshu.com/new/home",
    });
    await ensurePublishComposerPage({ profile: args.profile, debug: args.debug });
    await waitNetworkIdle({ profile: args.profile, debug: args.debug });
    await ensureNoOpenFilePicker({ profile: args.profile, debug: args.debug });
    await sanitizeOpenFilePickerTabs({ profile: args.profile, debug: args.debug });

    if (args.approve && args.resume) {
      const resumed = await tryResumePublishFromCurrentPage({ profile: args.profile, debug: args.debug });
      if (resumed?.resumed) {
        const verify = await verifyInNoteManager({ profile: args.profile, title, debug: args.debug });
        const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
        process.stdout.write(
          JSON.stringify(
            {
              status: verify.found ? (verify.status === "审核中" ? "reviewing" : "published") : "submitted_unverified",
              version: VERSION,
              operation: args.op,
              title,
              verify,
              screenshot: shot.ok ? shot.media : null,
              snapshot: shot.ok ? null : shot.snapshot,
              url: shot.ok ? null : shot.url,
              resumed: true,
            },
            null,
            2,
          ) + "\n",
        );
        process.exit(0);
      }
    }
    const ready = await ensureTextToImageEditorReady({ profile: args.profile, debug: args.debug });

    if (ready.mode === "flip") {
      const s0 = ready.snapshot || (await snapshot({ profile: args.profile, debug: args.debug, limit: 2400 }));
      const coverRef = ready.coverRef || findTextboxRefNearText(s0, ["封面写上才能增加页面"]) || findFirstTextboxRef(s0);
      if (!coverRef) throw new Error("Cannot find cover textbox ref in flip editor.");
      await clickRef(coverRef, { profile: args.profile, debug: args.debug });
      await typeInto(coverRef, title, { profile: args.profile, debug: args.debug });

      let s1 = await snapshot({ profile: args.profile, debug: args.debug, limit: 2400 });
      const addPageRef = ready.addPageRef || findRefNearText(s1, ["再写一张"]);
      if (addPageRef) {
        await clickRef(addPageRef, { profile: args.profile, debug: args.debug });
        await waitNetworkIdle({ profile: args.profile, debug: args.debug });
      }

      s1 = await snapshot({ profile: args.profile, debug: args.debug, limit: 2400 });
      const pageRef =
        ready.pageRef ||
        findTextboxRefNearText(s1, ["正文页-1"]) ||
        findTextboxRefNearText(s1, ["正文"]) ||
        findFirstTextboxRef(s1);
      if (!pageRef) throw new Error("Cannot find body page textbox ref in flip editor.");
      await clickRef(pageRef, { profile: args.profile, debug: args.debug });
      await typeInto(pageRef, args.body, { profile: args.profile, debug: args.debug });
    } else {
      const editorInputRef = ready.editorInputRef;
      if (!editorInputRef) throw new Error("Cannot find editor textbox ref.");
      await clickRef(editorInputRef, { profile: args.profile, debug: args.debug });
      await typeInto(editorInputRef, args.body, { profile: args.profile, debug: args.debug });
    }

    let s = "";
    let progressed = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2400 });
      const genRef =
        findButtonRefExact(s, "生成图片") ||
        findRefNearText(s, ["生成图片"]) ||
        findButtonRefExact(s, "生成") ||
        findRefNearText(s, ["生成"]);
      if (!genRef) throw new Error("Cannot find '生成图片' button ref from snapshot.");
      await clickRef(genRef, { profile: args.profile, debug: args.debug });
      try {
        await waitText("下一步", { profile: args.profile, debug: args.debug, timeoutMs: 25000 });
        progressed = true;
        break;
      } catch (e) {
      }
    }
    if (!progressed) {
      throw new Error("Clicked '生成图片' but '下一步' did not appear. Page may require manual click or UI changed.");
    }

    s = await snapshot({ profile: args.profile, debug: args.debug });
    const nextRef = findRefNearText(s, ["下一步"]);
    if (!nextRef) throw new Error("Cannot find '下一步' button ref from snapshot.");
    await clickRef(nextRef, { profile: args.profile, debug: args.debug });
    await waitNetworkIdle({ profile: args.profile, debug: args.debug });

    s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2400 });
    const titleRef =
      findTextboxRefNearText(s, ["标题"]) ||
      findTextboxRef(s, "标题") ||
      findTextboxRefNearText(s, ["添加标题", "填写标题", "请输入标题"]);
    if (titleRef) {
      await clickRef(titleRef, { profile: args.profile, debug: args.debug });
      await typeInto(titleRef, title, { profile: args.profile, debug: args.debug });
    }

    if (!args.approve) {
      const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
      process.stdout.write(
        JSON.stringify(
          {
            status: "draft_ready",
            version: VERSION,
            operation: args.op,
            title,
            screenshot: shot.ok ? shot.media : null,
            message: "Draft prepared. Re-run with --approve to click 发布 and then verify in 笔记管理.",
          },
          null,
          2,
        ) + "\n",
      );
      process.exit(0);
    }

    s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2400 });
    const publishRef =
      findButtonRefExact(s, "发布") ||
      findButtonRefContains(s, "发布", { exclude: ["发布笔记", "草稿箱"] }) ||
      findRefNearText(s, ["发布"]);
    if (!publishRef) throw new Error("Cannot find '发布' button ref from snapshot.");
    await clickRef(publishRef, { profile: args.profile, debug: args.debug });

    await waitNetworkIdle({ profile: args.profile, debug: args.debug });

    s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2400 });
    const confirmRef =
      findButtonRefExact(s, "确认发布") || findButtonRefExact(s, "确定") || findRefNearText(s, ["确认发布", "确定"]);
    if (confirmRef) {
      await clickRef(confirmRef, { profile: args.profile, debug: args.debug });
      await waitNetworkIdle({ profile: args.profile, debug: args.debug });
    }

    const verify = await verifyInNoteManager({ profile: args.profile, title, debug: args.debug });
    const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });

    process.stdout.write(
      JSON.stringify(
        {
          status: verify.found ? (verify.status === "审核中" ? "reviewing" : "published") : "submitted_unverified",
          version: VERSION,
          operation: args.op,
          title,
          verify,
          screenshot: shot.ok ? shot.media : null,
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
          status: "failed",
          version: VERSION,
          operation: args.op,
          title,
          error: String(err?.message || err),
          screenshot: shot.ok ? shot.media : null,
          screenshotError: shot.ok ? null : shot.error,
          snapshot: shot.ok ? null : shot.snapshot,
          url: shot.ok ? null : shot.url,
          fallback: {
            publishUrl: PUBLISH_URL_IMAGE,
            noteManagerUrl: NOTE_MANAGER_URL,
          },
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
