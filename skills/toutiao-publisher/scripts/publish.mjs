import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const BROWSER_TIMEOUT_MS = 120000;
const DEFAULT_PUBLISH_URL = "https://mp.toutiao.com/profile_v4/graphic/publish?from=toutiao_pc";
const DEFAULT_MANAGE_URL = "https://mp.toutiao.com/profile_v4/graphic/manage";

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
    body: "",
    bodyFile: "",
    coverImages: [],
    profile: "openclaw",
    publishUrl: DEFAULT_PUBLISH_URL,
    manageUrl: DEFAULT_MANAGE_URL,
    approve: false,
    resume: false,
    dryRun: false,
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
    if (token === "--body") {
      args.body = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (token === "--body-file") {
      args.bodyFile = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    if (token === "--cover") {
      args.coverImages.push(argv[i + 1] ?? "");
      i += 1;
      continue;
    }
    if (token === "--profile") {
      args.profile = argv[i + 1] ?? "openclaw";
      i += 1;
      continue;
    }
    if (token === "--publish-url") {
      args.publishUrl = argv[i + 1] ?? DEFAULT_PUBLISH_URL;
      i += 1;
      continue;
    }
    if (token === "--manage-url") {
      args.manageUrl = argv[i + 1] ?? DEFAULT_MANAGE_URL;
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
    if (token === "--debug") {
      args.debug = true;
      continue;
    }
  }

  return args;
}

function normalizeText(text) {
  return String(text ?? "")
    .replace(/\r?\n/g, "\n")
    .trim();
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

function extractCandidateTitleFromBody(body) {
  const raw = String(body ?? "");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return "";

  let first = lines[0];
  first = first.replace(/^#{1,6}\s+/, "").trim();
  first = first.replace(/^【(.{2,40})】\s*/, "$1").trim();
  first = first.replace(/^[\-\*\u2022]\s+/, "").trim();

  const candidate = normalizeOneLine(first);
  if (candidate.length >= 2 && candidate.length <= 30) return candidate;
  return "";
}

function computeTitle({ title, body }) {
  const t = normalizeOneLine(title);
  if (t) return sliceByCodepoints(t, 30);

  const fromBodyTitle = extractCandidateTitleFromBody(body);
  if (fromBodyTitle) return fromBodyTitle;

  const b = normalizeOneLine(body);
  if (!b) return "";
  return sliceByCodepoints(b, 30);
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

function pickPrimaryToutiaoTab(tabs, { publishUrl, manageUrl }) {
  const pages = tabs.filter((t) => t?.type === "page" && typeof t?.url === "string" && t.url.includes("mp.toutiao.com"));
  const candidates = pages;
  const prefer = [publishUrl, manageUrl, "https://mp.toutiao.com/profile_v4/"];
  for (const p of prefer) {
    const hit = candidates.find((t) => t.url.startsWith(p) || t.url.includes(p));
    if (hit?.targetId) return hit.targetId;
  }
  return candidates[0]?.targetId ?? "";
}

async function focusTab({ profile, targetId, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "focus", targetId], { debug });
}

async function closeTab({ profile, targetId, debug }) {
  await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "close", targetId], { debug });
}

async function ensureSingleToutiaoPageTab({ profile, debug, publishUrl, manageUrl }) {
  let tabsJson = await listTabs({ profile, debug });
  let tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];
  let keepTargetId = pickPrimaryToutiaoTab(tabs, { publishUrl, manageUrl });

  if (!keepTargetId) {
    await runOpenclaw(["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "open", publishUrl], { debug });
    tabsJson = await listTabs({ profile, debug });
    tabs = Array.isArray(tabsJson?.tabs) ? tabsJson.tabs : [];
    keepTargetId = pickPrimaryToutiaoTab(tabs, { publishUrl, manageUrl });
  }

  if (!keepTargetId) return "";
  await focusTab({ profile, targetId: keepTargetId, debug });

  const pages = tabs.filter((t) => t?.type === "page" && typeof t?.url === "string" && t.url.includes("mp.toutiao.com"));
  for (const tab of pages) {
    if (tab?.targetId && tab.targetId !== keepTargetId) {
      await closeTab({ profile, targetId: tab.targetId, debug });
    }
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

async function evaluateRef(ref, fn, { profile, debug }) {
  const { stdout } = await runOpenclaw(
    ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "evaluate", "--ref", ref, "--fn", fn],
    { debug },
  );
  return stdout || "";
}

async function evaluatePage(fn, { profile, debug }) {
  const { stdout } = await runOpenclaw(
    ["browser", "--browser-profile", profile, "--timeout", String(BROWSER_TIMEOUT_MS), "evaluate", "--fn", fn],
    { debug },
  );
  return stdout || "";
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

function findTextboxRefNearText(snapshotText, keywords) {
  const lines = snapshotText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!keywords.some((k) => line.includes(k))) continue;
    for (let j = i; j <= Math.min(lines.length - 1, i + 16); j += 1) {
      const l = lines[j];
      if (!l.includes("textbox")) continue;
      const m = l.match(/\[ref=(e\d+)\]/);
      if (m) return m[1];
    }
    for (let j = i; j >= Math.max(0, i - 16); j -= 1) {
      const l = lines[j];
      if (!l.includes("textbox")) continue;
      const m = l.match(/\[ref=(e\d+)\]/);
      if (m) return m[1];
    }
  }
  return "";
}

function listTextboxRefs(snapshotText) {
  const refs = [];
  const lines = snapshotText.split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes("textbox")) continue;
    const m = line.match(/\[ref=(e\d+)\]/);
    if (m) refs.push(m[1]);
  }
  return refs;
}

