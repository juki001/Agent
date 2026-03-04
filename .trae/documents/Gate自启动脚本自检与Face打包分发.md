## 需求结论（按你的最新确认）
- 自动下载到“浏览器默认下载目录”即可，不再要求写入指定 save 文件夹。
- 其他按我建议执行：移除 Face 追加的“（内容较长，持续接收中……）”，并把最终生成的 docx 自动下载给用户。

## 改动点（只改 Face）
### 1) 移除伪提示
- 文件：[ChatConsole.tsx](file:///e:/VScoderPY/Agent/face/src/runtime/windows/ChatConsole.tsx)
- 删除流式预览渲染里对正文追加的：`（内容较长，持续接收中……）`
- 仍保持“长文本不把整段频繁塞回 state”的性能策略（避免再次卡顿）。

### 2) 识别 docx 链接并自动下载
- 在流式结束事件（`workflow_finished` / `message_end`）时，对最终正文做一次解析：
  - 提取第一个 `.docx` URL（支持带 query 参数的长链接）。
  - 若存在且本次会话尚未下载过，则触发自动下载（仅一次）。
- 自动下载实现：
  - `fetch(url)` → `blob()` → `URL.createObjectURL(blob)` → 创建 `<a download>` 自动点击。
  - 失败兜底：直接 `window.open(url, '_blank')` 让用户手动下载。
- 用 ref 维护 `downloadedUrlSet`，避免历史刷新/重复渲染导致重复触发。

### 3) UI 兜底（可选但建议做）
- 在消息气泡内如果检测到 docx 链接：
  - 将链接渲染为可点击
  - 额外提供“下载 Word”按钮（用户可手动重下）

## 验收步骤
1. 触发一次会生成 docx 的工作流输出：确认正文末尾不再出现“（内容较长，持续接收中……）”。
2. 在输出结束后，浏览器自动开始下载 `.docx`（只触发一次）。
3. 手动点击“下载 Word”按钮也可正常下载；若 fetch 被跨域限制，自动 fallback 到新标签页打开下载链接。
4. `npm run check` / `npm run lint` 通过。

## 影响面
- 仅影响 Face 展示与下载行为；不改 Gate/Dify。