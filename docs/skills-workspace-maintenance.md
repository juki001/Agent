# 技能维护与部署到 OpenClaw workspace（Windows）

目标：把技能源码稳定地维护在本项目里（例如 `E:\VScodePY\Agent\skills\...`），再一键同步到 OpenClaw 的运行目录 `C:\Users\Administrator\.openclaw\workspace\skills\...`，避免后期忘记“到底改哪、怎么生效”。

## 背景：为什么不要直接改 workspace

OpenClaw 的 workspace 默认在：

- `C:\Users\Administrator\.openclaw\workspace`

在 Trae/IDE 环境里，出于安全与可控性考虑，通常会限制对“工作目录之外”的文件做直接写入/删除（比如 `C:\Users\Administrator\.openclaw\...`）。表现为：

- 读通常没问题
- 写/删可能报 Access denied / restricted

因此推荐的长期维护方式是：

1) 在本项目工作区修改技能源码（可版本化、可回滚）
2) 用脚本把变更“复制部署”到 OpenClaw workspace（由本机 PowerShell/CLI 权限执行复制）
3) 在 OpenClaw 会话里 `/reset` 或新开会话让技能快照刷新

## 推荐目录结构

- 项目内源码（维护入口）：
  - `E:\VScodePY\Agent\skills\<skill>\...`
- OpenClaw 运行时技能（执行入口）：
  - `C:\Users\Administrator\.openclaw\workspace\skills\<skill>\...`

说明：执行时 OpenClaw 只会读取 workspace 下的技能，所以“项目内改完不部署”不会生效。

## 标准工作流（最少步骤）

以小红书技能为例：

1) 修改项目内源码：

```powershell
code E:\VScodePY\Agent\skills\xiaohongshu-publisher
```

2) 部署到 workspace（复制覆盖）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "E:\VScodePY\Agent\skills\xiaohongshu-publisher\scripts\deploy-to-workspace.ps1"
```

3) 让会话刷新技能：

- 飞书/控制台：发送 `/reset`，或新开会话

4) 验收：

- `openclaw skills list --eligible` 确认技能仍为 ready
- 跑一条最短可复现命令（优先 dry-run）

## 一键部署（推荐）

本项目提供统一入口脚本：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "E:\VScodePY\Agent\scripts\deploy-skills-to-workspace.ps1"
```

它会按顺序部署以下技能：

- `agent-browser`（可选：把页面点击/发布交给 agent-browser）
- `xiaohongshu-publisher`
- `toutiao-publisher`

部署成功后仍需要 `/reset` 刷新技能快照。

## 常见坑与对策

### 1) “我改了文件但火花还在用旧版本”

原因：只改了项目内源码，没有部署到 workspace，或会话未刷新。

对策：

- 先跑一键部署脚本
- 再 `/reset` 或新会话

### 2) “怎么给技能做版本号”

项目采用 `1.0 / 1.1 / 1.2 ... / 2.0` 这种版本递进。规则写在：

- [.trae/rules/project_rules.md](file:///e:/VScodePY/Agent/.trae/rules/project_rules.md)

### 2) “网关卡住/浏览器 20s 超时”

这属于运行时链路问题，不是“技能代码改错”就能解决。排障优先级：

1) `openclaw gateway status --deep` 必须 `RPC probe: ok`
2) `openclaw browser status --browser-profile openclaw` 必须 `running: true`
3) 再重试脚本/技能

### 3) “为什么删了 workspace 下的技能后又自己回来了”

workspace 是 OpenClaw 的运行目录，可能被其他部署脚本覆盖。推荐只删项目内源码中的技能，再部署覆盖（或在 workspace 侧只做临时验证）。