function findButtonRefExact(snapshotText, label) {
  const escaped = label.replaceAll(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
  const re = new RegExp(`button\\s+\\"${escaped}\\"[^\\n]*\\[ref=(e\\d+)\\]`, "m");
  const m = snapshotText.match(re);
  return m?.[1] ?? "";
}

function findButtonRefContains(snapshotText, keyword, { exclude = [] } = {}) {
  const lines = snapshotText.split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes("button")) continue;
    if (!line.includes(keyword)) continue;
    if (exclude.some((x) => x && line.includes(x))) continue;
    const m = line.match(/\[ref=(e\d+)\]/);
    if (m) return m[1];
  }
  return "";
}

function detectLoginOrChallenge(snapshotText) {
  const needles = ["登录", "验证码", "扫码", "安全验证", "风险", "人机", "拖动滑块", "短信验证"];
  return needles.some((n) => snapshotText.includes(n));
}

async function setBodyViaDom({ profile, debug, body }) {
  const out = await evaluatePage(
    `() => {
      const text = ${JSON.stringify(body)};
      const candidates = Array.from(document.querySelectorAll('[contenteditable="true"]'))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 200 && r.height > 120 && r.bottom > 0 && r.right > 0;
        })
        .map((el) => ({ el, area: el.getBoundingClientRect().width * el.getBoundingClientRect().height }))
        .sort((a, b) => b.area - a.area);

      const pick = candidates[0]?.el;
      if (!pick) return JSON.stringify({ ok: false, reason: "no_contenteditable_found" });

      try { pick.focus(); } catch {}
      try { pick.innerHTML = ""; } catch {}
      try { pick.innerText = text; } catch {}
      try {
        pick.dispatchEvent(new InputEvent("input", { bubbles: true, data: text, inputType: "insertText" }));
      } catch {}
      try {
        pick.dispatchEvent(new Event("change", { bubbles: true }));
      } catch {}
      return JSON.stringify({ ok: true });
    }`,
    { profile, debug },
  );
  try {
    return JSON.parse(String(out || "").trim());
  } catch {
    return { ok: false, reason: "bad_evaluate_output", raw: String(out || "") };
  }
}

function normalizeUploadPath(p) {
  const s = String(p ?? "").trim();
  if (!s) return "";
  return s.replaceAll("/", "\\");
}

function isLikelyUploadsPath(p) {
  const s = normalizeUploadPath(p);
  return s.includes("\\.openclaw\\uploads\\") || s.includes("\\tmp\\openclaw\\uploads\\") || s.includes("/tmp/openclaw/uploads/");
}

