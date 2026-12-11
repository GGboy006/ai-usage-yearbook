---
name: ai-usage-yearbook
description: 把用户与 AI 的对话记录分析成一份单页 HTML「AI 使用年鉴」：数据统计（会话量、活跃度、主题分布、返工率）与人物画像（工作方式、盲区、变化、建议）并重，逐条附证据并标注推测。当用户要「AI 使用年度总结 / 年度报告 / 人物画像 / 这一年我怎么用 AI / year in review」，或要分析 Qoder、Cursor、Codex、ChatGPT、Claude、Kimi、豆包、WorkBuddy 等工具的对话导出时使用。
---

# AI 使用年鉴

输入对话记录，输出一份单文件、离线可打开、可打印的 `report.html`，外加数据覆盖说明。统计与画像并重，语气克制风趣。拿不到的数据留白，不编。

## 开工前必读的硬规则

1. 只写有证据的结论。每个特质至少 2 条证据：会话标题或 ID + 一句转述。单条转述不超过 60 字，不长段引用原文。
2. 严格区分【有证据】与【推测】。推测在 `portrait.json` 里写 `"speculative": true`，报告会用不同徽章显示。
3. 必须写负面：至少 3 个盲区，每个都写「现象 → 可能的代价」。
4. 不做心理诊断，不贴 MBTI，不下「你是 XX 型人格」。只描述可观察的行为。
5. 隐私抽象：公司、客户、项目名、业务细节、代码、密钥、手机号、邮箱、URL 一律不出现。脚本会自动脱敏摘录，写画像时仍要人工复核。
6. 幽默只放在栏目名、过渡句、脚注；每节最多一句；不拿能力、情绪、隐私开玩笑。
7. 所有数字只来自 `stats.json`，不手算、不估算。

## 工作流

### 0. 预检（最多问两件事）

- 时间范围：默认近 12 个月。
- 输出目录：默认 `./ai-usage-yearbook-<年份>/`。

数据源能自己找到就不要问。只有完全找不到时才给两条路：导出文件，或粘贴 10~20 个会话摘要。不要列长清单。

### 1. 收集对话

按优先级尝试：

1. **Qoder**：优先用 `list_chat_sessions` + `read_chat_session`。只要用户消息、会话标题、时间；`includeToolOutputs: false`。MCP 不可用时，本地会话在 `~/.qoder/projects/<编码路径>/`，直接跑 `node <skill-dir>/scripts/import.mjs --tool qoder --in ~/.qoder/projects/<编码路径> --out conversations.jsonl`；它会跳过 `tool_result`、`tool_use` 和元数据记录，只保留用户/助手文本。
2. **本机其他工具**：按 `references/adapters.md` 探测导出文件或本地库。先读一条样本确认字段，再批量。
3. **用户导出/粘贴**：放进 `raw/`，用 `scripts/import.mjs` 转成统一格式。

统一写成 `conversations.jsonl`，格式见 `references/input-format.md`。拿不到的工具在覆盖表里写「未接入」，不要猜。

### 2. 计算统计

```bash
node <skill-dir>/scripts/analyze.mjs --input conversations.jsonl --out stats.json
```

可选 `--from 2026-01-01 --to 2026-12-11`。先读 `stats.json` 的 `totals`、`topics`、`markers`、`coverage`，再动笔写画像。

### 3. 写画像

只读用户发言、会话标题和 stats。需要核实时再读少量原文。按 `references/input-format.md` 的 portrait schema 写 `portrait.json`，覆盖：

- 一句话画像 + 3~6 个关键词
- 5~6 个行为特质：结论 → 证据 → 这意味着什么
- 3 个盲区：现象 → 可能的代价
- 变化：看得出来才写；看不出来就留空，让报告显示「样本不足」
- 3 条可执行建议：不要「多沟通」「保持学习」这类空话
- `insufficient`：哪些维度样本不足

### 4. 生成报告

```bash
node <skill-dir>/scripts/build-report.mjs \
  --stats stats.json \
  --portrait portrait.json \
  --template <skill-dir>/assets/report-template.html \
  --out report.html
```

### 5. 自检

逐条过 `references/quality-gates.md`，不过就改，不要降级成「大概如此」。能开浏览器就实际打开看一次：封面、图表、打印分页。不能开就说明只做了结构校验。

### 6. 交付

中文回复，最多 8 行：

- 报告路径
- 覆盖：几个工具、多少会话、时间区间、缺了什么
- 三个最值得看的结论
- 一句提醒：统计口径和推测标注在报告哪一节

## 数据诚实

- 主题分布是关键词粗分，报告里必须标注。
- 返工率 = 含纠错词的会话占比，不等于真实返工次数。
- 活跃时段按本地时区；跨时区数据要在 notes 里说明。
- 少于 5 个会话或 30 条用户消息：整份报告降级为「样本不足」，只出数据，不出画像。

## 资源

- `references/input-format.md` — conversations JSONL、portrait schema、digest 格式
- `references/adapters.md` — 各工具导出路径与字段映射
- `references/analysis-rules.md` — 指标定义、主题词表、纠错词表、幽默与隐私规则
- `references/quality-gates.md` — 交付前检查表
- `scripts/import.mjs` — ChatGPT / Claude / Qoder / 通用 JSON / digest → JSONL
- `scripts/analyze.mjs` — 统计与证据索引
- `scripts/build-report.mjs` — portrait + stats → 单页 HTML
- `assets/report-template.html` — 报告模板（内联样式，离线可用）
