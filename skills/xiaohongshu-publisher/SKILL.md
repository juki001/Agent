---
name: xiaohongshu-publisher
description: 发布小红书图文笔记（不追问图片），发布后在“笔记管理”自检并输出证据。
version: "1.3"
---

# 小红书图文发布（OpenClaw 自动化）

把 AI 当成新来的实习生：你要它“稳定发小红书”，就必须把每一步写成可执行的动作，并要求它在关键节点做自检。

## 触发条件（必须匹配其一）

当用户表达以下意图时运行本 Skill：

- “发到小红书 / 发布笔记 / 发图文 / 发布这段内容到小红书”
- “用 xiaohongshu-publisher 发布 / xiaohongshu-publisher / 小红书发布器”
- 或用户给出标题/正文/图片并要求代发

## 安全与权限（必须遵守）

- 绝不绕过验证码/风控；出现验证码/短信/扫码/人机验证，停止自动化并让用户在专用浏览器中手动完成。
- 门控：只有当用户**最新一条消息**包含精确短语 `批准发布`，才允许进入“发送流程”（执行 `--approve` 并点击任何“发布/确认发布”按钮）。
- 每次导航/切换页面后，所有 ref 都可能失效；必须重新 snapshot 后再操作。
- 发布后必须做“列表自检”，不能只靠一闪而过的 toast。
- 严禁“口头成功”：除非已完成“笔记管理列表自检 + 截图证据”，否则不得输出“已发布/发布成功/已在小红书发布”等结论。

## 必要前提（一次性准备）

- 已启用浏览器控制（`browser.enabled=true`）。
- 已在 **OpenClaw 专用浏览器**（`profile="openclaw"`）登录小红书创作服务平台，并保持登录态。
- 推荐环境（社区经验）：Windows 建议在 WSL2 跑 OpenClaw，文件上传路径更稳定；纯 Windows 路径在某些版本可能出现 `\\tmp\\openclaw\\uploads` 这类根目录判定问题，导致上传受限。

内容与格式参考：