async function maybeUploadCoverImages({ profile, debug, snapshotText, coverImages }) {
  const paths = coverImages.map(normalizeUploadPath).filter(Boolean);
  const usable = paths.filter(isLikelyUploadsPath).slice(0, 3);
  if (usable.length === 0) return { uploaded: false, reason: "no_cover_images" };

  const coverRef =
    findRefNearText(snapshotText, ["封面"]) ||
    findRefNearText(snapshotText, ["上传封面"]) ||
    findRefNearText(snapshotText, ["添加封面"]) ||
    findRefNearText(snapshotText, ["上传图片"]);

  if (!coverRef) return { uploaded: false, reason: "missing_cover_ref" };

  const uploadArgs = [
    "browser",
    "--browser-profile",
    profile,
    "upload",
    ...usable,
    "--timeout-ms",
    "120000",
    "--ref",
    coverRef,
  ];
  await runOpenclaw(uploadArgs, { debug });
  await waitLoad({ profile, debug });
  return { uploaded: true, count: usable.length };
}

async function ensurePublishPage({ profile, debug, publishUrl }) {
  const url = await currentUrl({ profile, debug }).catch(() => "");
  if (url.includes("mp.toutiao.com") && url.includes("/graphic/publish")) return;
  await navigate(publishUrl, { profile, debug });
  await waitLoad({ profile, debug });
}

async function tryResumePublishFromCurrentPage({ profile, debug }) {
  const url = await currentUrl({ profile, debug }).catch(() => "");
  if (!url.includes("mp.toutiao.com")) return null;
  const s = await snapshot({ profile, debug, limit: 2600 });
  if (detectLoginOrChallenge(s)) throw new Error("login_or_challenge_required");

  const publishRef =
    findButtonRefExact(s, "发布") ||
    findButtonRefExact(s, "发表") ||
    findButtonRefContains(s, "发布", { exclude: ["发布设置", "发布规范"] }) ||
    findButtonRefContains(s, "发表");
  if (!publishRef) return null;

  await clickRef(publishRef, { profile, debug });
  await waitLoad({ profile, debug });

  const s2 = await snapshot({ profile, debug, limit: 2600 });
  const confirmRef =
    findButtonRefExact(s2, "确认发布") || findButtonRefExact(s2, "确定") || findButtonRefExact(s2, "确认") || findRefNearText(s2, ["确认发布", "确定", "确认"]);
  if (confirmRef) {
    await clickRef(confirmRef, { profile, debug });
    await waitLoad({ profile, debug });
  }

  return { resumed: true };
}

