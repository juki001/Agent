# toutiao-publisher

把一篇长文发布到今日头条后台（头条号），并在“内容管理/作品管理”里自检输出证据。

## 部署到 OpenClaw workspace

```powershell
.\scripts\deploy-to-workspace.ps1
```

然后在飞书里对话给火花发送 `/reset`（或新开会话），刷新技能快照。

## 飞书触发模板（给火花）

只做草稿（不发布）：

```text
/model qwen3.5

用 toutiao-publisher 推送今日头条长文并自检：
-title：不提供（自动取前20字）
-body：<粘贴长文正文>
-coverImages：无（不追问）
先生成草稿并停止；如需继续发布，请在同一会话里回复：批准发布
```

一键发布（门控已给出）：

```text
/model qwen3.5

用 toutiao-publisher 推送今日头条长文并自检（批准发布）：
-title：<标题或不提供>
-body：<粘贴长文正文>
-coverImages：无（不追问）
-批准发布
```

## 脚本用法（可复现命令）

准备草稿（不点发布）：

```powershell
node .\scripts\publish.mjs --body "今日头条早上好" --title "今日头条早上好"
```

长文建议用文件参数（避免 PowerShell 转义问题）：

```powershell
node .\scripts\publish.mjs --body-file ".\\article.txt"
```

标题规则：

- 若提供 `--title`：直接使用（会做 2–30 字裁剪）
- 若不提供：优先取正文第一行非空行作为标题；不满足 2–30 字则回退到正文前 30 字

真正提交发布（会点击“发布”）：

```powershell
node .\scripts\publish.mjs --body "今日头条早上好" --title "今日头条早上好" --approve --resume
```

发布后核验（只认管理列表证据）：

```powershell
node .\scripts\verify.mjs --title "今日头条早上好"
```

## 常见问题

### 页面元素找不到/页面结构变了

- 先只跑草稿：让脚本输出 `draft_ready + MEDIA:...`，确认能进入编辑器并填入标题/正文。
- 失败时把脚本输出 JSON 原样贴出（包含 snapshot/url），用于适配新页面。

### screenshot 经常 gateway timeout

- 优先减少截图频率，只在“草稿就绪/核验”节点截图。
- 允许用 `snapshot` 作为证据兜底（脚本会自动附带）。
