# OpenClaw 自启与保活：备份→测试→稳定化计划（Windows + WSL2）

## 0. 目标
- 在不影响 Docker Desktop 的前提下，让 OpenClaw 面板入口 **http://127.0.0.1:18789/** 可在 Windows 重启/登录后自动拉起，并在空闲时不掉线。
- 在执行任何“自启/保活脚本测试”之前，先把当前“已可用状态”做成可回滚的备份点，保证随时恢复。
- 验收必须用内置浏览器（自动化浏览器）直接访问 **http://127.0.0.1:18789/**，并保存截图作为验收证据。
- 备份优先级：优先保证“OpenClaw 可运行 + 可恢复进化状态”；Ubuntu 本身不是目标，但若体积可接受，采用“一体备份”提高确定性。
- 本次执行要求：采用 **档位 B** 的最高标准作为强制备份点，并同时包含档位 A 的 OpenClaw 状态快照（双保险）。

## 1. 约束与边界
- 不改 OpenClaw 源码，不做远程/云操作，仅本机 Windows + WSL2 Ubuntu。
- 不动项：绝不卸载/注销 `docker-desktop`、`docker-desktop-data`。
- 所有风险操作先备份、再最小化变更、再验收；任何变更追加写入《openclaw日志.md》。

## 2. 备份点（在测试脚本前必须完成，围绕 OpenClaw 可运行状态）

### 2.1 只读确认（备份前核对）
- `wsl -l -v`：确认 Ubuntu-24.04 存在且 docker-desktop* 不动
- `curl.exe -I http://127.0.0.1:18789/`：确认当前入口可用（200）
- `wsl -d Ubuntu-24.04 -- openclaw gateway status --no-probe`：记录当前服务状态
 - `wsl -d Ubuntu-24.04 -- openclaw --version`：记录版本
 - `wsl -d Ubuntu-24.04 -- openclaw doctor`：记录自检结果（如有告警需写入日志并评估是否允许进入备份）

### 2.2 先看体积再决定（只读评估）
目标：你要的是“能恢复 OpenClaw 进化状态”的备份；因此先评估体积，决定做哪一档备份。

- OpenClaw 状态目录体积（WSL 内，只读）：
  - `wsl -d Ubuntu-24.04 -- du -sh $HOME/.openclaw`
- Ubuntu 发行版整体体积（Windows 侧，近似，只读）：
  - `wsl -l -v`（记录当前状态）
  - 后续以导出 tar 的实际大小为准（见 2.4）

档位定义（用于“体积评估”和“回滚选择”）：
- **档位 A（通常最小）**：OpenClaw 状态 + Windows 侧自启脚本/任务定义（恢复“OpenClaw 进化状态”）
- **档位 B（更稳，体积更大）**：额外导出 Ubuntu-24.04 发行版（等价“OpenClaw 可运行环境 + 状态”一体）
- **档位 C（最完整，体积最大）**：Windows 级别系统镜像/还原点（仅作为手动兜底建议，不在自动化脚本里做）

### 2.3 档位 A：OpenClaw 进化状态快照（推荐默认）
这档备份关注“OpenClaw 能跑 + 能恢复状态”，不强调 Ubuntu 本身。

备份内容（组成一个 OpenClawSnapshot 目录）：
- `openclaw_state.<timestamp>.tar.gz`：WSL 内 `$HOME/.openclaw` 全量
- `tasks.<timestamp>.zip`：导出的任务计划 XML（OC_KEEP/OC_GW 或 OpenClaw Gateway）
- `scripts.<timestamp>.zip`：本项目目录下自启/保活脚本（.cmd/.ps1）
- `env.<timestamp>.txt`：关键版本与状态文本（openclaw 版本、wsl 状态、gateway status）

### 2.4 档位 B：一体备份（OpenClaw + Ubuntu 运行环境）
如果你评估“状态备份不够稳”，就做这一档：把 Ubuntu-24.04 导出为 tar。

- 一致性冻结（社区常见坑点规避）：
  - 先做 2.1 的“入口可用”留证，再只终止目标发行版：`wsl -t Ubuntu-24.04`
  - 立刻导出：`wsl --export Ubuntu-24.04 ...`
  - 导出完成后再启动并复验：`openclaw gateway start` + `curl.exe -I http://127.0.0.1:18789/`

- 备份 Ubuntu-24.04（只备份 Ubuntu，不触碰 docker-desktop*）：
  - `wsl --export Ubuntu-24.04 E:\\VScodePY\\Agent\\backup\\wsl\\Ubuntu-24.04.<timestamp>.tar`
- 体积验收：
  - 记录该 tar 文件大小（用于判断是否需要额外做档位 C 的人工兜底）

可移植性说明（关键结论）
- 该 tar 是 **WSL 发行版导出**（rootfs + WSL 元数据语义），最稳的恢复方式是：
  - 在另一台 **Windows + WSL2** 机器上，用 `wsl --import` 恢复为一个新的 WSL 发行版
