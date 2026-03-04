---
name: toutiao-publisher
description: 发布今日头条长文（图文文章）。用户要求“发到头条/发文章/发布长文”时调用；发布后去内容管理自检并输出证据。
---

# 今日头条长文发布（OpenClaw 自动化）

目标：稳定把一篇长文发布到今日头条后台，并在“内容管理/作品管理”里自检，输出可复验证据（MEDIA / snapshot）。

## 安全与权限（必须遵守）

- 遇到验证码/短信/扫码/风控/人机验证：立刻停止自动化，让用户在 `profile="openclaw"` 浏览器里手工完成。
- 门控：只有当用户**最新一条消息**包含精确短语 `批准发布`，才允许进入发送流程（点击任何“发布/确认发布”按钮）。
- 禁止口头成功：除非已完成“内容管理列表自检 + 证据截图/快照”，否则不得输出“已发布/发布成功”。

## 必要前提（一次性准备）

- 已启用浏览器控制（`browser.enabled=true`）。
- 已在 OpenClaw 专用浏览器（`profile="openclaw"`）登录头条号后台。
- 发布入口（长文/图文）：https://mp.toutiao.com/profile_v4/graphic/publish?from=toutiao_pc

## 输入契约

- `title`（可选）：标题。缺省时自动从正文提取“主题标题”（优先取正文第一行非空行作为标题；不满足 2–30 字则回退到正文前 30 字）。
- `body`（必填）：正文，建议直接传纯文本或 Markdown 纯文本版。
- `coverImages`（可选，0–3）：封面图路径。脚本参数为 `--cover <path>` 可重复传 1–3 次；路径必须位于 OpenClaw uploads 目录内（例如 `C:\Users\Administrator\.openclaw\uploads\...` 或 `/tmp/openclaw/uploads/...`，以你环境实际为准）。
- `inlineImages`（可选）：正文插图（后续扩展）。当前版本优先支持封面图，不提供插图时不阻塞执行。

## 输出格式（固定）

最终回复必须包含：

- `发布状态`：草稿已就绪 / 已发布 / 审核中 / 失败
- `标题`：最终标题
- `自检结果`：来自“内容管理/作品管理”列表证据（title 命中 + 状态）
- `截图`：至少 1 张（列表页或发布页），只允许 `MEDIA:...`
- `执行证据`：原样粘贴脚本 JSON 输出（不得改写）
- `复盘`：失败时给出最短可重试命令序列

## 脚本（推荐：稳定优先）

准备草稿（不点发布）：

```bash
node {baseDir}/scripts/publish.mjs --title "<title>" --body "<body>"
```

长文建议用文件参数（避免命令行转义问题）：

```bash
node {baseDir}/scripts/publish.mjs --title "<title>" --body-file "<path/to/body.txt>"
```

真正提交发布（会点击“发布”）：

```bash
node {baseDir}/scripts/publish.mjs --title "<title>" --body "<body>" --approve --resume
```

发布后核验（只认列表证据）：

```bash
node {baseDir}/scripts/verify.mjs --title "<title>"
```

说明：核验标题必须使用 `publish.mjs` JSON 输出的最终 `title`，不要自行截断。

## 主流程（AI 必须按顺序执行）

### Step 0) 计算输入（必须）

验收：

- `body.trim().length > 0`
- `title.trim().length > 0`（若用户未提供，自动生成）

### Step 1) 环境预检（必须）

```bash
openclaw gateway status
openclaw browser status --browser-profile openclaw
```

### Step 2) 生成草稿（不点发布）

动作（必须用脚本）：

```bash
node {baseDir}/scripts/publish.mjs --title "<title>" --body "<body>"
```

验收：

- JSON `status=draft_ready`
- JSON `screenshot` 为 `MEDIA:...`

输出：提示用户“如需发布，请回复 `批准发布`”。

### Step 3) 口令门控（等待）

动作：停止并等待用户输入 `批准发布`。

### Step 4) 点击发布（高风险动作）

动作（必须用脚本）：

```bash
node {baseDir}/scripts/publish.mjs --title "<title>" --body "<body>" --approve --resume
```

验收：

- JSON `status` 属于：`published` / `reviewing` / `submitted_unverified`
- 若 `published/reviewing`：必须带 `MEDIA:...`
- 若 `submitted_unverified`：不得宣称成功，必须进入核验

### Step 5) 发布后核验（必须）

动作：

```bash
node {baseDir}/scripts/verify.mjs --title "<title>"
```

验收：

- JSON `found=true` 且 `screenshot` 为 `MEDIA:...`
- `found=false`：输出失败，并提供列表页证据（`MEDIA` 或 `snapshot`）

## 回退：只用 browser 工具（仅当无法执行脚本）

固定用 `profile="openclaw"`，只允许访问：

- 发布页：https://mp.toutiao.com/profile_v4/graphic/publish?from=toutiao_pc
- 管理页（核验用）：优先从侧边栏进入“内容管理/作品管理”，再按标题搜索并截图取证
