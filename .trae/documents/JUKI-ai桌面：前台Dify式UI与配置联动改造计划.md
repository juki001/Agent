## 关键问题答复（现状）
- **“配置版本”读取来源**：用户端首页 HomePanel 展示的“配置版本：0/xxx”来自 Gate `GET /v1/config` 返回字段 `updated_at`（即客户 runtime_config 的更新时间戳；未配置则为 0）。[HomePanel.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/windows/HomePanel.tsx#L9-L18) / [gate.py:_v1_config](file:///e:/VScoderPY/Agent/gate/gate.py#L1373-L1421)

## 你最新补充的核心要求（我将按此实现）
- **所有功能必须以 Dify WebApp/Service API 的“前端能力输出”对齐**，排版走我们自己的风格。
- **主对话区开场自我介绍**：像 Dify 一样，用户一打开对话区就能看到一段“开场介绍”（可在 Dify 应用设置里编辑），用户对话后自然随滚动上移，不影响操作与性能。
- **前台必须像垂直行业智能体桌面**：用户只做业务操作（选模板/上传/对话/下载/提醒），绝不出现 JSON/调试工具。
- **后台的职责**：围绕“用户提交资料是否齐全”去配置（附件数量/类型/分类、必填变量表单、模板入口），并把这些约束映射到 Dify API 调用；后台才是深度编辑范围。

## 参考样板来源与使用方式（“从网页爬取样板”的落地）
- 不直接复制某一产品，而是吸收主流 Agent UI 的成熟模式：左侧会话列表 + 右侧对话区、顶部模板卡片区、底部附件+发送（这是当前主流范式）。参考：Emerge Haus 对“左侧会话列表+右侧对话”的总结；Google A2UI 对“卡片/模板化UI”的描述。[WebSearch 2](https://www.emerge.haus/blog/the-new-dominant-ui-design-for-ai-agents) [WebSearch 1](https://developers.googleblog.com/introducing-a2ui-an-open-project-for-agent-driven-interfaces/)
- 产出形态：把“5张图”拆成我们自己的组件目录与交互规范（折叠区/卡片/列表/底部输入区），而不是把网页 CSS 直接搬进来。

## 方案总览（对齐 Dify API 能力）
### 1) Gate：补齐/代理 Dify 的“前端能力输出”端点
为让 face 完全按 Dify 的真实能力渲染（而不是自造能力），Gate 需要代理以下 Dify Service API：
- **应用参数（用于开场介绍/附件能力/用户输入表单等）**：`GET /v1/parameters`
  - Dify 会返回 `opening_statement`、`user_input_form`、`file_upload.*` 等能力信息（Dify 文档明确包含 opening_statement 与 file_upload 配置）。[Dify Docs](https://docs.dify.ai/api-reference/application/get-application-parameters-information)
  - Gate 透传时继续强制覆写 `user` 逻辑（如该端点需要），并使用客户的 `dify_api_key/dify_base_url`。
- **会话与历史（左侧话题栏）**：
  - `GET /v1/conversations`
  - `GET /v1/messages?conversation_id=...`
  - （可选增强）重命名/删除会话（如 Dify 提供对应 API，则代理；否则先不做）
- **聊天**：`POST /v1/chat-messages`（继续支持 inputs；并按 Dify 的附件字段规范支持 files/message_files）
- **附件上传**：`POST /v1/files/upload`

> 注意：Dify 文档提示 Service API 与 WebApp 的会话是隔离的；我们将以 Service API 为准构建自己的会话列表逻辑，不依赖 WebApp 内部记录。[Dify Docs](https://docs.dify.ai/api-reference/chat/next-suggested-questions)

### 2) Admin Studio：从“配菜单”升级为“约束与模板编排”（仍保持勾选显隐）
- 保留你现有的“对话/工作流/文件/工具”等勾选，但用户端只消费“业务模块”，不暴露 RawRequest。
- 新增后台配置（都落到 runtime_config，供 face 渲染）：
  - **模板卡片（图1）**：分类/名称/简介/图标（可选）/绑定处理模式（聊天或工作流）
  - **提交约束（重点）**：
    - 附件：允许/必需、数量上限、类型白名单、分类（例如：竣工资料：图纸/清单/照片…）
    - 开聊前表单：沿用已实现的 Dify式变量表单编辑器（必填/默认/下拉/说明）
  - **开场介绍来源策略**：默认从 Dify `opening_statement` 读取；后台允许“附加一段行业提示”（append-only），但不覆盖 Dify 的原文（避免双处配置混乱）。
- 运行时的“有效约束”= `min(Dify file_upload 限制, 后台配置限制)`，保证不会出现“后台说能传10个，但 Dify 只允许3个”的错配。

### 3) face：重构为“行业智能体桌面”（5张图落地）
- **左侧栏（图3/4/5）**
  - 新对话按钮（图4）
  - 历史话题列表（来自 Gate→Dify conversations）
  - 折叠功能区：文件/导出/设置等（完全受后台勾选控制）
  - 底部用户信息折叠（先做UI骨架，功能逐步补齐）
- **主对话区（图2）**
  - 顶部模板选择区（图1：折叠/展开，卡片化）
  - 消息流
  - 底部输入区：附件按钮（+或附件图标）+ 输入框 + 发送
- **开场介绍（你强调的重点）**
  - 进入某个会话/新会话且消息为空时：先显示一条“系统卡片”渲染 `opening_statement`（来自 Gate 代理的 `/v1/parameters`），并可同时展示 `suggested_questions`（若 Dify 返回且启用）。该卡片会随着消息滚动自然上移。
- **彻底移除用户端 JSON/高级调试**
  - 用户端不显示 RawRequest、conversation_id 手填等；这些保留在管理员后台。

### 4) HomePanel 的具体修改（你点名的 div）
- “配置版本：0”改为：
  - 当前版本：`V1.0.2602`
  - 配置版本：`updated_at`（0 显示“未配置/默认”）
  - 主机连接：网关地址 + 健康状态（复用 health 探测）
- 说明文案改为：`说明：显示版本信息和主机连接情况`

## 文档回写要求（你要求写入并对齐功能性部分）
我会把以上“5张图对应的 UI 区块 + Dify API 对齐表 + 后台约束编排原则”写入并更新：
- 《通用Dify-API低代码前台（浏览器端）+后台编排：按勾选生成窗口与功能菜单.md》
并同时对齐其“功能性部分”：
- 明确哪些能力来自 Dify `/v1/parameters`（opening_statement、file_upload、user_input_form…）
- 明确哪些能力由后台补充（模板卡片、附件分类/业务必填约束、行业提示 append）
- 明确哪些能力只允许后台可见（RawRequest/调试）

## 分阶段落地（避免大改崩盘）
1) Gate 先补齐 `/v1/parameters` + conversations/messages 代理；face 先接入开场介绍与话题列表（最关键的“对齐 Dify 前端能力输出”）。
2) face 完成“5张图”的整体布局替换（侧边栏+模板区+对话区+附件）。
3) Admin Studio 增强模板与约束配置，并让所有前台按钮/对话框受勾选控制。
4) 按《工程竣工资料.md》将行业模板落地为可用配置（上传→对话/工作流→结果/导出）。

## 需要你确认的两点（避免后面返工）
- 1) “开场介绍”的优先级：是否同意 **以 Dify opening_statement 为主，后台只允许追加行业提示**（不允许覆盖）？
- 2) 会话操作：第一版只做“新对话 + 列表 + 进入 + 历史加载”，重命名/删除放第二版，同意吗？