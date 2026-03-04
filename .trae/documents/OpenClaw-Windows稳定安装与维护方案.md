# OpenClaw：Windows 下最稳定安装与维护方案（不影响 Docker Desktop）

## 1. 目标
- 产出一套“在 Windows 上最稳定且便捷”的 OpenClaw 运行方案（以官方支持路径为准），并整理成可复用的文档集（尽量少文件、可复制粘贴）。
- 汇总官方 + 社区的常见坑点与稳定性经验，形成“维护规则”，降低后续崩溃/重装概率。
- 形成一个“维护技能”（放入项目 skills 目录），用于日常诊断、验收、升级、回滚与应急处置（不写代码、只写操作步骤与命令模板）。
- 给出“Windows 重启后浏览器 Dashboard 能稳定自动可用”的最稳方案，并写清验收与失败分支。

## 2. 约束（必须遵守）
- 不影响本机 Docker Desktop：不卸载、不注销 `docker-desktop` 与 `docker-desktop-data` 两个 WSL 发行版；避免对其执行 `wsl --shutdown`（除非作为兜底方案并明确会短暂中断 Docker Desktop）。
- 不做安装试验：本阶段只做资料检索与文档规划；不执行任何写操作/安装命令。
- 文档治理：不新增很多文件；优先复用并重写现有文件内容（允许清理旧内容），只在“新技能”必要时新增最少文件。
- 指令规范（面向运维小白）：每条命令单一意图、可自行结束、可复制粘贴；高风险动作提供只读预检与回滚。

## 3. 资料检索范围（官方 + 社区）
### 3.1 官方（优先级最高）
- OpenClaw 官方文档：Windows(WSL2)、安装、卸载、gateway 运维、doctor/diagnostics。
- OpenClaw CLI：`openclaw gateway install|start|stop|restart|status|uninstall` 的官方语义与输出验收点。
- WSL 官方文档：systemd 支持与限制（systemd 服务不会“保活”WSL 实例、需要触发唤醒）。

### 3.2 社区（只采纳可复现且不破坏 Docker 的做法）
- Windows 10/11 + WSL2 下“重启后服务不自动起来”的通用方案：Windows 任务计划触发唤醒发行版 + 拉起 systemd 用户服务。
- `loginctl enable-linger`、`systemctl --user enable` 在 WSL2 的实际表现与坑点。
- 与“科学上网/系统代理/VPN”共存的经验：优先保证 localhost/127.0.0.1 不走代理，避免浏览器访问本地面板异常。

### 3.3 证据与引用格式（方便你复核准确度）
- 优先引用“官方原文”：
  - OpenClaw 官方文档站点与仓库内 docs 版本（本项目已有一份 docs 镜像，可直接链接到本地文件）。
  - Microsoft Learn（WSL/systemd/网络相关）。
- 社区内容仅作“经验佐证”，必须满足：
  - 能与官方原则不冲突；
  - 能明确解释“为什么需要这么做”；
  - 不要求修改全局 WSL 网络模式/不要求破坏 Docker Desktop。
- 文档中对关键结论采用“结论 + 依据（链接/引用）”结构，方便逐条核对。

## 4. 方案选择原则（用于得出“最稳方案”）
- 只选择官方明确推荐的主路径：Windows 上通过 WSL2（Ubuntu）运行（官方强调原生 Windows 更棘手/不完整）。
- 尽量使用官方命令而不是手改 systemd 单元：优先 `openclaw gateway install --force` / `openclaw uninstall --non-interactive` 等。
- 变更最小化：配置修改前必须备份；涉及 WSL 生命周期优先 `wsl -t Ubuntu-24.04`，避免全局 `wsl --shutdown`。
- 验收必须“端到端”：服务状态 + 端口监听 + WSL 内 curl + Windows curl + 浏览器访问。

## 5. 计划产出（只更新极少数现有文档 + 1 个新技能）
### 5.1 文档集（将重写/清理旧内容并重组）
1) openclaw日志.md（作为“唯一真源”）
   - 本次处理方式：清空旧内容，重新开始；但会先做一份同目录时间戳备份，防止信息不可逆丢失。
   - 后续维护要求：每次维护/变更必须及时更新该文件（作为长期操作日志与运维手册合一的“唯一真源”）。
   - 固化：稳定安装路径（WSL2 + Ubuntu + systemd + 官方 install.sh/CLI）。
   - 固化：卸载/重装策略（不影响 Docker Desktop 的分支：仅卸载 OpenClaw vs 注销 Ubuntu）。
   - 固化：升级/迁移（`openclaw doctor`、`gateway install --force`）、回滚与备份命名规则。
   - 固化：常见崩溃/不可达/端口冲突的诊断树（先只读，再最小化改动）。

