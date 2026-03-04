## 结论先说明（对你问题的直接回答）
- **“控制台/JUKI/智能体标题”放后台可改是正确方向**：它不应写死在前端；应由每个客户的 runtime_config（Gate 下发）驱动，发行方在 Admin Studio 配好后用户端自动显示。
- **你说“face 后台可通过 APIKey 连接后掌握 Dify app 输入/输出约束参数，从而约束后台对前台的控制项目”——这个理解是对的**：核心来源是 Dify `GET /v1/parameters`（opening_statement、user_input_form、file_upload、system_parameters 等），它就是“Dify 前端能力输出”的真源。
- **curl 示例代码**：对产品设计不是必需；它主要帮助开发/排错/对接。短期先不做“全量 curl 生成器”，只做“能力对齐 + 约束提示 + 简单示例”就能把系统跑顺。

## 现状定位（你截图对应代码点）
- 顶部左侧“TG / 控制台”当前写死在 [RuntimeShell.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/RuntimeShell.tsx#L92-L99)。
- 开场介绍卡片的“AI”字样与文案布局在 [ChatConsole.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/windows/ChatConsole.tsx#L400-L413)。
- 仓库已有可用商业图标位：`face/public/logo.png`（可先用它，后续替换为你的正式logo）。

## 下一步要做的改动（会直接落到代码）
### 1) 品牌与标题：全部改成“后台可配置”
- 在 runtime_config 增加一段统一的品牌配置，例如：
  - `runtime_config.branding = { app_title, logo_url }`
- Admin Studio 增加“应用标题/Logo地址”两项：
  - 默认标题：JUKI
  - 默认 logo：`/logo.png`（可改成你的商业图标 URL）
- RuntimeShell：
  - 左上角把 TG 换成 `<img src=logo_url>`
  - 把“控制台”替换为 `branding.app_title`
- ChatConsole：
  - 开场介绍卡片把“AI”换成同一个 logo

### 2) 开场介绍卡片：自适应居中排版
- 限定最大宽度（如 `max-w-2xl`），水平居中（`mx-auto`），在窄屏自动换行；保持文本 `whitespace-pre-wrap`。
- Logo 不拉伸：固定高度（如 40px），`object-contain`。

### 3) Admin Studio：把 Dify /v1/parameters 变成“可读的约束提示”（小白也看得懂）
- 已经能拉到 parameters（你现在在后台加载会看到摘要），下一步增强为“可执行建议”：
  - 若 Dify file_upload 关闭/未知：提示“该应用可能不支持上传，前台上传入口不会生效”。
  - 若 Dify 有 number_limits：提示“Dify 最多允许 X 个文件；你在后台配置的多入口合计/单入口上限会被限制到 X”。
  - 若 user_input_form 有必填项：提示“这些字段必须由前台表单或模板 inputs 提供，否则会 400”。
- 把现有后台文案改为“示例型说明”（每块配置下放 2~3 行“怎么填/填什么/例子”）：
  - file_slots：key 示例 `tender_doc_ids`、label 示例“招标文件”、max_files 示例 `1`、accept 示例 `.pdf,.doc,.docx`。
  - templates：给出“对话模板/工作流模板”的示例，以及“选择模板会把哪些 inputs 一起带过去”的说明。

### 4) 修复你提到的 HTTP_400（对齐 Dify 请求约束，并把真实原因显示出来）
- 发送 chat-messages 时：即使没有表单字段，也始终发送 `inputs: {}`（很多 Dify 实例要求该字段存在）。
- 当上游返回 400：把响应体里的 `message/detail/error` 等字段提取出来展示给管理员/发行方，避免只看到 `HTTP_400`。

## 验证方式（你本机实验环境）
- Admin Studio：加载客户→能看到 branding 配置项 + Dify 参数约束提示。
- Runtime：
  - 左上角显示 logo + 自定义标题（不再是 TG/控制台）
  - 开场介绍卡片居中、宽度自适应、logo 替换成功
  - 发一条消息不再 HTTP_400；若仍失败，会看到 Dify 返回的可读错误原因

通过以上改动，你就能把“标题/品牌/标签”全部收敛到后台配置，同时用 Dify 的 parameters 自动约束后台可配项，避免错配。