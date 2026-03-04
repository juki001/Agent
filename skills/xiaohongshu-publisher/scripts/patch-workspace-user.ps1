$ErrorActionPreference = "Stop"

$userFile = "C:\Users\Administrator\.openclaw\workspace\USER.md"
if (!(Test-Path -LiteralPath $userFile)) {
  throw "USER.md not found at: $userFile"
}

$snippet = @"

## 发布类任务（小红书等）硬规则

- 任何“已发布/发布成功/已发送”都必须附带证据：至少 1 张“笔记管理”页截图 + 标题匹配 + 状态（已发布/审核中/未通过）+ 时间。
- 若未完成上述证据收集，必须用“不确定/未验证/未提交”表述，禁止口头报喜。
- 任何点击“发布/确认发布”属于高风险动作：只有当用户最新一条消息包含 `批准发布` 才能执行。
- 截图必须来自工具输出：只接受 `MEDIA:...` 这类由 OpenClaw browser screenshot 返回的引用；禁止用 `data:image/png;base64,...` 伪造截图。

"@

$content = Get-Content -LiteralPath $userFile -Raw
if ($content -match "发布类任务（小红书等）硬规则") {
  Write-Host "USER.md already contains publish hard rules. No changes."
  exit 0
}

Set-Content -LiteralPath $userFile -Value ($content + $snippet) -Encoding UTF8
Write-Host "Patched: $userFile"
Write-Host "Next: send /reset in Feishu (or start a new session) to apply the new USER.md guidance."
