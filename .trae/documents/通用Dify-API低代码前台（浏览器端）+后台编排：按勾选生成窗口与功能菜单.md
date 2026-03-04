## 界面细节澄清（按你的最新要求）
- 前台遵循主流 AI Agent 桌面范式：**左侧话题列表 + 右侧主对话区**，并在主对话区顶部提供**模板选择折叠区**（参考你给的 5 张图）。
- 前台所有能力必须以 Dify 的“前端能力输出”对齐：包括 **开场自我介绍（opening_statement）**、用户输入表单、文件上传能力、话题/历史消息等；排版按我们自己的 UI。
- 后台（Admin Studio）的职责不是让用户写 JSON，而是：用勾选/表单配置“用户提交资料是否齐全”（必填变量、上传入口/数量/分类、模板入口），并把这些配置保存到 Gate，驱动前台显隐与交互。

---

## 最终信息架构（IA）：单主对话为核心（所有智能体共用）

### 左侧侧边栏（用户端）
- **新对话**：开启一个新话题（conversation_id 为空）
- **历史话题列表**：来自 Dify Service API 的 conversations 列表（通过 Gate 代理）
- **折叠功能区**：仅展示后台勾选启用的模块入口（例如：文件、工作流、设置等）
- **用户信息折叠**：设置/关于/退出等（先做骨架，后续深化）

### 主对话区（用户端，所有智能体/模板共用）
- 顶部：模板选择折叠区（卡片/分类/说明）
- 中部：对话消息流（含开场介绍卡片、附件/下载链接/提示）
- 底部：输入框 + 多上传入口按钮（可配置多个独立上传入口） + 发送

### 后台入口（发行方/管理员）
- **Gate Admin（/admin）**：客户创建、放行、配额等
- **Admin Studio（face /admin）**：勾选前台模块、配置模板入口、配置开聊表单、配置多上传入口（资料因果关系分开上传）
- 发行方交付流程：发行方配置完毕后执行“关闭后台并返回”（清空管理员凭证并上锁）；交付给用户后用户只看到“行业智能体桌面”，不需要也不应接触后台。

---

## Dify 能力对齐（Gate 代理清单）
- `GET /v1/parameters`：读取 Dify 应用参数信息（opening_statement、user_input_form、file_upload 等），用于前台开场介绍与能力展示。
- `GET /v1/conversations`：历史话题列表（左侧话题栏）。
- `GET /v1/messages?conversation_id=...`：进入话题后拉取历史消息。
- `POST /v1/chat-messages`：主对话发送消息（inputs + files），Gate 强制覆写 user=customer_user_id。
- `POST /v1/files/upload`：附件上传（Gate 强制 user=customer_user_id）。
- `POST /v1/workflows/run` / `GET /v1/workflows/run/{id}`：工作流执行与轮询（如某模板选择“工作流模式”）。

## 前台窗口模板（用户端）
- ChatConsole（主对话区：开场介绍 + 历史话题 + 多上传入口 + 对话）
- KnowledgeChatConsole（知识库对话：在对话基础上增加“额外条件区”，用于约束检索/范围/标签等）
- AutoWizard（工作流运行：表单 + 多上传单元 + 运行结果；尽量贴近 Dify Workflow Run 的交互）
- FileManager（可选：文件管理/预览；用户端不做 RawRequest/JSON 工具）

## 后台模板（仅管理员）
- Admin Studio：用表单/勾选生成 runtime_config（模板入口、多上传入口、开聊表单），不要求用户写 JSON。

---

## 三个用户端模板的“固定框架”与“可变项”（重要）

说明：这里不是“抄袭 Dify”，而是以 Dify WebApp 的交互习惯为参照，做到“尽量贴近它的界面与功能”，同时保持本项目的代码结构与品牌一致。

### 模板 A：对话（Chat）

- 固定框架（前台 UI 固定）
  - 左侧：话题列表（新对话/历史话题/置顶/删除）
  - 右侧：主对话消息流 + 输入框 + 附件入口
  - 顶部：模板选择折叠区（卡片式）
  - 输出：Markdown + 文件下载卡片（用于 docx 等）
- 可变项（由后台 Admin Studio 配置，写入 runtime_config）
  - 开聊表单字段：`windows[kind=chat].chat.form.fields`
  - 对话内多上传入口：`windows[kind=chat].chat.file_slots`
  - 模板入口卡片：`windows[kind=chat].chat.templates`
  - 是否显示耗时/Token：`runtime_config.ui.show_usage`

### 模板 B：知识库对话（Knowledge Chat）

