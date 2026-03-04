---
name: openclaw-skill-rules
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