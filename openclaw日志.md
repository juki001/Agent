# OpenClaw（Windows + WSL2）从零安装与维护手册

说明
- 目标：以后不再“崩溃→修不动→重装”。这份文档把“安装、验收、自启、排障、升级、卸载/重装”整理成可复用手册。
- 不影响 Docker Desktop：任何 `wsl --unregister` 绝不对 `docker-desktop*` 执行；尽量不用 `wsl --shutdown`。
- 官方优先：尽量用官方命令（`openclaw gateway ...`、`openclaw uninstall`、`openclaw doctor`）而不是手工改系统文件。

参考（本项目内置的官方文档镜像）
- Windows(WSL2)：[windows.md](file:///e:/VScodePY/Agent/openclaw/openclaw-2026.2.14/docs/zh-CN/platforms/windows.md)
- gateway CLI：[gateway.md](file:///e:/VScodePY/Agent/openclaw/openclaw-2026.2.14/docs/zh-CN/cli/gateway.md)
- 卸载：[uninstall.md](file:///e:/VScodePY/Agent/openclaw/openclaw-2026.2.14/docs/zh-CN/install/uninstall.md)

============================================================
0) 只读预检（每次安装/维护前先做）
============================================================

Step 0.1 - 列出 WSL 发行版（只读）

```powershell
wsl -l -v
```

验收点：
- 能看到 `docker-desktop`、`docker-desktop-data`（Docker Desktop 的发行版，不要动）
- 目标发行版名称明确（建议固定使用 `Ubuntu-24.04`）

Step 0.2 - 只读确认当前访问入口（默认 localhost）

- Dashboard 默认入口：`http://127.0.0.1:18789/`
- 说明：这是本机回环地址；一般不会被“科学上网/红海”影响，除非浏览器/系统代理把 localhost 也走代理

============================================================
1) 最稳定安装路径（Windows 上官方推荐：WSL2 + Ubuntu）
============================================================

Step 1.1 - 安装 Ubuntu（Windows PowerShell）

```powershell
wsl --install -d Ubuntu-24.04 --web-download
```

验收点（只读）：
- 重新打开 PowerShell 后执行 `wsl -l -v`，能看到 `Ubuntu-24.04`，且 Version=2

Step 1.2 - 启用 systemd（WSL 内 root 写 /etc/wsl.conf）

```powershell
wsl -d Ubuntu-24.04 -u root -- sh -c 'printf "[boot]\nsystemd=true\n" > /etc/wsl.conf'
```

Step 1.3 - 让 systemd 生效（优先只终止 Ubuntu）

```powershell
wsl -t Ubuntu-24.04
```

验收点（只读）：

```powershell
wsl -d Ubuntu-24.04 -- cat /proc/1/comm
```

预期输出：`systemd`

Step 1.4 - 安装 OpenClaw（官方脚本：先下载再执行）

```powershell
wsl -d Ubuntu-24.04 -- curl -fsSL -o $HOME/openclaw_install.sh https://openclaw.ai/install.sh
```

```powershell
wsl -d Ubuntu-24.04 -- sed -n '1,120p' $HOME/openclaw_install.sh
```

```powershell
wsl -d Ubuntu-24.04 -- bash $HOME/openclaw_install.sh
```

验收点（只读）：

```powershell
wsl -d Ubuntu-24.04 -- openclaw --version
```

============================================================
2) 安装并稳定运行 Gateway（官方命令）
============================================================

Step 2.1 - 安装 Gateway 服务（会写入 systemd 用户单元）

```powershell
wsl -d Ubuntu-24.04 -- openclaw gateway install
```

Step 2.2 - 启动并验收服务状态（只读）

```powershell
wsl -d Ubuntu-24.04 -- openclaw gateway status --no-probe
```

```powershell
wsl -d Ubuntu-24.04 -- systemctl --user status openclaw-gateway.service --no-pager -n 40
```

Step 2.3 - 端到端验收（只读）

```powershell
wsl -d Ubuntu-24.04 -- curl -I --max-time 3 http://127.0.0.1:18789/
```

```powershell
curl.exe -I http://127.0.0.1:18789/
```

验收点：
- 两边都能返回 HTTP 响应头（不出现 Connection refused）
- 浏览器打开 `http://127.0.0.1:18789/` 能看到 Dashboard

============================================================
3) Windows 重启后自动可用（方案 A：任务计划 ONLOGON）
============================================================

3.1 WSL 侧一次性加固（推荐）

