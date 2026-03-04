## 定稿策略：下发 customer_user_id 后无需人工放行，同时可限制在线设备数

我建议把它写成 **默认策略**（可在后台配置扩展），既保证“傻瓜极致”的上手体验，又能在未计费阶段控制滥用。

---

## 定稿策略（写死默认值，可扩展）

### 1) customer_user_id 的性质
- customer_user_id 是“客户标识”，可以公开，不作为密码。
- 真正的访问控制依赖 Gate：allow_token + 设备配额 + 令牌。

### 2) 终端放行规则（默认）
- 默认不做“设备级人工放行”（不走 pending），避免客服负担。
- 同时支持“在线设备数配额”：auto_allow_devices 作为同时在线设备上限；超过上限时新设备登录会自动挤下线旧设备。

### 3) 仍保留客户级总开关
- allow_token（客户级）= false 时，即使是前 3 台也不能放行。

---

## 终端与 Gate 的交互流程（保持极简，不增加现场操作）

### 首次登录（终端只输入 2 项）
- 输入：customer_name + customer_user_id（网关地址默认写死，可选手动覆盖）
- 终端提交 device_id（自动生成）

Gate 处理：
1) 校验 allow_token
2) 记录/更新 device_id（用于审计与风控扩展）
3) 若设置了在线设备上限且已达到上限：自动撤销最旧会话（挤下线旧设备）
4) 返回 session_token

### 人工放行
- 默认不启用该流程（避免客服负担与误解）。

---

## Gate 数据模型（最小变更、最小联调复杂度）

customers 表
- customer_user_id（PK）
- customer_name
- dify_api_key / dify_base_url(内网)
- allow_token（客户总开关）
- auto_allow_devices（默认 1）

devices 表
- device_id（PK）
- customer_user_id（FK）
- status（allowed/pending/blocked）
- first_seen_at / last_seen_at

sessions 表
- session_token_hash
- customer_user_id
- device_id
- expires_at（短 TTL，默认 15 分钟）

usage_ledger 表
- customer_user_id
- device_id
- endpoint
- file_count / bytes_in/out / token（可取到则记）

---

## Dify 与内网部署（你的特殊情况继续沿用）
- 仅 Gate 对公网开放（HTTPS 443）
- Gate 用 Dify 内网地址调用 Dify API（Authorization 用该客户 dify_api_key）
- Gate 强制覆盖 Dify 请求体 user=customer_user_id（满足 Dify 的 user 唯一约束）

---

## 我将写入《工程竣工资料.md》的内容（确认后执行）

1) 解释 customer_user_id 可公开、不能当密码；访问控制在 Gate。
2) 固化“前 3 台自动放行，第 4 台起人工审核”的默认策略（可扩展）。
3) 固化 Gate 的 customers/devices/sessions/usage_ledger 最小表与后台 UI。
4) 固化桌面“傻瓜极致”体验：默认写死 gateway_base_url，仅输入 customer_name + customer_user_id 即可使用。
5) 固化联调 checklist：任意终端登录均可获取 session_token；allow_token 关闭后立即阻断。

确认后我将退出计划模式并开始把以上内容写入 MD。