2) claw_run.txt（作为“重启后快速拉起/验收”一页纸）
   - 固化：重启后预检→启动→验收→排障（每步一条命令）。
   - 固化：推荐的“随机器重启自动拉起”做法（Windows 任务计划，ONLOGON 优先）。

3) clawskill.md（保留为“技能/运维操作索引”）
   - 精简为：官方与社区的可复用命令模板索引（安装/卸载/验收/排障/自启动）。
   - 将与“技能生态”无关的内容移回 openclaw日志.md，避免重复。

4) .trae\rules\dify.md（作为“维护项目规则”，最少新增内容）
   - 增补一段“OpenClaw 维护规则”：如何备份、如何只读诊断、何时允许修改、回滚纪律、与 Docker Desktop 的隔离红线。

### 5.2 新技能（放入项目 skills，只有最少文件）
- 新建：skills/openclaw-maintenance（名称可调整）
  - 仅包含 1 个 SKILL.md
  - 内容：维护 Playbook（诊断、验收、升级、重装、回滚、重启自启动、常见故障分支）
  - 不包含脚本/代码；所有步骤以“命令 + 验收点 + 失败分支”表达
  - 与“不要随意生成其他 MD 文件”的约束保持一致：这是唯一新增的文档文件，用于被 OpenClaw 当作技能加载

## 6. “Windows 重启后 Dashboard 自动可用”的最稳方案（拟采用）
- 方案 A（默认推荐）：Windows 任务计划（ONLOGON）触发
  - 动作 1：唤醒 Ubuntu（wsl 执行一个无副作用命令）
  - 动作 2：调用 `openclaw gateway start`（或 `systemctl --user start openclaw-gateway.service` 作为兜底）
  - 验收：任务结果码 + Windows 侧 `curl.exe -I http://127.0.0.1:18789/`
  - 说明：WSL 的 systemd/user 服务不“保活”发行版，因此必须由 Windows 侧触发一次唤醒
  - 降低复杂度：本轮不纳入任何 portproxy/LAN 暴露方案；如未来遇到“WSL 内可达但 Windows 不可达”的少数机型问题，再单独开分支处理

## 7. “科学上网/红海”是否会影响浏览器访问 Dashboard（结论与排查策略）
- 基本结论：Dashboard 默认是 `http://127.0.0.1:18789/`，属于本机回环访问，通常不受 VPN 影响。
- 例外情况：如果“红海”以系统代理/透明代理方式运行，并且未对 `localhost/127.0.0.1` 做直连绕过，浏览器可能把本地地址也走代理，导致打不开/超时/401 等异常表现。
- 计划写入文档的只读排查顺序（不改系统）：
  1) Windows 侧：`curl.exe -I http://127.0.0.1:18789/`（确认是否是“浏览器代理”问题还是“服务不可达”）
  2) WSL 内：`curl -I --max-time 3 http://127.0.0.1:18789/`（确认服务是否真的在监听）
  3) 若 curl 正常但浏览器不行：优先检查浏览器/系统代理设置里是否“绕过本地地址”（bypass local）
- 计划写入文档的最小化修复建议（需要你手动确认后执行）：
  - 在“红海/系统代理”里加入直连规则：`localhost`、`127.0.0.1`、以及（如需）WSL 的当前 IP 段
  - 在浏览器代理设置中启用“本地地址不走代理/绕过代理”

## 8. 验证与自检（本阶段只读）
- 检查官方文档一致性：Windows(WSL2) + uninstall + gateway CLI 文档互相不矛盾。
- 抽取每条命令的“单一意图”与“可自行结束”属性，必要时拆分步骤。
- 对“会影响 Docker Desktop 的操作”标记为兜底并注明影响面（例如 `wsl --shutdown`）。

## 9. 执行顺序（用户确认计划后再做）
0) 备份并清空 openclaw日志.md：生成同目录时间戳备份文件，再写入全新的“从零开始”版本。
1) 完成官方/社区资料的关键点摘录（带引用出处），形成“最稳方案”结论。
2) 按 5.1 重写并精简现有 3 个文档（openclaw日志.md / claw_run.txt / clawskill.md）。
3) 在 dify.md 增补“维护规则”段落（不新增新规则文件）。
4) 新建 skills/openclaw-maintenance/SKILL.md（只新增这一份技能文档）。
5) 全文一致性校验：命令不互相冲突、验收点明确、分支闭环（含回滚）。
