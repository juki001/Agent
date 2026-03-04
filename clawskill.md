# OpenClaw 本机技能与维护索引

说明
- 本文件只保留“技能相关”的索引与命令模板，避免和主手册重复。
- 安装/验收/自启/排障/卸载/重装：统一以 [openclaw日志.md](file:///e:/VScodePY/Agent/openclaw%E6%97%A5%E5%BF%97.md) 为准。
- 重启后手动拉起：用 [claw_run.txt](file:///e:/VScodePY/Agent/claw_run.txt)。

============================================================
1) ClawHub（技能注册中心）最小命令模板
============================================================

Step 1 - 只读审阅（安装前必做）

```powershell
wsl -d Ubuntu-24.04 -- clawhub inspect <skill-slug> --files
```

Step 2 - 安装（会写入本地 skills 目录）

```powershell
wsl -d Ubuntu-24.04 -- clawhub install <skill-slug> --no-input
```

Step 3 - 列出已安装（只读）

```powershell
wsl -d Ubuntu-24.04 -- clawhub list
```

Step 4 - 卸载（会删除本地技能目录）

```powershell
wsl -d Ubuntu-24.04 -- clawhub uninstall <skill-slug> --yes
```

安全提示（简版）
- ClawHub 是开放注册中心：安装前先 inspect，确认没有可疑脚本/外联/自执行逻辑再装。
- 遇到 VirusTotal 风险提示：先停用并人工审阅，不要“边装边试”。

============================================================
2) 本机技能落地策略（避免限流 + 可回滚）
============================================================

策略：先安装到项目目录 `E:\VScodePY\Agent\skills\...`，验收后再复制进 OpenClaw 工作区

```powershell
wsl -d Ubuntu-24.04 -- mkdir -p $HOME/.openclaw/workspace/skills
```

```powershell
wsl -d Ubuntu-24.04 -- /bin/cp -r /mnt/e/VScodePY/Agent/skills/<slug> $HOME/.openclaw/workspace/skills/
```

验收（只读）：

```powershell
wsl -d Ubuntu-24.04 -- ls -la $HOME/.openclaw/workspace/skills
```

============================================================
3) 与维护相关的技能（建议长期保留）
============================================================

- openclaw-maintenance：维护手册技能（本项目新增，仅文档，不含脚本）
- skill-patterns：Skill 写作范式（本项目新增，用于后续批量生产技能）
- skills-troubleshooter：技能加载/触发排障（本项目新增，专治“机器人说找不到技能”）
- tavily-search：联网检索（需要 `TAVILY_API_KEY`）
- capability-evolver / proactive-agent 等：安装前务必 inspect 并做好回滚

============================================================
4) 业务自动化技能（按需启用）
============================================================

- xiaohongshu-publisher：小红书图文自动发布 + 列表自检（包含可复现脚本）
