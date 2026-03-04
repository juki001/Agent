---
name: Agent Browser
description: 用 agent-browser 连接 OpenClaw 专用浏览器（CDP）做发布/点击自动化。
metadata: {"clawdbot":{"emoji":"🌐","requires":{"bins":["node","npm","agent-browser"]}}}
allowed-tools: Bash(agent-browser:*)
---

# Agent Browser（连接 OpenClaw 专用浏览器）

## 定位

本技能用于把“页面点击/填写/发布”这类高频、易抖动的 UI 操作交给 `agent-browser`，并尽量复用 OpenClaw 专用浏览器的登录态。

内容生产（标题/正文/配图策略）仍建议由各平台技能负责；发布动作可由本技能执行。

## 关键点：必须复用同一浏览器登录态

OpenClaw 的专用浏览器（profile=openclaw）会暴露一个 CDP 端口（默认 18800）。`agent-browser` 支持通过 `--cdp <port>` 直接连接该浏览器，从而避免“agent-browser 自己另起一个浏览器导致没登录”的问题。

查询 CDP 端口：

```bash
openclaw browser status --browser-profile openclaw
```

若输出包含 `cdpPort: 18800`，则后续统一用 `--cdp 18800`。

## 推荐工作流（发布前先验收连接）

1) 确保网关与浏览器健康：

```bash
openclaw gateway status --deep
openclaw browser status --browser-profile openclaw
```

2) 用 agent-browser 连接 OpenClaw 浏览器并确认可读页面：

```bash
agent-browser --cdp 18800 snapshot -i
```

3) 导航到目标页面并操作（示例：小红书写文字→生成图片）：

```bash
agent-browser --cdp 18800 open "https://creator.xiaohongshu.com/publish/publish?from=menu&target=image"
agent-browser --cdp 18800 snapshot -i
agent-browser --cdp 18800 click "@e1"
agent-browser --cdp 18800 fill "@e2" "正文文本"
agent-browser --cdp 18800 click "@e3"
agent-browser --cdp 18800 wait 2000
agent-browser --cdp 18800 snapshot -i
```

## 约束

- 同一时间只使用一种自动化工具控制浏览器（避免 agent-browser 与 OpenClaw browser 工具抢同一页面）。
- 若页面出现验证码/风控，必须停下让人手动处理；处理完成后再继续 snapshot。
