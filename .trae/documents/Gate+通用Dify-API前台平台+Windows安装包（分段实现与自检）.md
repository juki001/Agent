## 总体目标（按你的编程规划落地）
- 把《工程竣工资料.md》的功能拆成可编码模块与接口清单，方便“按功能段写代码”。
- 同步实现两套代码：Gate（云端）+ 通用前台平台（浏览器端/可封装桌面）。
- 每段代码尽量小粒度提交：每个模块都有自检脚本/单测/联调用例；每段完成即运行自检。
- 最终交付：Windows 可商业使用的安装包（EXE/MSI 形式之一）+ 自动升级机制（至少可升级模板/配置；可扩展升级客户端）。
- 生成一份项目 Skill：固化“分段编码→自检→打包”的工作流规范。

## 代码注释规则（响应你“每句代码都注释”）
- 对我们新写的 Gate/前台核心模块：逐段、逐关键行添加中文注释，并在关键逻辑处标注对应的“软件行规/安全规范”（鉴权、最小权限、输入校验、审计、限流、幂等）。
- 对第三方框架/脚手架生成代码：不逐行加注释（避免污染与维护成本爆炸），但会在入口文件与关键配置处做“段落级注释”。

## 第1步：再次全面阅读并优化MD（可编码的模块与分类）
- 输出一套“开发目录（Developer Index）”：
  - Gate 模块：身份与放行、会话令牌、Dify 透传、用量审计、后台Admin隐藏入口、配置下发、升级manifest
  - 前台平台模块：菜单IA、窗口模板体系（9类）、Catalog导入（官方范围）、Admin Studio（搜索/启用/菜单编排）、Runtime渲染、RawRequest兜底
  - 竣工资料集输出：export_plan生成/预览/落地归位/manifest
- 把每个模块都落成“接口清单 + 输入输出结构 + 错误码 + 自检用例”。

## 第2步：实现 Gate（分段实现+每段自检）
### 2.1 Gate 基础骨架
- 技术：FastAPI + SQLite（MVP）+ SQLAlchemy（或更轻的 sqlite3）
- 自检：启动健康检查 + 基本路由可达

### 默认值与可覆盖约束（部署基线）
- 默认值只用于“新装即用”，任何默认值都必须允许被覆盖（符合：.env 中值可以为空，为空时采用默认值）。
- 网关地址（gateway_base_url，给使用方/桌面端填）：
  - 默认示例：Gate 公网 IP 为 8.134.172.31（实际对外端口以部署为准，如 5171/8080/80）
  - 原则：使用方只连接 Gate，不直接连接 Dify
- 上游地址（dify_base_url，Gate 用来访问 Dify）：
  - 默认示例：Dify 内网 IP 为 172.31.169.126（示例端口 5001）
  - 原则：Gate 通过内网找 Dify；Dify 可不对公网开放
- 约束：部署中服务器与端口可能调整；因此默认值必须可通过 .env 或后台表单改写，且不会被写死为不可变常量。

### 2.2 身份与放行（默认无需人工放行；可配置同时在线设备数）
- customers/devices/sessions/usage_ledger 四张表
- allow_token、devices 记录
- 多终端：通过 auto_allow_devices 控制“同时在线设备数”；超过上限时新设备登录会自动挤下线旧设备（不走 pending 人工审核）
- 自检：模拟多个 device_id 登录可获得 token；allow_token 关闭后立即阻断

### 2.3 会话令牌（短TTL+心跳续期+下线失效）
- session_token（JWT或随机token+hash存库）
- heartbeat 刷新 last_seen
- revoke/禁用立即失效
- 自检：过期/撤销/禁用用例

### 2.4 Dify 透传（内网调用+覆写 user）
- 只暴露 Gate 公网；Gate 内网访问 Dify
- 透传端点先覆盖高频：chat-messages / workflows-run / workflow-run-detail / files-upload
- 强制覆写 body.user=customer_user_id
- 用量审计：bytes_in/out + file_count + 端点计数
- 自检：用 mock Dify（本地假服务）跑通透传与审计入账

### 2.5 Gate 后台（管理员权限；入口不隐藏，强调易用）
- 管理员登录（最小可用）：HTTP Basic Auth（浏览器明文访问 /admin 会弹出账号密码框）
- UI：客户管理、pending设备放行、客户删除、（可选）用量查看、（可选）客户运行时配置下发
- 默认可用（不做任何设置也能用）：
  - 默认账号：admin
  - 默认密码：change-me
  - 目的：确保“新装即用”，降低云端维护难度
- 默认密码风险提示（行业经验）：
  - 第一次登录后页面应提示“请修改默认密码”
  - 修改密码后启用新密码（建议落库保存或写入服务器环境变量并重启）
- 自检：非管理员无法访问后台；默认账号可登录；修改密码后旧密码失效

- Gate 后台闭环（发行方操作步骤，必须可在浏览器完成）
  1) 打开 Gate 后台首页：/admin（登录后应看到入口导航）
  2) 进入“客户管理”页：/admin/customers
  3) 在创建表单中输入：customer_name + dify_api_key（可选 dify_base_url），点击“创建客户”
  4) 系统自动生成 customer_user_id，并在页面提供“一键复制发放信息”
  5) 把 customer_name + customer_user_id + gateway_base_url 发给使用方（用于 face 登录）
  6) 在客户列表中用 allow_token 通断开关控制该客户是否允许登录
  7) 客户列表支持删除客户（删除会清空客户、设备、会话、用量记录，避免无效客户长期残留）
  8) 客户限制（默认不启用）：可设置累计流量上限与账号有效期（天，从客户创建时间起算）；达到阈值/到期后 Gate 自动断开并关闭该客户 allow_token

