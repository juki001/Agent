# 需求书（PRD）：小红书技能迭代路线（v1.0 → v2.0）

## 1. 背景与问题

当前小红书发布链路存在两个痛点：

- 自动化执行与业务逻辑混在一个技能里，导致页面抖动/等待条件变化时容易“误判网关卡住”，并触发无效的重启动作。
- 平台专业化能力（强内容、强格式、强验收）没有体系化沉淀，扩展到更多平台（头条/抖音/视频号）会重复造轮子。

项目已确定的原则与边界见：[project_rules.md](file:///e:/VScodePY/Agent/.trae/rules/project_rules.md)。

## 2. 目标（Goals）

### 2.1 架构目标（分层）

建立“业务层 vs 执行层”分工：

- 平台技能（`xiaohongshu-publisher`）：负责“做什么”
  - 内容生成与格式化（标题/正文/话题/封面文案/视频脚本等）
  - 输入契约与验收标准（发布后必须管理列表命中、状态、截图证据）
  - 失败回退策略（不宣称成功、给出最短复现命令序列）
- 执行引擎（`Agent Browser`）：负责“怎么做”
  - 复用 OpenClaw 专用浏览器登录态（CDP 端口）
  - 执行点击/填写/等待/截图/滚动
  - 执行发布与验收（尽量同一引擎完成发布+验收，避免双栈抢控）

### 2.2 交付目标（可验收）

- 小红书图文链路：可从“生成内容→发布→笔记管理自检→输出证据”端到端跑通。
- 版本号机制：从 v1.0 起按 `1.1 / 1.2 ... / 2.0` 递增；每次迭代有 Changelog，可回滚。
- 内容生产能力显式化：图片/视频“能做什么、不能做什么”写入技能参考与输出模板。

## 3. 非目标（Non-Goals）

- 不做“绕过验证码/风控/登录限制”。
- 不承诺离线商业级图片渲染（除非接入专门的图片生成工具链）。
- 不承诺离线视频自动剪辑成片（除非明确引入 ffmpeg/剪辑工具链，并通过命令验收）。

## 4. 用户故事（User Stories）

### US-1：内容生产（强内容+强格式）

作为运营者，我输入行业/主题/卖点/受众，系统输出一份小红书内容包：

- 标题备选（3–10 个）
- 正文（可控长度、结构稳定）
- 话题标签（可配置话题库）
- 封面文案（可直接放到 3:4 封面图）
- 配图建议（每页要点/图文对应关系）
- 如果是视频：口播脚本、分镜清单、字幕文案、封面标题

### US-2：发布执行（可复现）

作为执行者，我希望用稳定的执行引擎完成发布动作，并在失败时给出最短复现命令。

### US-3：发布后验收（防误报）

作为验收者，我希望“发布成功”必须有证据：

- 进入“笔记管理”页搜索标题命中
- 展示状态（已发布/审核中/未通过）
- 至少 1 张截图或等价证据（截图优先）

## 5. 范围（Scope）

### 5.1 v1.0（已完成，作为基线）

- `xiaohongshu-publisher` v1.0：图文文字配图模式，发布后去笔记管理自检并输出证据。
- 版本与维护：`version: "1.0"` + `CHANGELOG.md` + 部署脚本。

### 5.2 v1.1：内容包输出标准化（强内容）

**核心：平台技能聚焦“内容生产与格式”。**

新增能力：

- 输出 `ContentPack`（结构化 JSON），包含：
  - `titleCandidates[]`
  - `finalTitle`
  - `body`（含段落结构）
  - `hashtags[]`
  - `coverCopy`（封面文案）
  - `imagePlan[]`（每页配图要点）
  - `videoPlan`（可选：口播/分镜/字幕）
- 输出“发布计划摘要”但不执行（先让人可验收内容质量）。

验收标准：

- 生成内容包时不触发任何发布动作。
- `finalTitle` 与 `body` 能直接用于发布（不为空、长度可控）。
- 输出中明确“图片/视频”能力边界与下一步执行指令。

### 5.3 v1.2：发布计划（Plan）与执行对接（发布由 Agent Browser 承担）

**核心：平台技能产出 plan；Agent Browser 执行发布+验收。**

新增能力：

- `xiaohongshu-publisher` 输出 `PublishPlan`（结构化 JSON）：
  - `target`: `xiaohongshu`
  - `mode`: `text_to_image` | `upload_images` | `upload_video`
  - `steps[]`: `open` / `find` / `click` / `fill` / `wait` / `snapshot` / `screenshot`
  - `assertions[]`: `mustSeeText` / `mustFindInManagerList`
  - `evidence[]`: 需要采集的截图节点
- `Agent Browser` 读取 plan 并执行（命令或脚本形式均可，优先命令链路可复现）。

验收标准：

- “批准发布”门控仍由平台技能掌控：没有口令不生成/不执行“发布 plan”。
- 执行后必须产出证据：管理列表命中 + 状态 + 截图路径/文件。
- 失败时输出最短可重试命令序列（包含 CDP 连接验收命令）。

### 5.4 v1.3：视频内容包（强视频生产）

**核心：把“视频内容生产更有意义”的部分做强。**

新增能力：

- `VideoPack` 输出：
  - 口播稿（分段、停顿、情绪）
  - 分镜（镜头类型/时长/画面要素/字幕点）
  - 字幕文案（可直接导出 SRT 的结构）
  - 封面标题与封面画面构图建议（3:4）
- 若本机具备工具链（例如 ffmpeg），补充“可复制命令模板”：
  - 转码为 MP4
  - 裁剪/加黑边到 3:4
  - 压缩到目标体积

验收标准：

- 不依赖外部付费工具也能输出“可执行的制作清单”。
- 如果要执行转码，必须先提供只读探测命令并在输出里标注工具是否存在。

### 5.5 v2.0：多平台内容工厂化（小红书/头条复用）

**核心：形成跨平台复用的内容工厂。**

- 抽象 `ContentPack` / `PublishPlan` 为平台无关结构。
- 平台技能只负责“把通用内容映射到平台约束”（标题长度、话题格式、封面比例提示、视频规格提示）。
- 执行层仍由 Agent Browser 统一承担。

验收标准：

- 同一份内容包，可生成小红书 plan 与头条 plan，且都能通过各自的“管理列表自检”。

## 6. 关键接口与数据结构（建议）

### 6.1 ContentPack（草案）

```json
{
  "version": "1.1",
  "platform": "xiaohongshu",
  "finalTitle": "…",
  "titleCandidates": ["…"],
  "body": "…",
  "hashtags": ["#…"],
  "coverCopy": "…",
  "imagePlan": [
    { "page": 1, "headline": "…", "bullets": ["…"] }
  ],
  "videoPlan": null
}
```

### 6.2 PublishPlan（草案）

```json
{
  "version": "1.2",
  "target": "xiaohongshu",
  "mode": "text_to_image",
  "cdpPort": 18800,
  "steps": [
    { "op": "open", "url": "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image" },
    { "op": "find", "locator": "role", "role": "button", "name": "生成图片", "action": "click" },
    { "op": "wait", "ms": 2000 }
  ],
  "assertions": [
    { "op": "mustFindInManagerList", "title": "…" }
  ],
  "evidence": [
    { "op": "screenshot", "name": "note_manager_result" }
  ]
}
```

## 7. 风险与应对

- 页面变更：通过 `find role/button --name` 等语义定位降低影响；必要时回退到 snapshot refs。
- 风控/验证码：硬停并提示人工处理；处理后可继续执行 plan。
- 执行引擎冲突：同一条链路只允许一个执行引擎（避免 OpenClaw browser 工具与 agent-browser 同时抢控）。

## 8. 里程碑与交付物

- v1.1：`ContentPack` 输出 + 模板库（标题/正文/话题/封面）
- v1.2：`PublishPlan` 输出 + Agent Browser 执行/验收跑通
- v1.3：视频内容包（脚本/分镜/字幕）+ 可选 ffmpeg 命令模板
- v2.0：多平台复用（小红书/头条 plan 统一形态）