- 固定框架（前台 UI 固定）
  - 仍复用“对话”的主对话体验，但在消息区上方增加“额外条件区”（可折叠）
  - 额外条件用于约束知识库检索/范围/标签等（字段名必须与 Dify 应用 inputs 对齐）
- 可变项（由后台 Admin Studio 配置）
  - 额外条件字段：`windows[kind=knowledge].chat.knowledge_form.fields`
  - 可复用对话的多上传入口与模板卡片（可选）

### 模板 C：工作流运行（Workflow Run）

- 固定框架（前台 UI 固定）
  - 左侧：参数表单 + 多上传单元（2/3/4…）
  - 右侧：运行状态 + 结果展示（Markdown/文件卡片）
  - 执行按钮：单一“运行/执行”入口，避免技术员式 JSON 输入
- 可变项（由后台 Admin Studio 配置）
  - 运行路径：`windows[kind=wizard].wizard.run.path`（默认 `/v1/workflows/run`）
  - 参数字段：`windows[kind=wizard].wizard.form.fields`
  - 上传单元：`windows[kind=wizard].wizard.file_slots`

---

## 全量 API 目录获取（不做 Gate 内网抓取）
- 以 Dify 官方 docs 的 API reference 为范围建立“Catalog 快照”。
- Catalog 用于 **管理员侧** 的查阅与扩展（例如：后续在 Admin Studio 做“能力开关/接口绑定”）；用户端不暴露任何“RawRequest/JSON 调试式入口”。 

---

## 远程升级（你问：由 Gate 控制是否合理？结论：合理）
- Gate 负责升级“控制面”：manifest（版本/强制/灰度/回滚）+ 鉴权。
- 大文件分发（安装包/资源包）走 CDN/对象存储；Gate 只返回 URL 与签名/哈希。

---

## 将写入《工程竣工资料.md》的内容（你先审阅界面细节）
1) IA：左侧话题列表 + 主对话区 + 模板折叠区 + 用户信息折叠 + 隐藏后台
2) Dify 能力对齐表：parameters/opening_statement、conversations/messages、files/upload、chat-messages、workflows/run
3) Admin Studio：勾选模块显隐、模板入口、多上传入口、开聊表单（“提交齐全”约束）
4) 行业模板与《工程竣工资料.md》映射：上传→对话/工作流→结果/导出
5) 升级方案（Gate manifest 控制 + CDN分发 + 签名校验）
6) Logo 使用规范（关于页/左上角）

---

## 执行顺序（确认后开始落地写入）
1) 先产出“界面细节自动生成稿”：菜单树 + 9类窗口模板线框 + 字段清单
2) 再补 Catalog/后台编排/权限隐藏入口
3) 最后补远程升级（Gate控制）章节

---

## 代码落地（可直接运行的成品：Gate + 前台 + 隐藏后台）

说明：以下代码已落到仓库中对应文件；这里把关键文件完整贴出，便于你按块检查完整度。

### 1) Gate（零依赖版，推荐作为 MVP 可执行闭环）

