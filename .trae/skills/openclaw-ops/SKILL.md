---
name: openclaw-ops
description: openclaw 维护
---

用途
- 把 OpenClaw 在 Windows（WSL2）上的安装、验收、自启、排障、升级与卸载/重装整理成“可复制粘贴”的操作手册，避免频繁崩溃后无法修复。

适用范围
- 仅本机：Windows。可选 WSL2 Ubuntu-24.04（更稳但需要额外安装）。
- 不影响 Docker Desktop：绝不卸载/注销 `docker-desktop`、`docker-desktop-data`。

权威来源（本项目内置）
- 主手册：[openclaw日志.md](file:///e:/VScodePY/Agent/openclaw%E6%97%A5%E5%BF%97.md)
- 重启后快速拉起：[claw_run.txt](file:///e:/VScodePY/Agent/claw_run.txt)
- 技能索引：[clawskill.md](file:///e:/VScodePY/Agent/clawskill.md)

操作前必读（官方中文）
- 实战教程：https://clawcn.net/guides/
- 快速开始：https://clawcn.net/start/getting-started.html
- 基础设施（Gateway）：https://clawcn.net/gateway/
- CLI 参考：https://clawcn.net/cli/
- 帮助：https://clawcn.net/help/
- Agent 概念：https://clawcn.net/concepts/agent.html
- 工具：https://clawcn.net/tools/
- 模型与 Provider：https://clawcn.net/providers/
- 渠道：https://clawcn.net/channels/

执行纪律（防翻车）
- 任何操作前先在上述官方文档中定位对应条目，确认命令语义与参数，再执行本技能里的步骤。
- 如官方条目与本项目文档冲突，以官方条目为准，并把差异写入《openclaw日志.md》。

---

# 快速判定：你现在是哪种运行模式

先跑：

```powershell
openclaw status --all
wsl -l -v
```

判定：

- 若 `wsl -l -v` 里没有 `Ubuntu-24.04`：说明当前是 Windows 本机模式（Gateway 依赖任务计划）。
- 若 `Gateway service` 显示 `Scheduled Task ... missing`：说明任务计划丢了或权限不足，必须修复/重装任务计划。

# Windows 本机模式修复（任务计划）

典型报错：

- `Gateway service missing`
- `openclaw gateway install failed: schtasks create failed: 拒绝访问`

修复步骤（按顺序）：

1) 以管理员身份打开 PowerShell（必须）
2) 重新安装任务计划（会写入系统）：

```powershell
openclaw gateway install --force
```

3) 启动任务（两种方式任选其一）：

```powershell
openclaw gateway start
```

或：

```powershell
schtasks /Run /TN "OpenClaw Gateway"
```

4) 验收：

```powershell
openclaw gateway status --deep
curl.exe -I http://127.0.0.1:18789/
```

若仍显示端口被占用：用 `Get-NetTCPConnection -LocalPort 18789` 找到 PID，再在管理员终端结束对应进程后重试。

# WSL2 稳定模式（可选，推荐长期使用）

当 Windows 侧任务计划经常被策略/权限干扰时，迁移到 WSL2 方案（Ubuntu + systemd + user service）更稳。按 [openclaw日志.md](file:///e:/VScodePY/Agent/openclaw%E6%97%A5%E5%BF%97.md) 的第 1/2/3 节执行。
