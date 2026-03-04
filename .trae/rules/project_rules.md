---
alwaysApply: true
description: 项目规则：技能维护/部署、版本管理、内容生产与执行分层
---

## 1) Skill 维护与部署（强制）

- 技能源码只在项目目录维护：`E:\VScodePY\Agent\skills\...`
- OpenClaw 执行只读取 workspace：`C:\Users\Administrator\.openclaw\workspace\skills\...`
- 不直接在 workspace 改技能文件；必须通过“部署脚本复制”同步（PowerShell 执行复制可绕开 IDE 对系统目录写限制）。
- 部署后必须在飞书/控制台 `/reset` 或新开会话刷新技能快照。

统一部署入口：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "E:\VScodePY\Agent\scripts\deploy-skills-to-workspace.ps1"
```

## 2) 分层架构（建议，按平台复用）

目标：多平台扩展时，避免把“内容/业务/执行”搅在一起导致不稳定。

- `agent-browser`：通用执行引擎（负责“怎么做”：点击/等待/填写/截图/滚动）。必须复用 OpenClaw 专用浏览器登录态（CDP 端口）。
- 平台技能（小红书/头条等）：业务逻辑层（负责“做什么”：内容结构、格式约束、验收标准、失败回退）。

强约束：

- 同一条发布链路里，尽量只用一种执行引擎完成“发布 + 验收”（避免多个自动化栈抢控同一页面）。
- 验收标准必须落到“管理列表命中 + 状态 + 截图/证据”，禁止只看 toast。

## 3) Skill 版本号规则（强制）

目标：版本从 `1.0` 开始，按 `1.1 / 1.2 ... 2.0` 递增，便于回滚与复盘。

- 每个 skill 的 `SKILL.md` frontmatter 必须包含 `version: "x.y"`。
- 每个 skill 目录必须有 `CHANGELOG.md`，每次迭代追加一条变更记录。
- 只要改变了对外行为（输入/输出/验收/默认策略），必须 bump minor（`x.(y+1)`）。
- 大改架构或不兼容变更 bump major（`(x+1).0`）。

## 4) 内容生产能力边界（必须明确）

平台技能“强内容 + 强格式”要明确 AI 能做与不能做，避免误期望：

- 文案/标题/话题：可生成与优化。
- 图片：
  - 可输出：封面文案、排版建议、配图清单、生成提示词（prompt）。
  - 可执行：走平台内置“文字配图/生成图片”等能力（不依赖本地素材）。
  - 不承诺：离线高质量图片渲染/商业级设计（除非明确接入外部图片生成工具链）。
- 视频：
  - 可输出：脚本、分镜、口播、剪辑点、封面标题、字幕文案。
  - 可执行：若本机具备工具链（例如 ffmpeg），可写脚本批量转码/裁剪；否则只提供方案与可复制命令模板（由你确认环境后执行）。

## 5) 发布“操作名字”约定（强制）

目标：每新增一种平台发布类型，必须先约定一个稳定的“操作名字”，避免后续对不上“要发哪个”。

规则：

- “操作名字”必须是中文短语（平台侧的用户心智），且在文档里唯一。
- 平台技能与执行脚本必须支持 `operation`（或 `--op`）参数，默认值必须明确。
- 任何新增/调整操作名字都属于对外行为变更，必须 bump minor 并写入 Changelog。

操作名字注册表：

- [publish-operations.md](file:///e:/VScodePY/Agent/docs/publish-operations.md)

## 6) Windows 上 OpenClaw CLI 安装/升级（强制）

目标：避免 Trae 内置 Node/npm 与系统 npm 混用导致“命令能跑但路径/版本对不上”。

- 安装/升级只认“全局 npm 前缀”这一套：`npm prefix -g`（默认应为 `%APPDATA%\npm`）。
- 用户 PATH 必须不包含任何 `.trae\...` 路径；Trae 自带依赖只用于 Trae 自己，不参与系统命令解析。
- 验证命令解析是否收敛（必须在正常 PowerShell 执行）：

```powershell
where openclaw
where npm
npm -v
npm prefix -g
npm root -g
```

- 全局安装/升级（遇到 EEXIST/残留 shim 时必须加 `--force`）：

```powershell
npm install -g openclaw@latest --force --no-fund --no-audit
openclaw --version
openclaw doctor
openclaw gateway restart
```

- 如果 npm 安装期间报 GitHub SSH 公钥错误（`Permission denied (publickey)`），强制把 git@github.com/ssh://git@github.com 改为 https：

```powershell
git config --global url."https://github.com/".insteadOf "ssh://git@github.com/"
git config --global url."https://github.com/".insteadOf "git@github.com:"
```
