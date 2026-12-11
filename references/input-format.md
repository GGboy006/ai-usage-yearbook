# 输入与中间格式（可选脚本用）

本文件有两类内容：

- **digest 格式**：纯文档方式也能直接用，用户粘贴摘要即可。
- **`conversations.jsonl` / `portrait.json` / `stats.json`**：可选脚本使用的中间格式。纯技能方式不必生成这些文件，模型可以直接读导出、本地会话或摘要，按 `SKILL.md` 的维度统计并写报告。

> 路径约定：命令里的 `SKILL_DIR` 是技能目录（`SKILL.md` 所在目录），`WORK_DIR` 是你在当前目录选定的工作目录。脚本不是使用前提。

## 1. `conversations.jsonl`

一行一个会话，UTF-8。字段：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 全局唯一，建议 `<source>:<原始id>` |
| `source` | 是 | `qoder` / `cursor` / `codex` / `chatgpt` / `claude` / `kimi` / `doubao` / `workbuddy` / `other` |
| `title` | 否 | 会话标题；缺失时写「未命名会话」 |
| `project` | 否 | 项目或工作区名；敏感名称先在采集阶段抽象掉 |
| `startedAt` | 否 | ISO 8601，带时区 |
| `endedAt` | 否 | ISO 8601，带时区 |
| `messages` | 是 | 消息数组，至少一条用户消息 |

`messages[]`：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `role` | 是 | `user` / `assistant`；`system`、`tool` 会被忽略 |
| `text` | 是 | 正文纯文本 |
| `ts` | 否 | ISO 8601 |

最小示例：

```json
{"id":"other:todo-filter","source":"other","title":"给待办页加筛选","startedAt":"2026-01-12T09:12:00+08:00","messages":[{"role":"user","text":"先评估一下列表结构，不要直接改","ts":"2026-01-12T09:12:10+08:00"},{"role":"assistant","text":"..."}]}
```

只保留用户消息也能跑，但 assistant 消息有助于判断「AI 做了什么才引发纠正」。不要放入工具输出。

## 2. `portrait.json`

```json
{
  "period": { "start": "2026-01-01", "end": "2026-12-11" },
  "headline": "一句话画像",
  "keywords": ["先评估", "反过度设计", "证据派"],
  "traits": [
    {
      "title": "你用反证纠错",
      "conclusion": "不接受听起来对的答案，要求回到证据。",
      "speculative": false,
      "evidence": [
        { "session": "示例 / 修图片上传报错", "paraphrase": "要求先复现，再看接口返回的字段名。" },
        { "session": "示例 / 本地代理端口冲突", "paraphrase": "不让重装，先查端口占用并贴日志确认。" }
      ],
      "meaning": "信任建立在可复现的结果上，不建立在语气自信上。"
    }
  ],
  "blindspots": [
    {
      "title": "需求分轮释放",
      "phenomenon": "先发半句话或圈选，再补充范围。",
      "cost": "AI 容易在半成品前提下开工，返工一轮。"
    }
  ],
  "changes": [
    {
      "then": "先做再说，改完再纠正。",
      "now": "开工前先要评估，联调按真实流程走。",
      "evidence": "示例 / 拆分表单组件"
    }
  ],
  "suggestions": [
    {
      "title": "首条消息给三件套",
      "action": "目标一句话、不能动的范围、怎么算验收通过。",
      "why": "后面补充可以，但起点要正。"
    }
  ],
  "insufficient": ["跨工具的长期趋势样本不足，未下结论。"]
}
```

约束：

- `traits` 5~6 条；每条 `evidence` 至少 2 条。
- `blindspots` 3 条，必须有 `cost`。
- `changes` 可以为空数组；空则报告显示「样本不足」，不要硬写。
- `suggestions` 3 条，`action` 必须具体到能当天执行。
- 任何推测写 `"speculative": true`，并在 `conclusion` 或 `meaning` 里说明依据边界。
- `session` 用「工具 / 会话标题」或会话 ID，不要贴原文。

## 3. digest（粘贴模式）

用户没有导出文件、只愿意贴摘要时，用这个格式存成 `raw/digest.md`（或直接贴进对话）：

```markdown
### 给待办页加筛选 | 2026-01-12
- 用户：先评估一下现有列表结构，不要直接改。
- 用户：这个判断不对，空状态和筛选是两件事。
- 用户：可以了，提交并写一句日报。

### 学习 CSS Grid | 2026-02-03
- 用户：这段没看懂，用白话重讲。
- 用户：给一个最小例子，不要贴整页代码。
```

规则：

- `###` 开头是新会话，`|` 后面可带日期。
- `- 用户：` / `- 我：` / `U:` 开头的行是用户发言，一行算一条。
- 没有日期时，统计里会算作「日期缺失」，覆盖率会标出来。

转换（可选脚本）：

```bash
node "$SKILL_DIR/scripts/import.mjs" --tool digest --in "$WORK_DIR/raw/digest.md" --out "$WORK_DIR/conversations.jsonl"
```

## 4. 中间产物（可选）

- `stats.json`：可选脚本 `analyze.mjs` 生成；纯文档方式可用自己的统计表/证据索引替代，不强制 JSON。
- `report.html`：可选脚本 `build-report.mjs` 生成；纯文档方式可按 `SKILL.md` 的章节结构手写 HTML 或 Markdown。