Step 3.1.1 - 启用 linger（会写入系统状态）

```powershell
wsl -d Ubuntu-24.04 -- sudo loginctl enable-linger administrator
```

验收点（只读）：

```powershell
wsl -d Ubuntu-24.04 -- loginctl show-user administrator -p Linger
```

预期：`Linger=yes`

Step 3.1.2 - 让服务随 WSL 唤醒自动启动（会写入 systemd 配置）

```powershell
wsl -d Ubuntu-24.04 -- systemctl --user enable openclaw-gateway.service
```

3.2 Windows 侧任务计划（推荐 GUI，最稳且可视化）
- 触发器：登录时（ONLOGON）
- 操作：启动程序 `wsl.exe`
- 参数（保持一行）：
  - `-d Ubuntu-24.04 -- openclaw gateway start`
- 验收：任务“运行”后，执行：
  - `curl.exe -I http://127.0.0.1:18789/`

============================================================
4) “红海/科学上网”影响判断（只读排查 + 最小修复建议）
============================================================

Step 4.1 - 先判定是不是“浏览器代理问题”（只读）

```powershell
curl.exe -I http://127.0.0.1:18789/
```

结论判断：
- curl 也失败：优先按第 6 节排查服务/端口
- curl 成功但浏览器失败：大概率是浏览器/系统代理未绕过 localhost

最小修复建议（手动在“红海/代理”里做）
- 为 `localhost` 与 `127.0.0.1` 配置直连/绕过代理
- 浏览器代理设置启用“绕过本地地址”

============================================================
5) 升级/修复（尽量不改手工文件）
============================================================

Step 5.1 - 官方自检（只读）

```powershell
wsl -d Ubuntu-24.04 -- openclaw doctor
```

Step 5.2 - 修复/重写 Gateway 服务定义（会写入）

```powershell
wsl -d Ubuntu-24.04 -- openclaw gateway install --force
```

============================================================
6) 常见崩溃/不可达排障树（先只读）
============================================================

分支 A：Dashboard 打不开（Windows）
1) Windows 侧只读：
   - `curl.exe -I http://127.0.0.1:18789/`
2) WSL 侧只读：
   - `wsl -d Ubuntu-24.04 -- curl -I --max-time 3 http://127.0.0.1:18789/`
   - `wsl -d Ubuntu-24.04 -- openclaw gateway status --no-probe`
   - `wsl -d Ubuntu-24.04 -- journalctl --user -u openclaw-gateway.service -n 160 --no-pager`

分支 C：浏览器“莫名其妙掉线”，掉线后再也连不上
现象：
- 浏览器 `http://127.0.0.1:18789/` 直接断开，刷新后 Connection refused 或一直转圈
- `openclaw gateway status` 可能提示端口不在监听

核心判断：
- 先看 `wsl -l -v`：如果 `Ubuntu-24.04` 是 `Stopped`，这是 WSL 实例已退出，不是 OpenClaw 版本问题

只读定位（优先顺序）：
1) 看 WSL 是否被停掉：
   - `wsl -l -v`
   - 若 `Ubuntu-24.04` 为 `Stopped`，则网关必然不可达（WSL 进程已全部退出）
2) 看 Windows 侧自启/保活任务是否异常：
   - `schtasks.exe /Query /TN \\OpenClaw\\OC_KEEP /V /FO LIST`
   - `schtasks.exe /Query /TN \\OpenClaw\\OC_GW /V /FO LIST`
3) 看网关服务日志（WSL 侧）：
   - `wsl -d Ubuntu-24.04 -- journalctl --user -u openclaw-gateway.service -n 200 --no-pager`

快速恢复（最小写入）：
```powershell
schtasks.exe /Run /TN \\OpenClaw\\OC_KEEP
schtasks.exe /Run /TN \\OpenClaw\\OC_GW
```

长期修复（官方推荐）：
- 依据官方《网关服务运维手册》启用 linger，使 systemd 用户服务在注销/空闲后仍可存活：
  - https://clawcn.net/gateway/
- 结合 Windows 任务计划的“空闲条件”，避免 OC_KEEP 被系统在空闲时自动停止（否则 WSL 会因为无进程而退出）：
  - 任务计划程序 → \OpenClaw\OC_KEEP → 属性 → 条件
  - 取消勾选：仅当计算机处于空闲状态才启动任务
  - 取消勾选：如果计算机不再处于空闲状态则停止任务
  - 验收：锁屏/空闲 15 分钟后，`wsl -l -v` 仍显示 Ubuntu-24.04 Running