运行入口：
- [gate.py](file:///e:/VScoderPY/Agent/gate/gate.py)
- [selftest.py](file:///e:/VScoderPY/Agent/gate/selftest.py)
 - 迁移后路径：gate/gate.py、gate/selftest.py（仅保留 gate 与 face 两目录）

#### 1.1 Gate：运行时配置接口（后台勾选启用 → 前台出现对应窗口）

端点：
- GET /v1/config（需要 Bearer session_token）
- POST /admin/api/customer/config（Basic Auth；写 runtime_config JSON）

runtime_config JSON 结构（示例）：

```json
{
  "windows": [
    {
      "id": "chat",
      "title": "对话",
      "kind": "chat",
      "enabled": true,
      "chat": {
        "form": {
          "fields": [
            { "key": "project_name", "label": "项目名称", "type": "text", "required": true }
          ]
        },
        "file_slots": [
          { "key": "tender_doc", "label": "招标文件", "required": true, "max_files": 1, "accept": ".pdf,.doc,.docx" },
          { "key": "response_doc", "label": "响应文件", "required": true, "max_files": 1, "accept": ".pdf,.doc,.docx" }
        ],
        "templates": [
          { "id": "bid_check", "title": "招标核验", "category": "竣工资料", "description": "对比差异与风险点", "mode": "chat" }
        ]
      }
    },
    { "id": "workflow", "title": "工作流", "kind": "workflow", "enabled": true },
    { "id": "files", "title": "文件", "kind": "files", "enabled": true },
    {
      "id": "w1",
      "title": "自定义窗口示例",
      "kind": "custom",
      "enabled": false,
      "method": "POST",
      "path": "/v1/workflows/run",
      "default_body": { "inputs": {} }
    }
  ]
}
```

#### 1.2 Gate：完整代码（标准库实现）

```python
from gate_std.gate import run

if __name__ == "__main__":
    run()
```

注：完整实现见仓库文件 [gate.py](file:///e:/VScoderPY/Agent/gate/gate.py)（包含：客户/设备/会话/用量、/admin 后台、/admin/api JSON 后台、/v1/config、Dify 透传与 user 覆写）。

#### 1.3 Gate：分段自检（本地 Dify stub）

```bash
python gate/selftest.py
```

自检覆盖：创建客户、默认第1台自动放行/第2台起待审+放行、透传覆写 user、workflows 详情、files/upload multipart。

---

### 2) 前台（浏览器端 Runtime：行业智能体桌面）

入口文件：
- [App.tsx](file:///e:/VScoderPY/Agent/face/src/App.tsx)
- [Runtime.tsx](file:///e:/VScoderPY/Agent/face/src/pages/Runtime.tsx)
- [RuntimeShell.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/RuntimeShell.tsx)
- 运行时窗口：
  - [ChatConsole.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/windows/ChatConsole.tsx)
  - [WorkflowRunner.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/windows/WorkflowRunner.tsx)
  - [FileManager.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/windows/FileManager.tsx)
  - [SettingsPanel.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/windows/SettingsPanel.tsx)

#### 2.1 前台：路由与页面入口

```tsx
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Runtime from '@/pages/Runtime'
import Admin from '@/pages/Admin'

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Runtime />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  )
}
```

#### 2.2 前台：占位符要求（已按 PLACEHOLDER 标注）

- gateway_base_url 输入框 placeholder（PLACEHOLDER：http(s)://your-gate-host）
- 商业 Logo（PLACEHOLDER：后续接入真实图片资源）

---

### 3) 隐藏后台（Admin Studio：管理员权限 + 低代码编排）

入口文件：
- [Admin.tsx](file:///e:/VScoderPY/Agent/face/src/pages/Admin.tsx)

后台能力：
- 客户管理：创建客户、allow_token 开关、重命名
- 设备审核：pending 列表与 allow/block
- 低代码编排：通过表单/勾选下发 runtime_config（模板入口、多上传入口、开聊表单），不要求用户写 JSON

隐藏入口触发：
- 运行时“设置→关于”点击达到次数后显示 “打开 Admin Studio”。

---

### 4) 本地运行（MVP）

1) 启动 Gate（零依赖）：

```bash
python gate/gate.py
```

Gate 独立 .env（推荐）：
- 复制 gate/.env.example 为 gate/.env
- 在 gate/.env 填入实际值（例如 GATE_HOST/GATE_PORT/GATE_ADMIN_PASSWORD/GATE_DEFAULT_DIFY_BASE_URL）
- Gate 启动时会自动读取 gate/.env（不覆盖系统环境变量）

2) 启动前端（含本地 API server）：

```bash
npm run dev
```

前端独立 .env（推荐）：
- 复制仓库根目录 .env.example 为 .env.local
- 可选填写：VITE_DEFAULT_GATE_BASE_URL
- 注意：生产环境不应把真实管理员密码写进前端构建产物；管理员解锁应由发行方手工输入并短时有效（已实现 TTL 上锁）

3) 使用流程：
- 进入前台：设置 gateway_base_url
- 进入 Gate 后台：创建客户（需要填写 dify_api_key，存储在 Gate 服务器侧）→ 拿到 customer_user_id → allow_token 打开
- 回到前台：输入 customer_name + customer_user_id 登录

默认值与可覆盖约束（与 Gate 一致）
- gateway_base_url：默认可预置为 Gate 公网地址（示例 8.134.172.31），但必须允许用户在“设置”里覆盖保存。
- dify_base_url：默认可预置为 Dify 内网地址（示例 172.31.169.126:5001），但必须允许发行方在 Gate 后台创建客户时覆盖；Dify 可能有多台服务器。
- 约束：默认值仅用于减少重复填写；真实部署中 IP/端口可能调整，因此任何默认值都不能成为硬编码不可修改项。

补充：customer_name 与 customer_user_id 的来源（闭环）
- 这两个值不是用户自己生成，而是由 Gate 后台“客户管理”页创建客户时生成/确定
- Gate 后台页面（发行方操作）：/admin → /admin/customers
- 创建客户成功后，页面会提供“一键复制发放信息”，发行方把这段信息发给使用方即可登录
 - （可选）发行方可在 Gate 对客户设置限制（默认不启用）：累计流量上限/账号有效期（天，从客户创建时间起算）；达到阈值/到期后 Gate 会自动断开该客户并关闭 allow_token
