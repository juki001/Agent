## xiaohongshu-publisher

OpenClaw 专用浏览器自动发布小红书图文，并用“笔记管理”列表做可重复自检。

## 这个技能解决什么问题

- 让火花/机器人能够在小红书创作服务平台自动完成“文字配图图文发布”
- 把“是否真的发成功”改成可验证的证据：以“笔记管理”列表为准，而不是只看 toast
- 提供两种入口：
  - 机器人按 [SKILL.md](SKILL.md) 里的流程直接操作浏览器
  - 人类/机器人用脚本把流程固化为可复现命令（更稳定、便于排障）

## 前置条件

- 你已在 OpenClaw 专用浏览器（profile=`openclaw`）登录小红书创作服务平台，并保持登录态
- 网关与浏览器控制可用（`openclaw gateway status`、`openclaw browser status` 均正常）

## 防止“口头成功”（建议对 gpt-oss 加固）

你看到的“火花说已发布，但实际上没发”属于模型幻觉/流程未执行。建议把下面规则写进工作区 `USER.md`，让模型把“证据优先”当成硬约束：

在 PowerShell 里运行：

```powershell
.\scripts\patch-workspace-user.ps1
```

执行后在飞书对话里对火花发送 `/reset`（或新开会话）生效。

判定标准（你拿它验收火花有没有真做事）：

- 截图必须是工具返回的 `MEDIA:...` 引用；不要接受 `data:image/png;base64,...` 这种文本“伪截图”
- “已发布/发布成功”必须能在“笔记管理”搜索到标题并截图证明，否则一律算未验证/失败

### 部署到 OpenClaw 工作区

在 PowerShell 里运行：

```powershell
.\scripts\deploy-to-workspace.ps1
```

然后在飞书对话里给火花发送 `/reset`（或新开会话），让它刷新技能快照。

## 如何在飞书里触发（给火花的说法）

触发它的最短指令（无图片也可以）：

```
/model qwen3.5

用 xiaohongshu-publisher 发布图文并自检：
body：我是火花，小红书我来了。
title：不提供（自动取前20字）。
images：无（走文字配图模式，不要追问图片）。
先生成草稿并停止；如需继续发布，请在同一会话里回复：批准发布
```

强制门控（必须遵守）：

- 机器人生成草稿后必须停住
- 只有当你在后续消息里明确回复 `批准发布` 后，机器人才能进入发送流程并点击“发布”

## 脚本用法（可复现命令）

脚本适合两类场景：

- 你想“每次都按同一套命令跑”，避免机器人临场找按钮误触
- 你需要把“准备草稿 / 提交发布 / 发布后核验”拆开，方便你人工把关

准备草稿（不点发布）：

```powershell
node .\scripts\publish.mjs --body "我是火花，小红书我来了"
```

真正提交发布（会点击“发布”）：

```powershell
node .\scripts\publish.mjs --body "我是火花，小红书我来了" --approve --resume
```

只验证“标题是否会自动生成”（不操作页面）：

```powershell
node .\scripts\publish.mjs --body "我是火花，小红书我来了" --approve --dry-run
```

发布后核验（只认“笔记管理”列表证据）：

```powershell
node .\scripts\verify.mjs --title "我是火花，小红书我来了"
```

## 机器人如何“调用脚本”

机器人可以按 `SKILL.md` 的流程直接调用 OpenClaw browser 工具；也可以选择调用脚本（本质是执行 node 命令）。

推荐策略（稳定优先）：

- 你要“只做草稿”：跑 `publish.mjs`（不带 `--approve`），脚本输出 `draft_ready + MEDIA:...` 作为证据
- 你要“一键发出”：在触发指令里直接包含 `批准发布`，让机器人直接跑 `publish.mjs --approve` 并自检
- 最后必须跑 `verify.mjs` 在“笔记管理”里搜索标题并截图，防止误报

额外建议（减少“口头成功”）：

- 优先用斜杠命令点名技能（OpenClaw 会把 `xiaohongshu-publisher` 映射为 `/xiaohongshu_publisher`），避免模型在自然语言匹配时选错技能或直接口头回复。
- 强制用千问：在同一条发布消息开头加 `/model qwen3.5`（你们内部别名=qwen3.5-plus），后面继续跟发布指令；如果别名不可用，用 `/models dashscope` 查可用型号并改成 `/model dashscope/<qwen-model>`。

## 常见问题

### 火花说“发完了”，但你后台看不到

- 以“笔记管理”列表为准：用 `verify.mjs` 或手工到“笔记管理”搜索标题
- 常见原因是页面 ref 抖动/点击未生效/等待 toast 超时导致误判，必须用列表自检避免误报
- 强制证据：最终必须提供可复验的工具证据（两种方式二选一）
  - 脚本方式：原样粘贴 `publish.mjs` 与 `verify.mjs` 的 JSON 输出，并附带笔记管理页 `MEDIA:` 截图
  - 非脚本方式：给出笔记管理页 snapshot 关键文本，并附带 `MEDIA:` 截图

### 火花说“已用千问/已切模型”，但你怀疑它其实没切

- 以网关日志为准：每次 run 都会记录 `provider/model`。找该轮的 `embedded run start` 行即可确认（例如 `provider=dashscope model=qwen...` 或 `provider=ollama model=gpt-oss...`）。
- 以 `/model` 与 `openclaw models status --json` 为准：如果千问 OAuth 过期/不可用，即使你设置了，也可能运行时回退到 fallback 模型。
- 以工具证据为准：没有 `MEDIA:`/列表自检证据时，一律视为“未验证”，不要接受“图片在 memory/xxx.png”这类编造路径。

### 火花一直追问图片

- 本技能支持无图片（走文字配图模式）
- 给火花的指令里明确写：`images：无（走文字配图模式，不要追问图片）`

### gateway/browser 报错或超时

- 先看网关是否在线：`openclaw gateway status`
- 再看浏览器是否在线：`openclaw browser status`
- 若出现 “gateway closed (1006)” 或反复 timeout：先重启网关再重试
- 手工打开页面时只用这两个地址：`https://creator.xiaohongshu.com/publish/publish?from=menu&target=image`（发图文）与 `https://creator.xiaohongshu.com/new/note-manager`（笔记管理）。`/publish/note` 会提示“你访问的页面不见了”。
