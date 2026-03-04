## 目标与结论
- face↔gate（公网）：以“少交互、可恢复、用户无感”为第一原则；常规请求走低频增量同步，只有“生成/对话流式输出”才建立短期长连接（SSE）。
- gate↔dify（云内网）：允许更频繁/更大吞吐的数据拉取，但必须用缓存/去重/条件请求保护 Dify 的计算资源；把 Dify 的细粒度 API 聚合成面向 UI 的粗粒度接口。

## 交互形态（低频量大 vs 小量常连）
- 公网最佳实践不是纯“低频量大”，而是“低频 + 增量 + 可中断续传”。
  - 列表/历史：增量拉取（按 last_id/updated_at），ETag/If-None-Match（或 gate 自己算 hash）避免重复传输。
  - 生成/对话：仅在任务进行时开启 1 条 SSE 长连接；任务结束立即释放。
  - 文件：上传走单次大请求可以，但要有大超时/失败可重试；后续可以升级为分片/直传对象存储（可选）。

## 超时策略（按互联网部署假设重做）
- 把当前 face 固定 15s 改为“分场景、可配置、可恢复”的超时模型：
  - **连接/首包超时**（短）：避免卡在“加载中”。例如 5–10s。
  - **读/空闲超时**（长）：SSE/长任务需要，例如 60–180s 空闲无数据才断。
  - **总超时**：仅用于非流式接口（列表/历史/参数），对 SSE 不设总超时。
- 配置方式：face 用 VITE_* 环境变量；gate 用 GATE_* 环境变量。

## 同步与缓存分工（让 face 无感、让 Dify 省资源）
- face：
  - 启动优先读本地缓存（会话列表、最近会话消息、标题/置顶/隐藏），立即可用；后台“静默对齐”。
  - UI 显示从“加载中”改为：有缓存→“同步中…”，无缓存→“加载中…”，永不无限转圈。
- gate：
  - 作为“UI 后端”，吸收 Dify 细粒度 API：聚合、缓存、降频、合并请求。
  - 增加可控缓存：内存 LRU + 可选 SQLite 缓存（按 user+endpoint+query key），TTL 可配；删除会话/清空会话时联动 purge。

## Gate API 聚合设计（把 Dify 颗粒度映射到 gate）
- 新增/完善面向 UI 的接口（示例）：
  - GET /v1/ui/bootstrap：一次返回 parameters + conversations（可带 etag）+ 用户偏好（如隐藏/置顶建议仍在 face 本地）。
  - GET /v1/ui/conversations?since=...：增量更新。
  - GET /v1/ui/messages?conversation_id=...&since=...：增量更新。
  - DELETE /v1/conversations/{id}：已实现的删除继续完善（错误码、缓存 purge、幂等等）。
  - POST /v1/chat-messages：流式 SSE 透传已做，补“心跳/keepalive event”与更健壮的断线重连策略。

## 稳定性机制（公网必备）
- 重试与退避：列表/历史类请求使用指数退避（仅网络错误/超时），并设置短时间熔断，避免频繁打 gate。
- 并发合并：同一资源刷新只允许一个 in-flight；多次触发合并成一次（已做一部分，继续推广到消息拉取/参数拉取）。
- 可观测性：在 gate 增加最小指标（每 endpoint 命中缓存率/上游耗时分位），用于调优 TTL 与刷新频率。

## 分段交付与自检（每段可验证）
1) **超时配置化**：实现 face 的 connect/idle/total 超时拆分与 env 配置；对 SSE 单独策略；自检：模拟超时不再卡“加载中”。
2) **UI 聚合接口**：新增 /v1/ui/bootstrap 与增量接口；自检：1 次请求拿到启动所需数据。
3) **Gate 缓存升级**：从 TTL 内存缓存升级为 LRU+可选 SQLite 缓存；删除/改名等写操作触发 purge；自检：缓存命中与删除一致性。
4) **断线重连与无感同步**：face 用缓存启动+后台对齐+退避；自检：断网/弱网/恢复场景无抖动。

## 输出与文档
- 把“公网/内网分工、超时策略、缓存键设计、增量同步参数约定、自检方法”补写到《工程竣工资料.md》。

## 环境变量附录（含示例）

### Face（公网）

- VITE_DEFAULT_GATE_BASE_URL：默认 Gate 公网地址（可留空运行时填写）  
  - 示例：`https://gate.example.com`
- VITE_FACE_HTTP_TIMEOUT_MS：普通 HTTP 超时（毫秒）  
  - 公网建议：`8000~20000`，默认 `15000`
- VITE_FACE_EVENTS：是否启用 Gate SSE 事件订阅（enabled/disabled）  
  - 建议生产启用：用推送通知替代轮询
- VITE_FACE_EVENTS_RETRY_MAX_MS：事件断线重连的最大退避（毫秒）  
  - 示例：`10000`

### Gate（云端公网入口 + 云内网访问 Dify）

- GATE_ALLOWED_ORIGINS：CORS 白名单（逗号分隔）  
  - 生产必须配置为你的前台域名，禁止 `*`
- GATE_DEFAULT_DIFY_BASE_URL：Dify 内网地址  
  - 示例：`http://10.0.0.10:5001`
- GATE_PROXY_CACHE_TTL_SECONDS：GET 缓存 TTL（秒）  
  - 示例：`60`（减少重复打 Dify）
- GATE_RATE_LIMIT_READ_RPS / WRITE_RPS / BURST：读写分级限流  
  - 示例：`READ=10`、`WRITE=3`、`BURST=30`

完整清单与三套复制示例以《工程竣工资料.md》的「附录A：环境变量与示例」为基线。
