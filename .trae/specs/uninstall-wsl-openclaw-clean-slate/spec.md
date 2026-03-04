# Windows 上清理卸载 WSL/Ubuntu 与 OpenClaw（不影响 Docker Desktop）Spec

## Why
当前环境已进行多次试装与临时修补，存在不稳定与偏离官方流程的风险。需要在不影响本机 Docker Desktop（docker-desktop WSL 发行版）运行的前提下，彻底清理新增内容，为后续严格按官方/社区教程重装提供“干净起点”。

## What Changes
- 提供一份“先勘测→备份→卸载→验收→故障分支处理→回滚点”的标准操作清单，确保不会误删 docker-desktop。
- 卸载/清理范围限定为：Ubuntu-24.04（或本次新增的 Linux 发行版）、WSL 内安装的 OpenClaw 及其用户服务、为 OpenClaw 临时新增的 Windows 端口转发/防火墙规则、以及与 OpenClaw 相关的本机脚本/临时进程。
- 明确“哪些不动”：Docker Desktop 的 WSL 发行版（docker-desktop / docker-desktop-data）、其网络/数据目录、以及任何与 Docker Desktop 相关的 Windows 功能开关不做变更。
- 明确后续“按官方方案重装”的入口与验收命令集合（仅引用官方/社区推荐做法，不引入自定义部署形态）。

## Impact
- Affected specs: 环境清理/重装作业规范、验收与故障分支处理规范。
- Affected code: 无（本变更为操作规范与验收清单；后续执行阶段可能更新记录文档与辅助脚本的启停方式）。

## ADDED Requirements
### Requirement: 安全清理卸载作业
系统 SHALL 提供一套可重复执行的清理卸载作业流程，用于在 Windows 上移除新增 WSL Ubuntu 与 OpenClaw 相关内容，同时 SHALL 明确禁止删除或修改 docker-desktop / docker-desktop-data。

#### Scenario: 成功清理并保留 Docker Desktop
- **WHEN** 用户按清单执行“勘测→备份→卸载→验收”
- **THEN** `wsl -l -v` 不再出现本次新增的 Ubuntu 发行版
- **AND THEN** Docker Desktop 相关发行版仍存在且可运行（docker-desktop 与 docker-desktop-data 保持不变）
- **AND THEN** Windows 本机访问 OpenClaw 相关端口（例如 18789/18790）不再有残留监听/转发规则

#### Scenario: 误操作风险防护
- **WHEN** 用户尝试执行会影响 docker-desktop 的卸载指令
- **THEN** 流程必须在“执行前检查点”阻止继续，并给出替代命令与恢复建议

### Requirement: 故障分支与回滚点
系统 SHALL 对常见失败场景提供分支处理步骤与验收标准（例如发行版无法注销、WSL 组件状态异常、端口代理残留、服务仍在运行等）。

## MODIFIED Requirements
### Requirement: 记录与验收优先
流程 SHALL 以官方/社区文档为主线；任何偏离官方默认的做法都必须在清单中标注为“非默认/不推荐”，并给出替代的官方路径。

## REMOVED Requirements
### Requirement: 临时修补式运行形态
**Reason**: 临时代理/改端口等修补可能掩盖根因、并导致后续重装重复踩坑。
**Migration**: 执行清理卸载后，重新按官方安装脚本/向导进行全新安装与验收。