自动化修改说明（需要管理员权限）：
- 由于任务计划接口在非提升权限下会返回 `0x80070005 Access denied`，需要在“以管理员身份运行”的 PowerShell 执行一次性修复命令：
```powershell
$svc = New-Object -ComObject 'Schedule.Service'
$svc.Connect()
$folder = $svc.GetFolder('\OpenClaw')
$task = $folder.GetTask('OC_KEEP')
$def = $task.Definition
$def.Settings.RunOnlyIfIdle = $false
$def.Settings.IdleSettings.StopOnIdleEnd = $false
$def.Settings.IdleSettings.RestartOnIdle = $true
$null = $folder.RegisterTaskDefinition('OC_KEEP', $def, 6, $null, $null, 3)
```
- 验收（只读）：`schtasks.exe /Query /TN "\OpenClaw\OC_KEEP" /XML` 中应为 `<StopOnIdleEnd>false</StopOnIdleEnd>`
- 已执行验收（2026-02-18）：
  - `<StopOnIdleEnd>false</StopOnIdleEnd>`
  - `<RestartOnIdle>true</RestartOnIdle>`

分支 D：控制台显示 Offline / unauthorized: gateway token missing
现象：
- 控制台里提示：`disconnected (1008): unauthorized: gateway token missing`

原因：
- 网关启用了认证令牌（auth token），控制台未配置 token 导致 WS 握手被拒绝

最小修复（只读 + 手工粘贴）：
1) 取出网关 token（只读）：
```powershell
wsl -d Ubuntu-24.04 -- sh -lc "cat ~/.openclaw/openclaw.json | sed -n '1,200p'"
```
2) 在输出里找到 `gateway.auth.token` 的值（不要外传）
3) 打开 `http://127.0.0.1:18789/` → Settings → Control（或 Settings 里连接设置）
4) 粘贴 token 到 `connect.params.auth.token` 并保存/重连

分支 B：提示 `openclaw: command not found`
- 说明：CLI 未安装或 PATH 未生效；回到第 1 节重新安装并验收 `openclaw --version`

分支 C：端口被占用
- 只读看监听：
  - `wsl -d Ubuntu-24.04 -- ss -ltnp`
- 处理优先级：
  1) `openclaw gateway restart`
  2) `openclaw gateway install --force`

============================================================
7) 卸载/重装（不影响 Docker Desktop）
============================================================

分支 A：仅卸载 OpenClaw（保留 Ubuntu）

```powershell
wsl -d Ubuntu-24.04 -- openclaw uninstall --all --yes --non-interactive
```

验收点（只读）：

```powershell
wsl -d Ubuntu-24.04 -- command -v openclaw || echo "openclaw not found"
```

分支 B：连 Ubuntu 一起注销（干净起点）
- 警告：这是不可逆删除发行版文件系统；执行前确保 Docker Desktop 的发行版名称无误

```powershell
wsl -l -v
```

```powershell
wsl -t Ubuntu-24.04
```

```powershell
wsl --unregister Ubuntu-24.04
```

验收点（只读）：
- `wsl -l -v` 中仍然存在 `docker-desktop` 与 `docker-desktop-data`

============================================================
8) 维护记录（以后每次维护都追加在这里）
============================================================

记录模板：
- 时间：
- 变更目标：
- 影响范围：
- 执行的命令：
- 验收结果：
- 回滚点（备份文件名）：

---

- 时间：2026-02-18
- 变更目标：修复 Windows 浏览器访问 `http://127.0.0.1:18789/` 无服务（拉起 Gateway）
- 影响范围：仅 WSL2 Ubuntu-24.04；不改动 Docker Desktop（docker-desktop* 保持不动）
- 执行的命令：
  - `wsl -d Ubuntu-24.04 -u root -- bash /tmp/nodesource_setup_22.sh`
  - `wsl -d Ubuntu-24.04 -u root -- apt-get install -y nodejs`
  - `wsl -d Ubuntu-24.04 -u root -- npm install -g openclaw@latest --fetch-retries=5`
  - `wsl -d Ubuntu-24.04 -- openclaw gateway install`
  - `wsl -d Ubuntu-24.04 -- openclaw gateway start`
  - WSL 保活（避免 Ubuntu 自动 Stopped）：`wsl -d Ubuntu-24.04 -- sleep infinity`
