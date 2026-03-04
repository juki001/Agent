## 关键回答：无固定IP是否能“主动推送”？
- 能。这里的“推送”不是 Gate 主动去连 Face（那需要客户端可达地址），而是 **Face 主动连 Gate 并保持长连接**（SSE/WebSocket/长轮询）。
- 动态公网 IP/NAT 不影响：TCP 连接由 Face 发起，Gate 只是在这条已建立连接上写事件。
- 若企业代理/网络策略禁用长连接，则退化为长轮询（Face 仍是发起方）。

## 总体目标（按生产拓扑）
- Face↔Gate（公网）：低频批量为主、弱网可恢复、UI 不“无限加载中”。
- Gate↔Dify（内网）：允许批量拉取与缓存，但用削峰/聚合保护 Dify。
- Face 形成“前台展示 + 浏览器内数据协调层（前端后台）”：统一缓存/并发合并/退避重试/事件订阅，避免组件各自 fetch。
- 顺手清理不必要/重复逻辑，减少维护面。
- 把所有环境变量在文档末尾做“含义+默认值+示例+使用场景”注释，确保可运维。

## 分段补齐架构（每段可自检）

### 段1：Gate→Face 事件通知通道（SSE）
**实现内容**
- 新增 `GET /v1/events`（text/event-stream），使用现有 session token 鉴权，按 `customer_user_id` 隔离订阅。
- 事件只传“轻量通知”，不传大数据：
  - `event`：conversation_created/conversation_deleted/conversation_updated/message_appended/config_updated
  - `conversation_id`（可选）、`rev`（递增版本）、`ts`
- Gate 在“确定发生变化”的写路径 emit：
  - 删除会话（已实现 DELETE）→ emit conversation_deleted
  - chat-messages / workflows/run 完成 → emit message_appended 或 conversation_updated
  - runtime_config 更新（admin 写配置）→ emit config_updated
- 连接与资源保护：
  - 每个 session/device 最大 1~2 条订阅连接；超限拒绝
  - keepalive：定期发送 `: ping\n\n` 防止中间层断开

**自检**
- 扩展 gate/selftest.py：
  - 建立 /v1/events 订阅
  - 触发一次 delete conversation
  - 断言 SSE 收到对应事件

### 段2：Face 数据协调层接入事件（“前端后台机制”）
**实现内容**
- 在 Face 的数据协调层增加 EventCoordinator：
  - 建立 EventSource 连接到 `/v1/events`
  - 维护 last_rev（断线重连可带 since_rev 或 Last-Event-ID）
  - 事件合并去重：500ms 内多事件合并为一次刷新
- 收到事件后的动作策略：
  - conversations 变化 → 调一次 `GET /v1/snapshot`（低频批量）
  - 指定 conversation_id 变化 → 优先刷新该会话 messages（可选）
- 弱网策略：断线指数退避重连；重连失败时不影响用户本地缓存浏览。

**验收点**
- 不需要定时轮询；UI 仍能在变更发生后“自动同步”。
- 断网/弱网下不会卡死在加载中（用本地缓存+同步中提示）。

### 段3：生产化补齐（把前文“需要补齐的”落到可配置与可验收）
**安全与边界**
- CORS 白名单：新增 `GATE_ALLOWED_ORIGINS`（逗号分隔域名），生产禁用 `*`。
- Admin 安全：
  - 强制提示修改默认密码；支持通过 env 覆盖
  - 可选：将 /admin 绑定到内网或独立域名（文档给部署建议）
- 限流与并发隔离：新增按 customer/session 维度的简单限流（读写分开配置）。

**资源与稳定性**
- 上传改造路线：保留当前上限控制，下一段升级为流式转发/落盘中转（避免峰值内存）。
- 缓存策略：把“满则全清”升级为 LRU（仍零依赖可实现），并增加命中率/上游耗时日志开关。

### 段4：清理不需要功能与重复逻辑（顺手做）
- Face：移除已被数据协调层替代的本地缓存/重复拉取逻辑、无用状态与无用请求。
- Gate：清理重复的 headers/重复的 user 覆写分支、零散的缓存键构造代码（归并为单点）。
- 文档：删除/合并过时的说明（例如与现实现不一致的超时/TTL表述）。

## 环境变量文档补齐（你要求的“谁都能用”）
**做法**
- 在每份出现环境变量的文档末尾追加“环境变量附录”，包含：
  - 变量名、默认值、作用、典型场景、示例值、错误配置的后果
  - 本地调试 vs 生产公网 vs 云内网（Gate↔Dify）三套示例

**覆盖范围**
- Gate（GATE_*）：监听、DB、Admin、Token TTL、上游超时、上传上限、默认 Dify 地址、缓存 TTL/容量、CORS 白名单、限流。
- Face（VITE_*）：默认 Gate 地址、请求超时、后台控制器开关与 TTL、（新增）事件订阅开关/重连参数。

## 交付物与验收
- 代码：Gate events + Face event coordinator + 生产化配置项 + 清理。
- 自检：gate/selftest.py 覆盖 snapshot + delete + SSE events；face 通过 check/lint。
- 文档：
  - 《工程竣工资料.md》补“公网/内网分工、事件通知+快照拉取、环境变量附录”。
  - 《Gate+通用Dify-API…》与《Face-Gate-Dify公网/内网协同…》末尾追加环境变量附录与示例。

## 决策说明：为何“事件通知+快照拉取”
- 既解决“公网不适合频繁互动”的问题，又避免让 Gate 承担对公网广播大量数据的成本；同时最大化利用 Gate↔Dify 内网优势（批量/缓存/聚合）。