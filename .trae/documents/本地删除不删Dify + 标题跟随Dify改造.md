## 结论（按你的两条修正）
- 删除：只做 Gate 侧软隐藏（tombstone），**不返回“空 messages 列表”**，而是对已删除会话的 messages 请求返回明确 404。
- 不做“恢复入口/取消隐藏”功能（按你说的不需要）。
- 重命名：前端保留重命名入口，并通过 Gate 调用 Dify 的改名接口，保证后台与前台一致。

## 目标行为（用户感知）
- 用户删除的会话：立刻从列表消失，并且之后刷新/重登/换设备都不会再出现。
- Dify 后台保留该会话与消息（用于后续数据应用）。
- 历史标题：默认严格展示 Dify 返回的 `conversation.name`；用户改名后 Dify 侧也变为该名字。

## Gate 改造
### 1) 新增 tombstone 表（SQLite）
- `conversation_tombstones(customer_user_id TEXT, conversation_id TEXT, deleted_at INTEGER, PRIMARY KEY(customer_user_id, conversation_id))`
- 作用：记录“对该 customer_user_id 隐藏的会话”，从而做到跨设备一致。

### 2) 删除接口语义：改为“写 tombstone”，不删 Dify
- `DELETE /v1/conversations/{id}`：
  - 鉴权/限流通过后：写入 tombstone（幂等）
  - purge Gate 的缓存（conversations/messages/snapshot）
  - SSE 发 `conversation_deleted`（表示“该租户已隐藏”）
  - 返回 204
- 明确：不再向 Dify 发 `DELETE /v1/conversations/{id}`。

### 3) 下发过滤：保证“不会再出现”
- `GET /v1/snapshot`：拿到 Dify 的 `conversations.data` 后，过滤掉 tombstone 里的 conversation_id，再返回。
- `GET /v1/conversations`：从简单透传改为“透传→过滤→返回”。

### 4) 已删除会话的 messages 请求：返回 404（不返回空列表）
- `GET /v1/messages?conversation_id=...`：
  - 若 conversation_id 在 tombstone：直接返回 404 `{ error: "conversation_deleted" }`
  - 否则按原逻辑代理 Dify。
- 目的：避免误导上层“会话还在只是没消息”。

### 5) 重命名同步到 Dify
- 新增 Gate 端点：`POST /v1/conversations/{conversation_id}/name`
  - 入参：`{ name: string }`
  - Gate 自动补齐 `user=customer_user_id`，并调用 Dify 的会话改名接口：
    - `POST /v1/conversations/{conversation_id}/name`
    - body：`{ user, name, auto_generate: false }`（Dify 官方接口）
  - 成功后 purge conversations/snapshot 缓存，并 SSE 发 `conversation_renamed`（携带 id/name）

## Face 改造
### 1) 历史标题来源：完全以 Dify 为准
- 左侧列表展示统一用 `conversation.name`（Dify 返回什么展示什么）。
- 移除“从第一句推断标题/本地覆盖”链路，避免出现与 Dify 不一致的标题。
- 对 Dify 的占位标题（例如 new conversation）：不再把整条会话隐藏（否则用户会觉得“记录消失/又出现”）。

### 2) 重命名（保留 UI，且与 Dify 同步）
- 用户确认重命名（Enter/Blur）时：
  - 前端先乐观更新列表显示（体验快）
  - 调用 Gate `POST /v1/conversations/{id}/name`
  - 成功：以返回的 name 刷新；失败：回滚并提示一次

### 3) 删除（保持“前台快、后台确认”）
- 继续乐观删除：点击后立即消失。
- 调用 Gate 的 tombstone 删除接口；失败则回滚。
- 因 Gate 下发过滤，后续同步不会再把它拉回来。

### 4) 404 conversation_deleted 的体验
- 当用户正打开某会话时，后台同步/点击历史导致请求 messages 返回 404：
  - 前端提示“该会话已删除”并自动回到新对话/列表（避免卡死/报错）。

## 自检与验收
- Gate selftest 增补：
  - 删除后 `/v1/snapshot` 与 `/v1/conversations` 不再包含该会话
  - 删除后 `GET /v1/messages?conversation_id=...` 返回 404 conversation_deleted
  - 重命名后 `/v1/conversations` 返回的新 name 与调用一致
- Face 冒烟：
  - 删除：立即消失，刷新/重登不再出现
  - 重命名：立即显示，刷新/换设备一致（Dify 侧一致）

## 交付物
- Gate：tombstone 表 + 删除语义改造 + 下发过滤 + messages 404 + rename 代理端点 + SSE 事件 + 自检
- Face：标题规则调整 + 重命名走 Gate 同步 + 删除保持乐观 + 404 提示处理
- 文档：在《工程竣工资料.md》补一段“删除=软隐藏（不删 Dify）、重命名=同步 Dify、messages 对已删会话返回 404”的约定