- 验收结果：
  - `wsl -d Ubuntu-24.04 -- ss -ltnp` 可见 `127.0.0.1:18789 LISTEN`
  - Windows：`curl.exe -I http://127.0.0.1:18789/` 返回 `HTTP/1.1 200 OK`
- 回滚点（备份文件名）：
  - 文档备份：openclaw日志.md.bak.20260218_000000

- 时间：2026-02-18
- 变更目标：验证“随系统自动启动”可用性（方案A：ONLOGON）并固化为可复用项
- 影响范围：仅本项目目录新增 2 个 .cmd 与自启脚本；不改动 Docker Desktop（docker-desktop* 不动）
- 执行的命令：
  - 新增脚本：
    - `E:\VScodePY\Agent\oc_keepalive.cmd`
    - `E:\VScodePY\Agent\oc_gateway_start.cmd`
  - 尝试创建任务计划（ONLOGON）失败：
    - 报错：Access denied（需要管理员权限在系统里创建任务计划）
    - 后续改为：以管理员 PowerShell 执行 `E:\VScodePY\Agent\create_openclaw_autostart_tasks.ps1`
- 验收结果：
  - 通过 `wsl -d Ubuntu-24.04 -- ss -ltnp` 可看到 `127.0.0.1:18789 LISTEN`（WSL 内监听正常）
  - Windows 侧连通性在部分场景会波动：若出现 Windows `127.0.0.1:18789` 连接拒绝但 WSL 内监听正常，优先按“openclaw gateway restart + 等待 20 秒 + 再验收”处理，并在后续观察是否需要引入端口转发兜底

- 时间：2026-02-18
- 变更目标：定位“经常访问 127.0.0.1:18789 连接拒绝”的根因并给出稳定方案
- 影响范围：仅本机 Windows + WSL2；不改 openclaw 代码、不改 Docker Desktop
- 结论（根因）：
  - 当 WSL2 Ubuntu 自动进入 Stopped 时，openclaw-gateway 也会被 SIGTERM 停掉；此时浏览器访问 `http://127.0.0.1:18789/` 会直接 Connection refused
  - 仅靠 `openclaw gateway start` 不够，需要“保活”让 Ubuntu 持续 Running
- 处理方案：
  - 常驻保活：`wsl -d Ubuntu-24.04 -- sleep infinity`
  - 建议写入 Windows 任务计划（ONLOGON）自动运行保活与 `openclaw gateway start`（并对 OC_GW 增加 30 秒 Delay）
  - 已提供脚本：`create_openclaw_autostart_tasks.ps1` / `remove_openclaw_autostart_tasks.ps1`
- 验收结果：
  - 保活开启后，间隔 90 秒复测仍可看到 `127.0.0.1:18789 LISTEN`，且 `curl.exe -I http://127.0.0.1:18789/` 返回 200

- 时间：2026-02-18
- 变更目标：按档位B做“一体备份”（可回滚到当前 OpenClaw 可运行状态）
- 影响范围：仅写入备份文件；不改 openclaw 代码、不改 Docker Desktop
- 执行的命令：
  - 备份目录：`E:\VScodePY\Agent\backup\openclaw\snapshot`
  - OpenClaw 状态（进化状态）：`openclaw_state.tar.gz`
  - WSL 一体镜像：`E:\VScodePY\Agent\backup\wsl\Ubuntu-24.04.tar`
- 验收结果：
  - `openclaw_state.tar.gz` 大小约 508MB
  - `Ubuntu-24.04.tar` 大小约 6.3GB
  - 内置浏览器已验收入口可用并截图留证：
    - `openclaw-127.0.0.1-18789.png`
    - `openclaw-127.0.0.1-18789-after-restart.png`

- 时间：2026-02-19
- 变更目标：调查“上下文过大/压缩/注入”相关配置坑点，并在修改前做可回滚备份
- 影响范围：仅写入备份目录；不改 openclaw 代码、不改 Docker Desktop、不改现有 openclaw.json
- 调查结论（配置项与含义）：
  - `agents.defaults.contextTokens`：用于“上下文窗口大小”的上限估算；会影响触发压缩/清理的阈值（不是实际已发送 token 的硬上限）
  - `agents.defaults.compaction.*`：接近窗口上限时的“自动压缩（compaction）”策略
    - `reserveTokensFloor`：为“回复/压缩动作”预留的保底 token，过低会导致压缩阶段也容易超窗
    - `mode`：`default` / `safeguard`（偏保守，避免压缩失败）
    - `maxHistoryShare`：历史占用窗口的比例上限（越小越激进）
    - `memoryFlush.*`：在接近阈值前触发一次“记忆/总结写盘”的动作（可关闭）
  - `agents.defaults.bootstrapMaxChars` / `agents.defaults.bootstrapTotalMaxChars`：workspace 注入文件的字符数预算（注意：是 chars 不是 tokens）
    - 默认值：单文件 20000 chars，总计 150000 chars（超过会被截断进入注入上下文）
  - `agents.defaults.skipBootstrap`：跳过 workspace 启动文件的注入与校验（不建议）
  - `agents.defaults.contextPruning.*`：对历史内容做裁剪/硬清空的策略（更偏“减少每轮携带”，不是 compaction）
