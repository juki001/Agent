---
name: openclaw-skill-rules
version: 1.0.0
description: 将 OpenClaw Skill 的“可验收/可回滚/防幻觉”要求固化成 Trae 项目技能点，便于后续复用。
---

# OpenClaw 技能开发规范（Trae 复用版）

本文件用于“复制到项目技能/项目规则里”，让后续开发任何 OpenClaw 业务技能都复用同一套思路：可触发、可执行、可验收、可回滚、可排障。

## 目标（必须同时满足）

- **稳定执行**：ref 抖动/加载慢/页面改版时仍能自恢复或明确失败点
- **口令门控**：不可逆动作必须等用户口令
- **证据优先**：不允许“口头成功”，必须输出可复验的证据
- **失败可恢复**：每一步都定义失败跳转与重试上限，避免死循环
- **可回滚部署**：先落项目目录验收，后复制到 OpenClaw workspace

## 目录与产物（强制）

- 业务技能目录：`E:\VScodePY\Agent\skills\<slug>\`
- 必须文件：`SKILL.md`
- 建议文件：
  - `README.md`（给人类：怎么触发、怎么验收、怎么排障）
  - `scripts/`（可选：把关键链路固化为可复现命令，优先输出 JSON + MEDIA 证据）
  - `scripts/deploy-to-workspace.ps1`（一键复制到 `C:\Users\Administrator\.openclaw\workspace\skills\<slug>\`）
  - `scripts/patch-workspace-user.ps1`（可选：把“证据/门控/反幻觉”规则写入 workspace `USER.md`）

## SKILL.md 必须包含的结构（按顺序）

1) **触发条件**
- 写清楚用户说什么会触发
- 写清楚什么情况不触发（例如：未登录、缺少密钥、未开启 browser）

2) **安全与权限（门控）**
- 列出高风险动作（发布、删除、付款、发消息、写外部系统）
- 门控口令必须精确匹配（例如：`批准发布` / `批准执行`）
- 遇到验证码/风控/权限弹窗：必须停止并要求用户手动完成

3) **必要前提（一次性准备）**
- 登录态、配置项、环境依赖
- 只读预检命令（例如 `openclaw gateway status`、`openclaw browser status`）

4) **输入契约**
- 每个字段：校验规则 + 缺失时默认怎么做
- “可选字段”不得阻塞执行：必须定义兜底

5) **输出格式（固定字段）**
- 必须有：状态、关键产物、证据、复盘（最短重试步骤）
- 证据必须来自工具输出：只接受 `MEDIA:...` 或可复验列表记录
- 禁止：`data:image/...;base64,...` 这类伪造截图

6) **主流程（结构化步骤）**
- 必须编号 Step 0..N
- 每步必须写清 5 件事：
  - **动作**：调用什么工具/命令
  - **验收**：如何判断完成（从 snapshot/JSON/日志取证）
  - **关键控件**：控件类型（button/textbox/tab）与文字（例如按钮文本必须是“发布”）
  - **失败跳转**：验收不通过回到哪一步
  - **重试上限**：每步可不同（发布/删除通常 1 次；列表核验可多次）

7) **自检（必须）**
- 不允许只看 toast
- 必须定义“可重复验证路径”（例如：进入管理列表按标题搜索 + 截图）

8) **故障与回退**
- ref 失效：先 snapshot 再操作
- 网关超时：缩小截图范围/减少 full-page/使用 snapshot 取证
- 上传受限：优先降级到不需要上传的模式；需要上传则用 `openclaw browser upload`，禁止依赖系统文件选择器默认目录

9) **触发示例**
- 给 1–2 条对话示例，包含门控口令与自检输出

## 反幻觉与证据纪律（硬规则）

- 未完成“自检 + 证据截图/记录”前，禁止输出：已发布 / 发布成功 / 已发送 / 已删除 / 已付款
- 任何截图只接受 OpenClaw 工具返回的 `MEDIA:...`
- 所有 ref 只在同一次 snapshot 中有效；导航/切页后必须重新 snapshot

## 脚本优先策略（推荐）

- 能脚本化的步骤优先脚本化：脚本输出 JSON（机器可判定）+ `MEDIA:...`（人类可验收）
- SKILL.md 主流程优先调用脚本；脚本失败才回退到 browser 手工流程

## 简化给 OpenClaw 调用（推荐）

- 让模型少“临场发挥”：把高风险/易误触链路固化为脚本或固定工具调用。
- 强制证据闭环：成功声明必须绑定工具证据（脚本 JSON / `MEDIA:` / 列表记录），缺任一项就只能输出“未验证/未执行”。
- 斜杠命令直派发（可选）：对极易口头成功的操作，优先做成斜杠命令，并在前置元数据使用 `command-dispatch: tool` 绕过模型；仅当目标工具支持接收 `{ command, commandName, skillName }` 形态参数时采用，否则脚本化更稳。

## 提升“自然语言命中率”（关键机制 + 可调旋钮）

OpenClaw 的技能选择不是规则引擎：它会把 **eligible skills 列表**注入系统提示词，让模型自行决定是否读取某个 `SKILL.md` 并执行。

因此命中率主要取决于以下三点（从高到低）：

- **候选数量**：候选越少，模型越不容易选错/干脆不选。优先用 agent 级 allowlist 缩小候选：
  - 配置 `agents.list[].skills`（或 defaults 继承）只允许当前 agent 暴露少数技能（省 token + 提升命中）。
- **Skill 元信息可联想性**：`name/description` 必须贴近用户话术，避免抽象描述。把你真实的自然语言触发语句写进 description（短句即可）。
- **提示词预算**：skills 列表有长度上限；超出会被截断，导致“技能明明在工作区但模型看不见”。必要时调整：
  - `skills.limits.maxSkillsInPrompt`
  - `skills.limits.maxSkillsPromptChars`

排障建议：

- 用 `/export-session` 导出当轮系统提示词，确认模型看到的 `<available_skills>` 里是否包含该 skill。
- 用 `openclaw skills list --eligible` 确认该 skill 在 CLI 层面符合条件；若聊天侧仍看不见，多半是会话快照未刷新（`/reset`）。

## 模型选择（源码实锤）

OpenClaw 不会因为某个 `SKILL.md` “推荐模型”而自动切模型。`SKILL.md` 里的建议只对人类操作/会话指令有意义，不会被运行时当作路由规则执行。

实际生效的模型来源只有三类（从高到低）：

- **会话覆盖**：聊天里 `/model <provider/model>`，或把它写在同一条消息开头（例如 `/model dashscope/qwen... 用 xiaohongshu-publisher ...`），会写入 session 并影响后续运行。
- **agent 配置**：`agents.defaults.model.primary` / `agents.list[].model` 等配置决定默认 provider/model。
- **fallback**：当指定模型不可用/冷却/鉴权失败，会按 fallbacks 自动回退。

因此，要把“发小红书”稳定交给千问，推荐两种落地方式：

- **方式 A（最简单）**：在发布消息开头加 `/model dashscope/qwen...`，同一条消息继续写发布指令。
- **方式 B（更稳可控）**：单独建一个 `xhs` agent，把它的默认模型固定为 dashscope/qwen，并用会话绑定/路由把小红书任务交给该 agent。

## 部署与验收流程（标准化）

1) 在项目目录实现与本地验收：`E:\VScodePY\Agent\skills\<slug>\`
2) 用真实数据跑通：成功可自证、失败可复盘、能恢复
3) 复制进工作区：`C:\Users\Administrator\.openclaw\workspace\skills\<slug>\`
4) 在聊天里 `/reset` 或新会话刷新技能快照
5) 用“自检标准”验收：必须给出证据（MEDIA/列表记录）

## 技能不可见/不生效排障 SOP（只读优先）

- 校验 CLI 真命令（防止机器人编造）：
  - `openclaw --help`
  - `openclaw skills --help`
- 校验技能是否被 CLI 看见：
  - `openclaw skills info <skill-name>`
  - `openclaw skills list --eligible`
- 校验工作区是否存在 `SKILL.md`：
  - `Test-Path "C:\Users\Administrator\.openclaw\workspace\skills\<slug>\SKILL.md"`
- 聊天侧刷新：
  - `/reset` 或新会话
  - 必要时重启网关后再开新会话（以 `openclaw gateway status` 为准）

## Browser 工具超时/1006 排障 SOP（强制落地）

现象：

- 日志出现：`Can't reach the OpenClaw browser control service (timed out after 20000ms)` 或 `gateway closed (1006 ...)`
- 或出现：`Chrome extension relay: no tab connected (profile: chrome)`（说明走了默认 `chrome` 扩展转发链路）