async function main() {
  const args = parseArgs(process.argv);
  const bodyRaw = args.bodyFile ? tryReadTextFile(args.bodyFile) : args.body;
  const body = normalizeText(bodyRaw);
  if (!body) {
    process.stderr.write("Missing required --body\n");
    process.exit(2);
  }

  const titleRaw = args.titleFile ? tryReadTextFile(args.titleFile) : args.title;
  const title = computeTitle({ title: titleRaw, body });
  if (!title) {
    process.stderr.write("Title is empty after fallback generation.\n");
    process.exit(2);
  }

  if (args.dryRun) {
    process.stdout.write(
      JSON.stringify(
        {
          status: "dry_run",
          title,
          approve: args.approve,
          resume: args.resume,
          profile: args.profile,
          publishUrl: args.publishUrl,
        },
        null,
        2,
      ) + "\n",
    );
    process.exit(0);
  }

  try {
    await runOpenclaw(["browser", "--browser-profile", args.profile, "--timeout", String(BROWSER_TIMEOUT_MS), "start"], { debug: args.debug });
    await ensureSingleToutiaoPageTab({ profile: args.profile, debug: args.debug, publishUrl: args.publishUrl, manageUrl: args.manageUrl });
    await ensurePublishPage({ profile: args.profile, debug: args.debug, publishUrl: args.publishUrl });

    if (args.approve && args.resume) {
      const resumed = await tryResumePublishFromCurrentPage({ profile: args.profile, debug: args.debug });
      if (resumed?.resumed) {
        const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
        process.stdout.write(
          JSON.stringify(
            {
              status: "submitted_unverified",
              title,
              screenshot: shot.ok ? shot.media : null,
              snapshot: shot.ok ? null : shot.snapshot,
              url: shot.ok ? null : shot.url,
              resumed: true,
              message: "Publish clicked. Run verify.mjs to confirm in content management list.",
            },
            null,
            2,
          ) + "\n",
        );
        process.exit(0);
      }
    }

    let s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2600 });
    if (detectLoginOrChallenge(s)) throw new Error("login_or_challenge_required");

    const titleRef =
      findTextboxRefNearText(s, ["标题"]) ||
      findTextboxRefNearText(s, ["请输入标题"]) ||
      listTextboxRefs(s)[0] ||
      "";
    if (!titleRef) throw new Error("Cannot find title textbox ref from snapshot.");
    await clickRef(titleRef, { profile: args.profile, debug: args.debug });
    await typeInto(titleRef, title, { profile: args.profile, debug: args.debug });

    const domSet = await setBodyViaDom({ profile: args.profile, debug: args.debug, body }).catch((e) => ({
      ok: false,
      reason: String(e?.message || e),
    }));
    if (!domSet?.ok) {
      s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2600 });
      const refs = listTextboxRefs(s).filter((r) => r !== titleRef);
      let bodyRef =
        findTextboxRefNearText(s, ["正文"]) ||
        findTextboxRefNearText(s, ["请输入正文"]) ||
        refs.find((r) => r && r !== titleRef) ||
        "";
      if (!bodyRef) {
        const editorRef = findRefNearText(s, ["写文章", "写正文", "开始写作", "请输入正文"]) || "";
        if (!editorRef) throw new Error(`Cannot find body editor ref from snapshot. domSet=${JSON.stringify(domSet)}`);
        await clickRef(editorRef, { profile: args.profile, debug: args.debug });
        await evaluateRef(
          editorRef,
          `(el)=>{try{el.focus?.();}catch{}; try{el.innerText=${JSON.stringify(body)}; return 'ok';}catch(e){return String(e);}}`,
          { profile: args.profile, debug: args.debug },
        );
      } else {
        await clickRef(bodyRef, { profile: args.profile, debug: args.debug });
        await typeInto(bodyRef, body, { profile: args.profile, debug: args.debug });
      }
    }

    s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2600 });
    await maybeUploadCoverImages({ profile: args.profile, debug: args.debug, snapshotText: s, coverImages: args.coverImages }).catch(() => null);

    if (!args.approve) {
      const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
      process.stdout.write(
        JSON.stringify(
          {
            status: "draft_ready",
            title,
            screenshot: shot.ok ? shot.media : null,
            snapshot: shot.ok ? null : shot.snapshot,
            url: shot.ok ? null : shot.url,
            message: "Draft prepared. Re-run with --approve --resume to click 发布 and then verify.",
          },
          null,
          2,
        ) + "\n",
      );
      process.exit(0);
    }

    s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2600 });
    const publishRef =
      findButtonRefExact(s, "预览并发布") ||
      findButtonRefExact(s, "发布") ||
      findButtonRefExact(s, "发表") ||
      findButtonRefContains(s, "发布", { exclude: ["发布设置", "发布规范"] }) ||
      findButtonRefContains(s, "发表");
    if (!publishRef) throw new Error("Cannot find publish button ref from snapshot.");
    await clickRef(publishRef, { profile: args.profile, debug: args.debug });
    await waitLoad({ profile: args.profile, debug: args.debug });

    s = await snapshot({ profile: args.profile, debug: args.debug, limit: 2600 });
    const confirmRef =
      findButtonRefExact(s, "确认发布") || findButtonRefExact(s, "确定") || findButtonRefExact(s, "确认") || findRefNearText(s, ["确认发布", "确定", "确认"]);
    if (confirmRef) {
      await clickRef(confirmRef, { profile: args.profile, debug: args.debug });
      await waitLoad({ profile: args.profile, debug: args.debug });
    }

    const shot = await screenshotBestEffort({ profile: args.profile, debug: args.debug });
    process.stdout.write(
      JSON.stringify(
        {
          status: "submitted_unverified",
          title,
          screenshot: shot.ok ? shot.media : null,
          snapshot: shot.ok ? null : shot.snapshot,
          url: shot.ok ? null : shot.url,
          message: "Submission attempted. Run verify.mjs to confirm in content management list.",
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
          title: computeTitle({ title: args.title, body }),
          error: String(err?.message || err),
          screenshot: shot.ok ? shot.media : null,
          screenshotError: shot.ok ? null : shot.error,
          snapshot: shot.ok ? null : shot.snapshot,
          url: shot.ok ? null : shot.url,
          fallback: {
            publishUrl: args.publishUrl,
            manageUrl: args.manageUrl,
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
