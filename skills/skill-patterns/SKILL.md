---
name: skill-patterns
version: 1.0.0
description: 提炼 OpenClaw Skill 写作范式，用于后续批量生产可稳定执行的实用技能。
---

# Skill 写作范式（OpenClaw）

用途：把“怎么写一个能稳定执行的 Skill”固化成可复用模板。后续每新增一个业务 Skill，都按本范式生成目录与 `SKILL.md`，并在关键节点加上自检与门控，避免“能跑一次但不稳定”。

## 触发条件

当用户表达以下意图时运行本 Skill：

- “帮我写一个 skill / 做一个技能 / 批量生成技能 / 把某个流程固化成 skill”
- “给我一个可复用的 SKILL.md 模板/范式”

## 约束与原则（必须遵守）

- 把 AI 当成新来的实习生：每一步都要写成可执行动作与明确的停止条件。
- 只要涉及“不可逆/高风险动作”（发布、删除、付款、发消息、写外部系统等），必须加口令门控：
  - 只有当用户**最新一条消息**包含精确短语 `批准执行`（或业务口令，例如 `批准发布`）才允许执行高风险动作。
- 可选输入不应阻塞执行：如果某字段标注为“可选”，必须写清楚“缺失时默认怎么做”，并要求 AI 不要无意义追问。
- 必须有自检：不能只写“点一下成功了”；要定义“如何证明成功”。
- ref 不稳定是常态：任何交互失败都先重新 `snapshot` 再继续。
- 产物必须可回滚：优先把 Skill 先落到项目目录 `E:\VScodePY\Agent\skills\...`，验收后再复制进 OpenClaw 工作区。
- 禁止伪造证据：不允许编造截图路径（例如 `memory/...png`）、编造 `MEDIA:`、编造“已确认成功”。证据必须来自工具输出或可复验列表记录。

## 如何“简单化给 OpenClaw 调用”（推荐套路）

目标：让模型少发挥，让执行更像“固定程序”。

优先级从高到低：

1) **脚本化 + 证据回传（最通用）**
- 把关键链路固化为脚本（输出 JSON + `MEDIA:`），Skill 只负责拼参数并运行脚本。
- 机器人最终回复必须原样粘贴脚本 JSON（不得概述），并附 `MEDIA:` 截图或列表记录。

2) **显式调用优先（减少误触发/误选技能）**
- 如果某技能只希望被“点名调用”，就把触发描述写得非常聚焦，并考虑让它只通过斜杠命令运行（不要依赖自然语言匹配）。

3) **斜杠命令直派发（最强约束，但需要工具适配）**
- 对极易“口头成功”的链路，使用前置元数据让斜杠命令绕过模型，直接把原始参数分发给某个工具。
- 只有当“目标工具”接受 `{ command, commandName, skillName }` 这类参数时才适用；否则用 1) 的脚本化更稳。

## 如何提升“自然语言命中率”（源码结论）

OpenClaw 会把 eligible skills 列表注入系统提示词，由模型自行选择是否读取 `SKILL.md` 并执行；并不存在独立的规则匹配引擎。

因此提升命中率的可控手段（从高到低）：

1) **减少候选技能数量**
- 用 `agents.list[].skills` 做 allowlist，让模型只看到少数相关技能（减少选错/不选）。

2) **让 `description` 贴近用户话术**
- 不要写抽象“自动化平台能力”；写用户会说的短句，例如“发布小红书图文并在笔记管理自检”。

3) **避免 skills 列表被截断**
- skills prompt 有字符上限与条数上限，超了会被截断，导致“技能在工作区但模型看不到”。
- 必要时调整 `skills.limits.maxSkillsInPrompt` / `skills.limits.maxSkillsPromptChars`。

排障时，用 `/export-session` 导出当轮系统提示词，直接确认 `<available_skills>` 里是否包含目标 skill。

## 模型选择（不要误以为技能能自动切模型）

OpenClaw 不会因为 `SKILL.md` 里写了“推荐模型”就自动切换 provider/model。要强制用某个模型，必须：

- 在会话里先 `/model <provider/model>`，或把它写在同一条消息开头（后面继续跟业务指令）
- 或者给该类任务单独建 agent，并把该 agent 的默认模型固定为目标模型

## 标准目录结构（建议）

```
skills/
  <skill-slug>/
    SKILL.md
    scripts/                # 可选：命令行脚本
    references/             # 可选：流程、接口、页面结构、常见问题
    assets/                 # 可选：模板文件（例如 .md/.json/.pptx 模板）
    INSTALL.md              # 可选：依赖安装说明（如果需要 bins/env/config）
```

## 标准 SKILL.md 结构（必须包含）

每个业务 Skill 的 `SKILL.md` 至少包含以下段落，并按顺序书写：

1) **触发条件**
- 用户说什么时运行
- 哪些情况明确不运行（例如缺少登录态/缺少素材/未配置密钥）

2) **安全与权限（门控）**
- 哪些动作必须口令
- 出现验证码/风控/权限不足时如何停止

3) **必要前提（一次性准备）**
- 依赖的工具/配置/登录态
- 依赖检查命令（只读优先）

