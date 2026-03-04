# Tasks
- [x] Task 1: 勘测当前 WSL/Docker Desktop 状态并冻结证据
  - [x] 记录 `wsl -l -v` 输出，标注哪些是“本次新增”、哪些是 Docker Desktop 自带（docker-desktop / docker-desktop-data）
  - [x] 记录 OpenClaw 当前运行形态（WSL 内/Windows 侧端口占用、systemd 用户服务状态、残留进程）
  - [x] 备份关键日志与配置（仅复制，不修改）

- [x] Task 2: 制作“标准卸载清单”（严格不影响 Docker Desktop）
  - [x] 预检检查点：确认目标发行版名称、确认不触碰 docker-desktop*
  - [x] WSL 内清理步骤：停止 OpenClaw 相关服务与进程、卸载 CLI（按官方/常规方式）、清理用户目录
  - [x] Windows 侧清理步骤：清除端口转发（netsh portproxy 如存在）、清除防火墙规则（如曾添加）、恢复 hosts/代理设置（如曾改动）
  - [x] WSL 发行版卸载步骤：仅注销本次新增发行版（例如 Ubuntu-24.04），保留 docker-desktop*

- [x] Task 3: 补全“故障分支处理”与“回滚点”
  - [x] 发行版无法注销/正在运行：如何 terminate、如何释放占用、如何重试
  - [x] Docker Desktop 受影响风险：如何识别、如何停止并恢复
  - [x] 端口仍占用/代理残留：如何定位占用进程与清理残留规则
  - [x] WSL 组件异常：如何用官方方式修复（仅引用官方命令与文档）

- [x] Task 4: 给出按官方/社区教程重装的“单一路径”与验收
  - [x] 选择官方推荐路径（WSL2 + 官方 install.sh + 向导）并列出一步步命令
  - [x] 验收命令：`openclaw doctor`、`openclaw status`、`openclaw dashboard` 与浏览器访问
  - [x] 明确“大模型 API Key 注入点”：向导阶段与后续配置方式（不代填、不默认选择）

# Task Dependencies
- Task 2 depends on Task 1
- Task 3 depends on Task 2
- Task 4 depends on Task 2
