## 现状核验：Gate 从 Dify 能拿到什么（数据与类型）
### Gate 当前已透传/改写的 Dify API
- GET /v1/parameters：原样透传（不强制 user）。[gate.py](file:///e:/VScoderPY/Agent/gate/gate.py#L574-L583)
- GET /v1/conversations：强制把 query 里的 user 覆写为 `customer_user_id`。返回体不改写。 [gate.py](file:///e:/VScoderPY/Agent/gate/gate.py#L576-L583)
- GET /v1/messages：同上，强制 user。返回体不改写。
- POST /v1/chat-messages：强制 body.user；response_mode=streaming 时透传 SSE（text/event-stream）；blocking 时透传 JSON。
- POST /v1/workflows/run、GET /v1/workflows/run/{id}：透传。
- POST /v1/files/upload：透传 multipart，并强制 user。
- DELETE /v1/conversations/{id}：转发 Dify `DELETE /v1/conversations/{conversation_id}` 并携带 body `{user: customer_user_id}`，成功后会失效 Gate 的 conversations/messages 缓存。

### Dify 文档层面的响应结构（用于对齐类型）
- Conversations 列表：`{ limit, has_more, data: [{ id, name, inputs, status, introduction, created_at, updated_at }] }`（字段可能随版本略有差异，但 id/name/时间戳稳定）。来源：Dify Get Conversations 文档。
- Delete Conversation：DELETE /conversations/{conversation_id}，body 必须带 user，成功 204 No Content。来源：Dify Delete Conversation 文档。
- Chat messages（blocking 示例）：返回包含 `conversation_id/message_id/answer/created_at/metadata` 等。来源：Dify Send Chat Message 文档。

### 我们对“Gate↔Dify 数据理解”的结论
- Gate 现在基本是“**身份与安全边界 + 轻量缓存 + streaming 透传**”，并未改写 Dify 的业务数据结构。
- 因此“数据内容/类型是否正确”的关键在于：
  1) 这些 Dify 响应结构是否在 Face 里被**稳定解析**（而不是只取 query/answer 两个字段）
  2) streaming 事件流是否被 Face 作为“**流程事件**”而不是“**对话文本**”正确消费

## 目标：把 Face 拆成“前台（展示）+ 后台（数据与管理）”，成为系统调节器
### 为什么需要 Face 内的“后台能力”（仍在浏览器内）
- 你的部署拓扑是：Face↔Gate 公网、Gate↔Dify 内网。
- 所以 Face 不能像现在一样“UI 组件随手就 fetch”，这会导致：
  - 公网 RTT 抖动→UI 卡在加载中
  - 多组件重复请求→Gate 压力上升→间接放大 Dify 压力
- 解决方式是：在 Face 内部建立一个“数据协调层”（等价于前端的后台）：
  - 统一请求、统一缓存、统一重试/退避、统一并发合并
  - UI 只订阅状态与渲染（纯展示层）

## Face↔Gate 通信策略（按未来公网，而不是本地调试）
### 推荐组合（不是二选一）
- **低频 + 批量（用于历史/列表/参数）**
  - 启动：读本地缓存立即渲染 → 后台打一枪对齐
  - 手动刷新：强制打一枪对齐
  - 严格禁止定时高频轮询列表
- **少连接（用于活跃任务）**
  - 只有在“生成标书/跑流程”时保持 1 条 SSE 连接
  - 任务结束立即关闭，避免公网长期连接带来的中间设备断连/代理缓存问题

### 超时策略（公网友好）
- 把 Face 请求超时从固定值改成：
  - 全局可配置（`VITE_FACE_HTTP_TIMEOUT_MS`）
  - 且按接口分级：parameters/conversations 短一些、messages 稍长、streaming 不设硬超时但要有断线重连策略（按 task_id/workflow_run_id 兜底）。

## Gate↔Dify 内网策略（高带宽，但要保护 Dify）
- 继续以 Gate 为“缓存与削峰”边界：
  - conversations/messages/parameters：TTL cache + 写操作精准失效
  - 允许 Gate 端做批量分页抓取（利用 last_id/sort_by），把 Dify 细粒度 API 汇总为 Gate 的“快照/增量”接口

## 具体实现（分段交付）
### 段1：数据契约核验与类型落地（先把“能拿到什么”写死）
- 在 Face 定义 Dify 侧响应的 TS 类型（Conversations/Messages/Parameters/Streaming events），并加运行时安全解析（schema guard，避免因为字段缺失导致 UI 抖动）。
- 在 Gate selftest 中补齐：
  - conversations/messages/parameters 的字段断言
  - streaming event 的最小断言（至少能拿到 conversation_id/workflow_started 等事件）

### 段2：Face 数据协调层（把 Face 变成调节器）
- 新增一个 DataCoordinator（放在 src/state 或 src/lib）：
  - in-flight 合并（同一 key 的请求只发一次）
  - 本地缓存（话题列表 + 每话题消息 + parameters）
  - 指数退避与抖动（只对 GET/只读接口）
  - “stale-while-revalidate”：先展示缓存，再后台对齐
- UI 组件改造：
  - RuntimeShell/ChatConsole 不再直接拉取列表/历史
  - 只从 store 读取数据与加载状态，触发 coordinator action（refresh/delete/select）

### 段3：Gate 聚合接口（降低公网交互次数）
- 新增 `GET /v1/snapshot`（示例）：一次返回 parameters + conversations（limit）+（可选）当前会话 messages(前 N 条)
- Face 启动只请求 snapshot，其他细粒度请求按需发生

### 段4：稳定性与体验
- streaming 的断线兜底：断线后用 workflow_run_id 拉取结果/状态，避免用户看到“卡死”。
- 历史与列表 UI：把“加载中”改为“同步中”，避免空白抖动。

## 验收与自检
- Face：启动离线/弱网不再永久加载；菜单/删除不影响当前话题；历史秒开且后台静默对齐。
- Gate：selftest 全通过；删除会话会同步失效缓存；snapshot 返回字段稳定。

## 你关心的问题的直接回答
- Face↔Gate（公网）应以“低频批量”为主，减少往返与失败面；只在执行任务时用 1 条 SSE 长连接。
- Gate↔Dify（内网）可以做批量抓取与缓存，但必须由 Gate 做削峰（TTL/失效/分页），避免 Dify 管理面被高频击穿。