4) **输入契约（发布前必须收齐）**
- 明确列出 `title/body/images/...`
- 每个字段的校验规则与缺失时的处理策略（停止/降级/兜底）

5) **输出格式（固定）**
- 成功/失败都必须输出的字段
- 证据（截图/链接/日志片段）要求

6) **主流程（AI 必须按顺序执行）**
- 用编号步骤（0/1/2/3...）
- 每一步都写：使用哪个工具、如何判断成功、失败如何回退

7) **发布后自检（必须）**
- 不允许只靠 toast；必须定义列表/详情页等可重复验证路径

8) **常见故障与回退策略**
- ref 失效、加载慢、网关超时、上传受限、权限弹窗等

9) **触发示例**
- 给 1–2 条完整对话例子

## 可复制的“业务 Skill 模板”（直接替换占位符）

把下面模板复制到新 Skill 的 `SKILL.md`，替换 `<...>`：

```markdown
---
name: <skill-name>
version: 0.1.0
description: <一句话说明这个技能做什么>
user-invocable: true
# 需要时开启（仅对斜杠命令生效）：
# disable-model-invocation: true
# command-dispatch: tool
# command-tool: <tool-name>
# command-arg-mode: raw
---

# <技能标题>

## 触发条件
- <用户意图关键词 1>
- <用户意图关键词 2>

## 安全与权限（必须遵守）
- 高风险动作口令：只有当用户最新消息包含 `批准执行` 才能继续
- 遇到验证码/风控/权限弹窗：停止并提示用户手动处理后再继续

## 必要前提（一次性准备）
- <登录态/密钥/配置/二进制依赖>
- 只读预检命令：<列出 1-3 条>

## 输入契约（执行前必须收齐）
- <field1>: <规则>
- <field2>: <规则>

## 输出格式（固定）
- 执行状态：成功/失败（失败必须写失败点）
- 证据：<截图/链接/列表记录/日志>
- 复盘：<最短重试步骤>

## 主流程（按顺序执行）
0) 预检：<如何确认环境/登录态/权限>
1) 准备：<导航/加载/定位关键入口>
2) 执行：<核心动作>
3) 门控：输出摘要并等待 `批准执行`
4) 高风险动作：<仅在口令后执行>
5) 自检：<如何证明成功>

## 常见故障与回退
- <故障 1>：<回退 1>
- <故障 2>：<回退 2>
```

## 批量生产流程（以后每个 Skill 都按这套走）

1) 在项目目录创建：`E:\VScodePY\Agent\skills\<slug>\SKILL.md`
2) 复用本范式的模板结构，填入“输入契约/门控/自检/回退”
3) 本地验收：用真实数据跑一遍，确认“失败可恢复、成功可自证”
4) 复制进工作区：`C:\Users\Administrator\.openclaw\workspace\skills\<slug>\`
5) 新开会话或重启网关后，用 `openclaw skills info <name>` / `openclaw skills list --eligible` 检查是否可见/可用

## “机器人说找不到技能/技能不生效”排错 SOP（必须会）

现象：你在聊天里点名某个 skill，机器人却回复“工作区没有这个技能”或让你执行不存在的命令（例如 `openclaw skill install ...`）。

按顺序执行以下只读排错步骤：

1) 确认当前默认智能体与工作区路径

```powershell
openclaw agents list --json
```

1.5) 先识别“机器人是否在编造 CLI 命令”

如果机器人让你执行：

- `openclaw skill install ...`
- `openclaw skill reload ...`

先认定为“命令不属于 OpenClaw CLI”，用以下命令校验真实 CLI：

```powershell
openclaw --help
openclaw skills --help
```

正确做法：

- 安装 skill：`clawhub install <skill-slug>` 或手工复制 skill 目录到 `<workspace>\\skills\\`
- 刷新 skill：没有 `skill reload`；用 `/reset` 或新会话刷新 skills 快照，必要时重启网关

2) 确认 OpenClaw 是否能看到该技能（以 xiaohongshu-publisher 为例）

```powershell
openclaw skills info xiaohongshu-publisher
openclaw skills list --eligible
```

3) 确认工作区里是否真的存在 `SKILL.md`

```powershell
Test-Path "C:\\Users\\Administrator\\.openclaw\\workspace\\skills\\xiaohongshu-publisher\\SKILL.md"
```

4) 如果 CLI 能看到 skill，但聊天里的机器人看不到

- 原因：会话在开始时会快照可用 skills；会话中途新增/修改 skill，机器人可能还没刷新到。
- 解决：
  - 在对话里发送 `/reset`（或新开一个会话）让它重新加载 skills
  - 或重启网关后再开新会话（重启是否成功以 `openclaw gateway status` 为准）

5) 如果完全收不到更新（经常改 skills）

- 通过配置启用技能目录 watch（让 skills 变更更容易被热更新），再重启网关生效：
  - `skills.load.watch: true`
  - `skills.load.watchDebounceMs: 250`

验收标准：CLI 与聊天侧一致

- CLI：`openclaw skills info <name>` 返回 Ready
- 聊天：同一会话里机器人能正确提及该 skill，并按 `SKILL.md` 的触发条件执行