- [format.md](file:///e:/VScodePY/Agent/skills/xiaohongshu-publisher/references/format.md)

## 脚本（可选，用于把流程变成“可重复的命令”）

OpenClaw 的 Skill 本质是“说明书 + 工具调用”，单独 `SKILL.md` 就已经能让机器人执行。但当页面 ref 抖动、需要更强的可复现性时，可以用本目录的脚本把关键步骤固化为命令。

准备草稿（不点发布，默认操作：上传图文）：

```bash
node {baseDir}/scripts/publish.mjs --op "上传图文" --body "我是火花，小红书我来了"
```

真正提交发布（会点击“发布”）：

```bash
node {baseDir}/scripts/publish.mjs --op "上传图文" --body "我是火花，小红书我来了" --approve
```

发布后核验（只认“笔记管理”列表证据）：

```bash
node {baseDir}/scripts/verify.mjs --title "我是火花，小红书我来了"
```

Agent Browser 执行发布（推荐：复用 OpenClaw 专用浏览器登录态）：

```bash
node {baseDir}/scripts/publish.ab.mjs --op "上传图文" --body "我是火花，小红书我来了" --approve
```

OpenClaw browser 执行发布（支持“封面+翻页正文”新格式）：

```bash
node {baseDir}/scripts/publish.mjs --body "我是火花，小红书我来了" --approve
```

## 输入契约（发布前必须收齐）

- `operation`（可选）：操作名字，决定要发哪种类型。默认 `上传图文`。
  - 操作名字注册表：[publish-operations.md](file:///e:/VScodePY/Agent/docs/publish-operations.md)
- `body`：正文（可包含话题，如 `#大模型`）。这是唯一必填项。
- `title`（可选）：标题（建议 8–20 字）。若用户未提供，自动用 `body` 的前 20 个字作为标题。
- `images`（可选，1–18 张）：
  - 若用户不提供图片：直接走 **文字配图模式**（平台内生成图片，不依赖本地上传），不得因此向用户追问图片。
  - 若用户提供图片：走 **本地上传模式**（要求文件位于 OpenClaw uploads 目录内）。

## 输出格式（固定）

最终回复必须包含：

- `发布状态`：成功 / 审核中 / 失败（含失败步骤）
- `标题`：最终发布标题（若自动生成也要输出）
- `自检结果`：必须来自“笔记管理”页的证据（标题匹配 + 状态 + 时间）
- `截图`：至少 1 张（笔记管理页，能看到该条目或“没有找到相关笔记”）
- `执行证据`：必须来自工具输出（两种方式二选一）
  - 脚本方式：原样粘贴 `publish.mjs` 与 `verify.mjs` 的 JSON 输出（不得改写/概述）
  - 非脚本方式：给出“笔记管理”页 snapshot 关键文本 + `MEDIA:` 截图路径
- `复盘`：如果失败，给出下一步可重试的最短命令序列

禁止输出（硬规则）：

- 未提供证据时禁止输出：已发布 / 发布成功 / 已在小红书发布
- 禁止编造证据：不允许编造截图路径（例如 `memory/...png`）、编造 `MEDIA:`、编造“已确认成功”

## 主流程（AI 必须按顺序执行，不得跳步，不得改词）

本流程一共 7 步。每一步都定义了：

- `动作`：必须执行的工具调用/命令
- `验收`：如何判断这一步真的完成（必须从工具输出或 snapshot 里取证）
- `失败跳转`：验收不通过时回到哪一步重来
- `重试上限`：超过次数立即停止并输出失败（避免死循环）

### Step 0) 计算输入（必须）

- `body` 必填
- `title` 若缺失：取 `body` 前 20 字

验收：

- `body.trim().length > 0`
- `title.trim().length > 0`

失败跳转：无（缺必填直接失败）

重试上限：0

### Step 1) 环境预检（必须）

动作（优先走脚本，脚本内部会调用 OpenClaw browser）：

```bash
openclaw gateway status
openclaw browser status --browser-profile openclaw
```

验收：

- `gateway status` 显示 Listening 且 probe ok
- `browser status` 显示 `running: true`

禁止事项（防止重启循环）：

- 不允许在本任务里反复执行 `openclaw gateway restart`。最多 1 次；仍失败必须停止并输出排障建议。
- 如果工具报错包含 `profile: chrome` 或 `no tab connected`：说明走了默认扩展链路，必须改为固定 `profile="openclaw"` 再试；必要时执行 `openclaw config set browser.defaultProfile openclaw` 并重启网关后再开始新会话。

失败跳转：Step 1

重试上限：1（仍失败就停止，让用户排障）

### Step 2) 清理潜在弹窗页（必须）

动作：

```bash
node {baseDir}/scripts/publish.mjs --body "<body>" --title "<title>" --debug
```

验收：

- 看到 JSON 输出（合法 JSON）
- JSON 至少包含 `status` 字段
- 不允许出现 `data:image/png;base64,...`，只接受 `MEDIA:...` 或 null

失败跳转：Step 2

重试上限：1

### Step 3) 生成草稿（不点发布）

前提：当前会话具备执行本机命令的能力（`exec` 可用，且 node 可用）。

动作（必须用脚本，不得改用“点上传图片/打开资源管理器”）：

```bash
node {baseDir}/scripts/publish.mjs --body "<body>" --title "<title>"
```

验收（必须同时满足）：

- JSON `status` 必须等于 `draft_ready`
- JSON `title` 必须等于最终标题（Step 0 计算结果）
- JSON `screenshot` 必须存在且形如 `MEDIA:...`
- 草稿页必须能在 snapshot 中看见一个按钮，文字为 `发布`（按钮或可点击元素均可）

失败跳转：Step 3

重试上限：2（ref 抖动时多给一次机会）

输出（在对话里必须输出，给人类验收）：

- `草稿标题`：<title>
- `草稿正文前 200 字`：<body.slice(0,200)>
- `草稿截图`：<MEDIA:...>
- `门控提示`：明确提示“如需发布，请回复 `批准发布`，我将继续完成发布与自检”

### Step 4) 口令门控（等待）

动作：停止并等待用户输入 `批准发布`。

验收：

- 用户最新一条消息包含精确短语 `批准发布`

失败跳转：Step 4

重试上限：无限（直到用户发口令）

### Step 5) 点击发布（高风险动作）

动作（必须用脚本，不得直接在回复里说“已发布”）：

```bash
node {baseDir}/scripts/publish.mjs --body "<body>" --title "<title>" --approve --resume
```

验收（必须同时满足其一）：

- JSON `status` 属于：`published` / `reviewing` / `submitted_unverified`
- 若返回 `published` 或 `reviewing`：必须带 `screenshot`，且形如 `MEDIA:...`
- 若返回 `submitted_unverified`：不得宣称成功，必须进入 Step 6

失败跳转：

- `publish.mjs` 报错：回 Step 3（重新生成草稿）
- `status=submitted_unverified`：跳 Step 6（做核验）

重试上限：1（发布动作不可无限重试）

### Step 6) 发布后核验（必须，防止误报）

动作：

```bash
node {baseDir}/scripts/verify.mjs --title "<title>"
```

验收（必须从 JSON 与 snapshot 取证）：

- JSON `found=true` 时：
  - JSON `status` 必须是：`已发布` / `审核中` / `未通过`
  - JSON `screenshot` 必须是 `MEDIA:...`
- JSON `found=false` 时：
  - 必须输出 `发布状态=失败`
  - 必须输出 `笔记管理`页截图（`MEDIA:...`），且截图中能看到：搜索框或“没有找到相关笔记”

失败跳转：Step 6

重试上限：3（发布落库有延迟，允许多等几次；超过就停止）

### Step 7) 最终输出（固定格式，严格字段）

动作：把 Step 5/6 的证据组装成最终回复。

验收：

- 输出必须包含：`发布状态`、`标题`、`自检结果`、`截图`、`复盘`
- `截图` 字段只允许出现 `MEDIA:...`，禁止 base64

失败跳转：无

重试上限：0

## 回退：只用 browser 工具（仅当无法执行脚本）

使用 `browser` 工具，固定 `profile="openclaw"`。

1. 打开发布页（如果已在该站点则可跳过）：
   - `https://creator.xiaohongshu.com/publish/publish?from=menu&target=image`
2. `snapshot(interactive=true, compact=true, depth=8)`：
   - 若出现 “手机号/验证码/登录/扫码”等登录控件：停止，提示用户在该专用浏览器中完成登录；用户说“已登录”后再继续。
3. `wait(load="load")`

后续按本 Skill 的“文字配图模式”执行，且发布后必须去“笔记管理”搜索标题并输出证据。优先 `screenshot()` 拿 `MEDIA:...`；若网关超时导致 screenshot 失败，至少输出一段 `snapshot` 关键文本作为证据，并明确标注“截图失败（网关超时）”。

## 常见故障与社区经验（写死在流程里）

- click 经常失败：小红书后台很多可点击元素不是 button/link，而是 `div` 容器；出现 click 失败时，用 `evaluate(el.click())`。
- ref 不稳定：任何 “not found / not visible / strict mode violation” 都先重新 snapshot 再操作。
- 网关超时：先改用 `snapshot` 获取结构，再做更小粒度动作；必要时减少 full-page screenshot 频率。
- 上传目录问题（Windows 常见）：若出现 `\\tmp\\openclaw\\uploads` 这类根目录判定导致无法上传，优先走文字配图模式或迁移到 WSL2。

## 触发示例（给 AI 的执行指令）

用户：把“我是火花，我来了”发到小红书。

AI 按本 Skill 执行：

1) 预检登录态 → 2) 走文字配图模式生成卡片 → 3) 填标题正文 → 4) 输出摘要并等待 `批准发布` → 5) 发布 → 6) 去笔记管理自检并截图 → 7) 输出结果。

用户：只发一句“我是火花，小红书我来了”，没有提供标题和图片。

AI 必须：

- 自动用正文前 20 字生成标题
- 直接走文字配图模式发布