- 坑点（可能导致“体验崩”或被误判为“每次都打包超大上下文”）：
  - 下调 `contextTokens` 本身不会让服务“直接崩溃”，但会更早触发 compaction / pruning，表现为：对话更容易被“重置/变短/需要重新读规则文件”
  - `reserveTokensFloor` 太小会让“压缩过程本身也超窗”，会触发“上下文超限→重置会话”的兜底提示；保守建议不低于 4000
  - `bootstrapMaxChars/bootstrapTotalMaxChars` 下调过猛，会导致 AGENTS/TOOLS/IDENTITY 等被截断注入；结果是“规则丢失/工具用错/行为漂移”，看起来像模型不稳定
  - `skipBootstrap=true` 虽然能显著降低固定 system 开销，但容易造成启动协议缺失；建议仅用于临时排障，不作为常态
  - 会话压缩会在 transcript 中写入 `type=compaction` 记录；压缩后通常需要重新读取关键启动文件（否则等同于“换了一个没读规则的新会话”）
- 修改前备份（git 快照，可回滚配置与 workspace 注入文件）：
  - 备份目录：`E:\VScodePY\Agent\backup\openclaw\config-git`
  - 备份内容（刻意不含 auth/token 等敏感项）：`openclaw.json`、`workspace/*.md`、`agents/main/sessions/sessions.json`、`gateway.cmd`
  - Git 提交：`261e9be snapshot-2026-02-19`

- 时间：2026-02-19
- 变更目标：落地 `contextTokens=64000` + compaction 配置，并先在沙箱校验语法/字段
- 影响范围：修改 `~\.openclaw\openclaw.json`（通过 openclaw CLI 写入，自动生成 `.bak`）；不改 openclaw 代码
- 沙箱校验（隔离配置路径，不污染真实 `~\.openclaw`）：
  - 沙箱 home：`E:\VScodePY\Agent\backup\openclaw\config-git`
  - 沙箱配置文件：`E:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\openclaw.json`
  - 校验命令：
    - `$env:OPENCLAW_HOME='E:\VScodePY\Agent\backup\openclaw\config-git'`
    - `openclaw --profile default status --json`
    - `openclaw config get agents.defaults.contextTokens`（返回 `64000`）
    - `openclaw config get agents.defaults.compaction`（返回 `{"mode":"safeguard","reserveTokensFloor":4000}`）
- 真实环境落地（写入 `C:\Users\Administrator\.openclaw\openclaw.json`）：
  - `openclaw config set --json agents.defaults.contextTokens 64000`
  - `openclaw config set agents.defaults.compaction.mode safeguard`
  - `openclaw config set --json agents.defaults.compaction.reserveTokensFloor 4000`
  - `openclaw config get agents.defaults.contextTokens`（返回 `64000`）
  - `openclaw config get agents.defaults.compaction`（返回 `{"mode":"safeguard","reserveTokensFloor":4000}`）
  - `openclaw gateway restart` + `openclaw gateway status`（服务已重启，配置源为 `~\.openclaw\openclaw.json`）

---

- 时间：2026-02-21
- 变更目标：为 SOUL.md 增加中文沟通规则
- 影响范围：仅修改 `E:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\workspace\SOUL.md`（真实工作区待落地）
- 执行的命令：
  - `Move-Item "e:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\workspace\SOUL.md.bak.safe" "e:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\workspace\SOUL.md.bak.safe.to_delete" -ErrorAction SilentlyContinue`
  - `Test-Path "e:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\workspace\SOUL.md.bak.safe.to_delete"`
  - `Copy-Item "e:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\workspace\SOUL.md" "e:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\workspace\SOUL.md.bak.safe"`
