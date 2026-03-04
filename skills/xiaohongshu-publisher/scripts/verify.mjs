import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const BROWSER_TIMEOUT_MS = 90000;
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
    title: "",
    profile: "openclaw",
    version: false,
    debug: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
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
    "https://creator.xiaohongshu.com/new/note-manager",
    "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image",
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
  }
  return "";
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

async function snapshot({ profile, limit = 2200, debug }) {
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

async function waitNetworkIdle({ profile, debug }) {
  await runOpenclaw(
    ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "wait", "--load", "load"],
    { debug },
  );
}

async function navigateInFocusedTab(url, { profile, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "navigate", url], { debug });
}

async function typeInto(ref, value, { profile, submit = false, debug }) {
  const cmdArgs = [
    "browser",
    "--browser-profile",
    profile,
    "--timeout",
    String(BROWSER_TIMEOUT_MS),
    "type",
    ref,
    value,
  ];
  if (submit) cmdArgs.push("--submit");
  await runOpenclaw(cmdArgs, { debug });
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

function classifyResult(snapshotText, title) {
  if (snapshotText.includes("没有找到相关笔记")) return { found: false };
  if (!snapshotText.includes(title)) return { found: false };

  if (snapshotText.includes("审核中")) return { found: true, status: "审核中" };
  if (snapshotText.includes("未通过")) return { found: true, status: "未通过" };
  if (snapshotText.includes("已发布")) return { found: true, status: "已发布" };
  if (snapshotText.includes("发布于")) return { found: true, status: "已发布" };

  return { found: true, status: "未知" };
}

async function main() {
  const args = parseArgs(process.argv);

  try {
    if (args.version) {
      process.stdout.write(JSON.stringify({ version: VERSION, engine: "openclaw-browser" }, null, 2) + "\n");
      process.exit(0);
    }
    if (!args.title.trim()) {
      process.stderr.write("Missing required --title\n");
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
    await navigateInFocusedTab("https://creator.xiaohongshu.com/new/note-manager", {
      profile: args.profile,
      debug: args.debug,
    });
    await waitNetworkIdle({ profile: args.profile, debug: args.debug });

    let s = await snapshot({ profile: args.profile, debug: args.debug });

    const searchRef = findTextboxRef(s, "搜索已发布笔记") || findTextboxRef(s, "搜索");
    if (!searchRef) throw new Error("Cannot find search textbox on 笔记管理 page.");

    await clickRef(searchRef, { profile: args.profile, debug: args.debug });
    await typeInto(searchRef, args.title, { profile: args.profile, debug: args.debug, submit: true });
    await waitNetworkIdle({ profile: args.profile, debug: args.debug });

    s = await snapshot({ profile: args.profile, debug: args.debug });
    let result = classifyResult(s, args.title);
    if (result.found) {
      const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
      process.stdout.write(
        JSON.stringify(
          {
            title: args.title,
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

    const publishedRef = findRefNearText(s, ["已发布"]);
    if (publishedRef) {
      await clickRef(publishedRef, { profile: args.profile, debug: args.debug });
      await waitNetworkIdle({ profile: args.profile, debug: args.debug });
      const sPublished = await snapshot({ profile: args.profile, debug: args.debug });
      result = classifyResult(sPublished, args.title);
      if (result.found) {
        const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
        process.stdout.write(
          JSON.stringify(
            {
              title: args.title,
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

    const reviewingRef = findRefNearText(s, ["审核中"]);
    if (reviewingRef) {
      await clickRef(reviewingRef, { profile: args.profile, debug: args.debug });
      await waitNetworkIdle({ profile: args.profile, debug: args.debug });
      const s2 = await snapshot({ profile: args.profile, debug: args.debug });
      result = classifyResult(s2, args.title);
      if (result.found) {
        const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
        process.stdout.write(
          JSON.stringify(
            {
              title: args.title,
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

    const rejectedRef = findRefNearText(s, ["未通过"]);
    if (rejectedRef) {
      await clickRef(rejectedRef, { profile: args.profile, debug: args.debug });
      await waitNetworkIdle({ profile: args.profile, debug: args.debug });
      const s3 = await snapshot({ profile: args.profile, debug: args.debug });
      result = classifyResult(s3, args.title);
      if (result.found) {
        const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
        process.stdout.write(
          JSON.stringify(
            {
              title: args.title,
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
          title: args.title,
          found: false,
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
          title: args.title,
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