事实：

- `20000ms` 通常是浏览器工具链路的默认 RPC 预算（不是页面加载真的只给 20s），重试同一个 browser tool 往往只会更快进入失败循环。
- OpenClaw 2026 默认 `browser.defaultProfile=chrome`；如果没有安装/启用扩展或扩展没连上，就会表现为 20s 超时或 “no tab connected”。

处置（按顺序，最多 2 轮）：

1) 只读健康检查：
   - `openclaw gateway status --deep`（必须 `RPC probe: ok`）
   - `openclaw browser status --browser-profile openclaw`（必须 `running: true`）
   - 若日志显示 `profile: chrome`：优先把“工具调用/脚本调用”明确固定到 `profile=openclaw`；或设置 `openclaw config set browser.defaultProfile openclaw` 后重启网关。
2) 软恢复（不动端口）：
   - `openclaw browser stop --browser-profile openclaw`
   - `openclaw browser start --browser-profile openclaw --timeout 120000`
3) 硬恢复（动服务）：
   - `openclaw gateway stop`
   - `openclaw gateway start`
4) 证据采集（用于定位根因）：
   - `openclaw logs --follow --plain`（观察是否有 browser/tool 相关错误持续刷屏）
   - `openclaw status --all`（提 issue 或回溯配置时用）

技能编排策略（减少触发概率）：

- 优先 `snapshot --interactive` 再精确 `click/type`，减少 `screenshot` 频率（只留在“草稿就绪/核验”节点）
- 每次导航/切页后必须重新 snapshot，禁止复用旧 ref
- browser 动作必须带足够 timeout（脚本用 `--timeout 90000+`；工具参数用 `timeoutMs=90000+`）

## 避免“重启循环”（必须）

硬规则：

- 同一会话内，最多执行 1 次 `openclaw gateway restart`（或 stop+start 等价动作）。第二次起必须停止并输出失败原因与下一步人工修复建议。
- 若 `openclaw gateway status --deep` 显示 `Gateway service missing` / `schtasks create failed: 拒绝访问` / `Port ... already in use`：
  - 禁止继续重启循环；必须改为“修复网关服务/结束占端口进程”的处置路径。

## “命令仍在运行”处置（防止卡死占坑）

现象：

- 飞书/控制台提示：`Command still running (session ..., pid ...)`

处置：

1) 优先拉取日志确认是否卡在 browser/tool：
   - `process log <pid>`（或对应平台的 process 工具 log/poll）
2) 仍无进展且已超出该步骤重试上限：
   - `process kill <pid>`
   - 执行上面的 Browser 工具超时 SOP（至少做一次软恢复）
3) 恢复后必须从“最近一个可验收步骤”重来（不要从中间乱跳），并在输出里说明回退点与原因。
