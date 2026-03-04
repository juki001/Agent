---
name: skills-troubleshooter
version: 1.0.0
description: 排查“机器人说找不到技能/技能不生效”的问题并给出修复步骤。用户反馈 skill 缺失、无法加载、触发不了时调用。
---

# Skills 排障（OpenClaw）

目标：把“技能明明放进去了，但机器人说没有/不触发”的问题定位到具体原因，并给出可复现的修复动作与验收标准。

## 触发条件

当用户反馈以下任一情况时运行：

- “机器人说工作区没有这个技能”
- “skills list 有，但聊天里不认识”
- “skill 触发不了/不执行”
- “它让我执行 openclaw skill install 这种命令”

## 必须先确认的事实

- OpenClaw 只会从工作区 `.../skills/<slug>/SKILL.md` 加载技能。
- 技能的“名字”是 `SKILL.md` frontmatter 的 `name:`。
- 同一会话里 skills 可能是快照；中途新增 skill 需要新会话或 reset 才能刷新到。

## 排错流程（按顺序执行）

### 1) 确认默认智能体与工作区路径

```powershell
openclaw agents list --json
```

确认输出里 `workspace` 的路径，并以该路径作为后续检查基准。

### 2) 先判定“是不是机器人在瞎指挥命令”

如果机器人让你执行：

- `openclaw skill install ...`
- `openclaw skill reload ...`

优先按“命令不存在/不属于 OpenClaw CLI”处理。用下面命令确认 CLI 真实命令集合：

```powershell
openclaw --help
openclaw skills --help
```

修正结论：

- 安装：用 `clawhub install <slug>` 或手工复制到 `<workspace>\\skills\\<slug>\\SKILL.md`
- 刷新：没有 `skill reload` 这种命令；用 `/reset` 或新会话刷新 skills 快照；必要时重启网关

### 2) 让 OpenClaw 明确告诉你“是否看见该 skill”

```powershell
openclaw skills info <skill-name>
openclaw skills list --eligible
```

若 `skills info` 报 not found：

- 检查该技能是否真的在工作区：
  - `<workspace>\\skills\\<skill-slug>\\SKILL.md`
- 检查 `SKILL.md` 的 frontmatter 是否有 `name: <skill-name>` 且拼写一致

### 3) 如果 CLI 能看到 skill，但聊天里机器人说没有

这是最常见的“会话快照”问题：

- 在聊天里发送 `/reset`（或直接新开一个会话）让它重新加载 skills
- 若你有控制 UI，刷新对话也能触发新会话

如果 `/reset` 后仍旧不识别：

- 用 `openclaw gateway status` 确认网关可用
- 然后重启网关（服务模式）或重启你用来承载会话的容器/进程，再开新会话

### 4) 验证技能在新会话里是否生效

让用户在聊天里发送一条包含该 skill 触发条件的自然语言请求，并观察是否按 `SKILL.md` 流程执行。

验收标准：

- CLI：`openclaw skills info <skill-name>` 显示 Ready
- 聊天：机器人能识别并执行该 skill 的流程，而不是提示“没有这个技能”

### 5) 如果仍然不刷新（经常改 skills）

在配置里启用/确认 skills 目录 watch（然后重启网关）：

- `skills.load.watch: true`
- `skills.load.watchDebounceMs: 250`

重启后再开新会话验证。

## 常见误区（直接纠正）

- `openclaw skill install ...` 不是标准命令；社区技能安装一般用 `clawhub install ...`，或手工复制到 `<workspace>/skills`。
- Skill 目录里必须有 `SKILL.md`；OpenClaw 不会自动识别其它文件名作为技能入口。
