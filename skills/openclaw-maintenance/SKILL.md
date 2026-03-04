# openclaw-maintenance（本机维护手册技能）

用途
- 把 OpenClaw 在 Windows（WSL2）上的安装、验收、自启、排障、升级与卸载/重装整理成“可复制粘贴”的操作手册，避免频繁崩溃后无法修复。

适用范围
- 仅本机：Windows + WSL2 Ubuntu-24.04。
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

============================================================
标准流程（只读优先）
============================================================

1) 只读预检

```powershell
wsl -l -v
```

2) 启动与状态

```powershell
wsl -d Ubuntu-24.04 -- openclaw gateway start
```

```powershell
wsl -d Ubuntu-24.04 -- openclaw gateway status --no-probe
```

3) 端到端验收（WSL + Windows）

```powershell
wsl -d Ubuntu-24.04 -- curl -I --max-time 3 http://127.0.0.1:18789/
```

```powershell
curl.exe -I http://127.0.0.1:18789/
```

4) 只读排障（先看日志）

```powershell
wsl -d Ubuntu-24.04 -- journalctl --user -u openclaw-gateway.service -n 160 --no-pager
```

============================================================
稳定自启（仅方案 A：ONLOGON）
============================================================

1) WSL 侧一次性加固（linger + enable）

```powershell
wsl -d Ubuntu-24.04 -- loginctl enable-linger administrator
```

```powershell
wsl -d Ubuntu-24.04 -- systemctl --user enable openclaw-gateway.service
```

2) Windows 侧自启（登录触发，优先任务计划）
- 说明：WSL 可能在空闲时自动 Stopped，导致 gateway 也掉线；自启建议同时包含“保活 + 拉起 gateway”。
- 一键安装脚本（需要用管理员 PowerShell 执行一次）：
  - `E:\VScodePY\Agent\create_openclaw_autostart_tasks.ps1`

验收：

```powershell
wsl -l -v
```

```powershell
curl.exe -I http://127.0.0.1:18789/
```

============================================================
红海/系统代理影响判断（浏览器打不开时）
============================================================

- 如果 `curl.exe -I http://127.0.0.1:18789/` 成功但浏览器失败：优先让 `localhost`、`127.0.0.1` 绕过代理。

============================================================
升级/修复（最小化变更）
============================================================

```powershell
wsl -d Ubuntu-24.04 -- openclaw doctor
```

```powershell
wsl -d Ubuntu-24.04 -- openclaw gateway install --force
```

============================================================
卸载/重装（不影响 Docker Desktop）
============================================================

```powershell
wsl -d Ubuntu-24.04 -- openclaw uninstall --all --yes --non-interactive
```