- 验收结果：
  - `SOUL.md` 已新增中文沟通规则（候选副本）
  - 尝试访问 WSL 失败：`Wsl/Service/WSL_E_DISTRO_NOT_FOUND`
- 阻塞原因：
  - 当前执行环境不允许直接写入 `C:\Users\Administrator\.openclaw\workspace`

- 验收结果：
  - 已手动拷贝分层记忆文件到工作区
  - `openclaw memory status --deep` 显示 Embeddings: ready
  - `openclaw memory index --verbose` 索引完成
  - `openclaw memory search` 语义检索可返回历史命中
- 回滚点（备份文件名）：
  - `E:\VScodePY\Agent\backup\openclaw\config-git\.openclaw\workspace\SOUL.md.bak.safe`

---

- 时间：2026-02-22
- 变更目标：停用 QMD 记忆后端并清理本机 QMD 可执行文件
- 影响范围：修改 `C:\Users\Administrator\.openclaw\openclaw.json`；删除工作区 `E:\VScodePY\Agent` 下 QMD 文件
- 修改前备份（工作区备份）：
  - `E:\VScodePY\Agent\openclaw.json.bak`
- 执行的命令：
  - `openclaw config unset memory.qmd`
  - `openclaw config unset memory.backend`
  - `openclaw gateway restart`
  - `openclaw memory status`
- 处理步骤（文件）：
  - `Move-Item "E:\VScodePY\Agent\openclaw-qmd.exe" "E:\VScodePY\Agent\openclaw-qmd.exe.disabled" -Force`
  - `Move-Item "E:\VScodePY\Agent\openclaw-qmd.cmd" "E:\VScodePY\Agent\openclaw-qmd.cmd.disabled" -Force`
  - `Move-Item "E:\VScodePY\Agent\openclaw-qmd-wrapper.js" "E:\VScodePY\Agent\openclaw-qmd-wrapper.js.disabled" -Force`
  - 删除：
    - `E:\VScodePY\Agent\openclaw-qmd.exe.disabled`
    - `E:\VScodePY\Agent\openclaw-qmd.cmd.disabled`
    - `E:\VScodePY\Agent\openclaw-qmd-wrapper.js.disabled`
- 验收结果：
  - `openclaw memory status` 输出正常，记忆后端回退到内置实现

---

- 时间：2026-02-23
- 变更目标：建立分层记忆体系并开启 memorySearch + memoryFlush
- 影响范围：修改 `C:\Users\Administrator\.openclaw\openclaw.json`；准备写入工作区 `C:\Users\Administrator\.openclaw\workspace`
- 修改前备份（工作区备份）：
  - `E:\VScodePY\Agent\openclaw.json.memory.bak`
  - `E:\VScodePY\Agent\backup\memory-setup\MEMORY.md`
  - `E:\VScodePY\Agent\backup\memory-setup\2026-02-22.md`
- 执行的命令：
  - `openclaw config set --json agents.defaults.memorySearch.enabled true`
  - `openclaw config set agents.defaults.memorySearch.provider openai`
  - `openclaw config set agents.defaults.memorySearch.model "BAAI/bge-m3"`
  - `openclaw config set agents.defaults.memorySearch.remote.baseUrl "REPLACE_ME"`
  - `openclaw config set agents.defaults.memorySearch.remote.apiKey "REPLACE_ME"`
  - `openclaw config set --json agents.defaults.compaction.memoryFlush.enabled true`
  - `openclaw config set --json agents.defaults.compaction.memoryFlush.softThresholdTokens 4000`
  - `openclaw config set agents.defaults.compaction.memoryFlush.systemPrompt "Session nearing compaction. Store durable memories."`
  - `openclaw config set agents.defaults.compaction.memoryFlush.prompt "Write lasting notes to memory/YYYY-MM-DD.md. Reply NO_REPLY if none."`
  - `openclaw gateway restart`
  - `openclaw memory status`
- 处理步骤（暂存文件）：
  - `E:\VScodePY\Agent\_memory_stage\MEMORY.md`
  - `E:\VScodePY\Agent\_memory_stage\memory\projects.md`
  - `E:\VScodePY\Agent\_memory_stage\memory\infra.md`
  - `E:\VScodePY\Agent\_memory_stage\memory\lessons.md`
  - `E:\VScodePY\Agent\_memory_stage\memory\2026-02-22.md`
- 阻塞原因：
  - 当前执行环境不允许直接写入 `C:\Users\Administrator\.openclaw\workspace`