## 第3步：实现“通用Dify-API低代码前台平台”（浏览器端）
### 3.1 Runtime Console（前台）
- 固定 6 组菜单（你已确认）：首页/对话/工作流/文件/工具/设置
- Tab 工作区：每个API一个窗口
- 9类窗口模板：ChatConsole、WorkflowRunner、FileManager、ExportStudio、AutoForm、AutoTable、AutoDetail、AutoWizard、RawRequest
- 自检：每个模板至少一条“冒烟用例”（能渲染、能发请求、能展示响应/错误）

### 3.2 Admin Studio（后台编排；必须隐藏在桌面端内部）
- API目录搜索（全量catalog）
- 勾选启用 + 模板绑定 + 菜单编排
- 发行方（我）使用：admin 权限登录后进入后台编排，完成配置后“关闭后台控制器”
  - 关闭后：普通用户（使用方）无法在桌面端发现/进入后台（仅降低误入，不作为强安全边界）
  - 关闭后：仍可正常使用前台 6 组菜单功能
- 自检：启用/禁用后前台菜单立即生效（配置热更新）

### 3.3 Catalog（官方范围，全覆盖）
- 从官方 API reference 维护 catalog 快照（版本化文件+导入脚本）
- 规则：schema缺失则默认 RawRequest
- 自检：catalog覆盖率=100%（至少按官方清单数量对齐）

## 第4步：远程升级（Gate控制manifest）
- 升级拆三类：
  1) Web前台静态资源（刷新生效）
  2) 模板/窗口配置（Gate下发配置版本，前台热更新）
  3) 桌面壳升级（升级版）：manifest指向安装包URL+hash/签名
- Gate只做控制面：GET /update/manifest + 配置版本；大文件分发走对象存储/CDN（Gate不扛流量）
- 自检：模拟配置版本变更，前台无需发版即可更新菜单/模板映射

## 第5步：Windows安装包（商业可用）
- 优先路线（更稳）：Web前台 + 本地壳（WebView2）+ PyInstaller 打包成 EXE；再生成 Inno Setup/NSIS 安装脚本（若环境具备）
- 备选路线：纯浏览器模式（无需安装包）+ 可选桌面壳升级版
- 自检：
  - 安装/卸载
  - 首次启动导向（默认gate地址、可手动覆盖）
  - 与 Gate 联调成功（登录/对话/工作流/文件/导出）

## 第6步：生成项目 Skill（写入 .trae/skills）
- Skill 内容：
  - 分段开发顺序（Gate→前台→升级→打包）
  - 每段必跑自检清单（命令/预期输出/失败定位）
  - 版本发布与回滚原则（manifest与配置版本）

## 交付物（你审阅用）
- MD 已优化成“模块→接口→数据结构→自检用例”的开发索引
- Gate 代码 + 单测/联调脚本
- 前台平台代码 + 冒烟自检
- 远程升级manifest与配置热更新
- Windows安装包产物与构建脚本
- 项目 Skill（可复用的开发-调试-打包规程）

## 附录：环境变量（含示例）

说明：本项目的完整“含义/默认值/三套可复制示例”以 [工程竣工资料.md](file:///e:/VScoderPY/Agent/工程竣工资料.md) 的「附录A：环境变量与示例」为基线；这里给出 Gate/Face 最常用的最小集合，避免上线时不会配。

### Gate（云端）

- 基础：GATE_HOST、GATE_PORT、GATE_DB_PATH
- 管理：GATE_ADMIN_USERNAME、GATE_ADMIN_PASSWORD、GATE_ADMIN_SESSION_TTL_SECONDS
- 会话：GATE_TOKEN_TTL_SECONDS（生产建议 900）
- 上游：GATE_DEFAULT_DIFY_BASE_URL（内网）、GATE_UPSTREAM_TIMEOUT_SECONDS、GATE_UPLOAD_MAX_BYTES
- 缓存/削峰：GATE_PROXY_CACHE_TTL_SECONDS、GATE_PROXY_CACHE_MAX_ENTRIES
- 公网安全：GATE_ALLOWED_ORIGINS（生产必须配置为前台域名）
- 限流（可选）：GATE_RATE_LIMIT_READ_RPS / WRITE_RPS / BURST
- 事件（SSE）：GATE_EVENTS_KEEPALIVE_SECONDS / QUEUE_MAXSIZE / HISTORY_MAXLEN

示例（生产）：

- `GATE_ALLOWED_ORIGINS=https://console.example.com`
- `GATE_DEFAULT_DIFY_BASE_URL=http://10.0.0.10:5001`
- `GATE_TOKEN_TTL_SECONDS=900`

### Face（浏览器端）

- VITE_DEFAULT_GATE_BASE_URL（可留空运行时填写）
- VITE_FACE_HTTP_TIMEOUT_MS（公网建议 8000~20000）
- VITE_FACE_EVENTS（enabled/disabled）
- VITE_FACE_EVENTS_RETRY_MAX_MS
- VITE_FACE_ADMIN_CONTROLLER_DEFAULT / VITE_FACE_ADMIN_CONTROLLER_TTL_MINUTES