- 它不等价于“任何装了 Ubuntu 的机器都能直接恢复成同样系统”：
  - 在原生 Ubuntu 上只能把 tar 当作文件系统备份去解压/容器化/chroot，不能像 WSL 一样一键“注册成发行版”
- 如果目标是“跨机器恢复 OpenClaw 可运行状态”，推荐策略是：
  - 档位 A 的 `openclaw_state`（恢复进化状态） + 官方脚本/全局安装（恢复运行环境）
  - 这样在任意 Ubuntu（或 WSL Ubuntu）上都可复现，且体积通常显著更小

### 2.5 任务计划与脚本备份（档位 A/B 都必须做）
- 导出/记录现有 OpenClaw 相关任务（只读清单 + 导出 XML）：
  - PowerShell：`Get-ScheduledTask | ? { $_.TaskName -like '*OpenClaw*' -or $_.TaskName -like 'OC_*' }`
  - 对每个任务：`Export-ScheduledTask -TaskName <name> -TaskPath <path> > <xml>`
- 备份当前脚本文件：
  - `E:\VScodePY\Agent\oc_keepalive.cmd`
  - `E:\VScodePY\Agent\oc_gateway_start.cmd`
  - `E:\VScodePY\Agent\create_openclaw_autostart_tasks.ps1`
  - `E:\VScodePY\Agent\remove_openclaw_autostart_tasks.ps1`

### 2.6 回滚方案（写入日志，确保可执行）
- 回滚到档位 A（推荐的“恢复进化状态”）：
  - 停止 gateway
  - 将 `$HOME/.openclaw` 重命名为 `.openclaw.bad.<timestamp>`
  - 解压 `openclaw_state.<timestamp>.tar.gz` 回 `$HOME`
  - 还原任务计划 XML 与脚本
- 回滚到档位 B（发行版级一体回滚）：
  - `wsl --unregister Ubuntu-24.04`（仅 Ubuntu，绝不动 docker-desktop*）
  - `wsl --import Ubuntu-24.04 <installDir> Ubuntu-24.04.<timestamp>.tar`
  - 验收 `openclaw --version` + `curl.exe -I http://127.0.0.1:18789/`
- 档位 C（Windows 系统镜像）：
  - 仅给出人工操作建议与验收点；是否执行由你决定（体积通常最大）

## 3. 自启与保活稳定化（在备份完成后执行）

### 3.1 统一用“任务计划（可靠）+ 延迟（避开开机抖动）”
- 创建两个任务（放到 `\\OpenClaw\\` 任务路径，便于管理）：
  - **OC_KEEP**：ONLOGON 立即运行，执行 `oc_keepalive.cmd`（让 Ubuntu 不自动 Stopped）
  - **OC_GW**：ONLOGON 延迟 30 秒运行，执行 `oc_gateway_start.cmd`（拉起 gateway）
- 任务策略：
  - RunLevel=Highest
  - StartWhenAvailable=true
  - 失败重试：每 1 分钟重试 3 次（仅对 OC_GW）

### 3.2 脚本测试（不重启也能验证）
- 先 `wsl -t Ubuntu-24.04` 模拟“WSL 被停掉”
- 手动运行任务：
  - `Start-ScheduledTask` 运行 OC_KEEP
  - `Start-ScheduledTask` 运行 OC_GW
- 验收：
  - `wsl -l -v`：Ubuntu-24.04 = Running
  - `wsl -d Ubuntu-24.04 -- ss -ltnp`：18789 LISTEN
  - `curl.exe -I http://127.0.0.1:18789/`：200

## 4. 浏览器验收（必须做，且保存证据）
- 使用内置浏览器自动化访问 **http://127.0.0.1:18789/**：
  - 打开页面
  - 等待加载
  - 截图保存到项目目录（例如 `E:\VScodePY\Agent\backup\openclaw\verify_<timestamp>.png`）
- 若出现连接拒绝：
  - 先执行 `openclaw gateway restart` + 等待 20 秒
  - 再次用浏览器访问并截图

## 5. “并发症”处置策略（长期稳定性）
- 现象：服务显示 running 但端口短时间不监听、或间歇 SIGTERM
- 策略：用“保活 + 延迟启动 + 重启兜底”三段式降低波动；如仍偶发，再增加任务失败重试/延迟到 60 秒。

## 6. 文档与规则更新（执行完成后落地）
- 更新《openclaw日志.md》：
  - 写入备份文件名、任务计划名称/路径、验收截图文件名、回滚指令
- 更新《claw_run.txt》：
  - 固化“重启后验收三步法”与“任务计划一键安装/卸载”入口
- 更新《.trae/rules/claw_rule.md》：
  - 明确：任何试验前必须做 2.2/2.3 备份；验收口径固定 127.0.0.1:18789
