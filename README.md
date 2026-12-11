# AI 使用年鉴（AI Usage Yearbook）

把与 AI 的历史对话，整理成一份带证据的年度使用报告：统计、人物画像、盲区、变化和建议。输出是单文件 HTML，离线可打开，也可以直接打印成 A4 PDF。

![报告封面预览](docs/preview.png)

> 示例报告由 `examples/` 中的合成数据生成：[examples/sample-report.html](examples/sample-report.html)

## 这是什么

- **统计与画像并重**：一边是会话量、活跃度、主题分布、返工信号；另一边是工作方式、盲区、变化和建议。
- **结论带证据**：画像里的每条特质至少附 2 条会话证据；推测单独标「推测」，不混进事实。
- **数据诚实**：所有数字只来自 `stats.json`；样本不足时明确写「样本不足」，不硬编。
- **本地运行**：没有第三方依赖，不联网，不上传对话。所有处理都在本机完成。

它**不是**心理测评，也不做 MBTI 或人格分类。报告只描述可观察的行为。

## 报告里有什么

1. **封面**：年份、统计区间、生成时间。
2. **账本**：会话数、用户轮次、活跃天数、返工标记占比、月度活跃、星期 × 小时热力图、主题分布、高频词、覆盖率。
3. **人物画像**：一句话画像、关键词、5~6 个行为特质（结论 + 证据 + 这意味着什么）。
4. **盲区**：3 条，每条写「现象 → 可能的代价」。
5. **变化**：有证据才写；看不出来就显示「样本不足」。
6. **建议**：3 条能当天执行的建议。
7. **数据来源**：工具覆盖、日期缺口、统计口径说明。

## 环境要求

- Node.js **18 或更高版本**。
- 不需要 `npm install`，项目没有运行时依赖。
- 生成 PDF 用浏览器打印即可；模板已内置 A4 打印样式。

```bash
node --version
```

## 快速开始

```bash
git clone https://github.com/GGboy006/ai-usage-yearbook.git
cd ai-usage-yearbook
npm run demo
```

`npm run demo` 会用 `examples/` 里的合成数据跑完整个流程，输出到 `demo-output/`。用浏览器打开 `demo-output/report.html` 即可查看。

也可以直接跑测试：

```bash
npm test
```

它会在系统临时目录里执行 import → analyze → build，并检查占位符残留、路径泄漏和隐私字段。

## 使用流程

### 1. 准备对话

支持五类输入：

| 输入 | 命令 | 说明 |
| --- | --- | --- |
| ChatGPT 官方导出 | `npm run import -- --tool chatgpt --in path/to/conversations.json --out data/conversations.jsonl` | Settings → Data controls → Export data |
| Claude 官方导出 | `npm run import -- --tool claude --in path/to/conversations.json --out data/conversations.jsonl` | Settings → Privacy → Export data |
| Qoder 本地会话 | `npm run import -- --tool qoder --in ~/.qoder/projects/<项目目录> --out data/conversations.jsonl` | Qoder Desktop 本机会话目录；也可传单个 `.jsonl` 文件 |
| 通用 JSON / JSONL | `npm run import -- --tool generic --in path/to/export.json --out data/conversations.jsonl` | 字段同下文的 `conversations.jsonl` |
| Markdown digest | `npm run import -- --tool digest --in raw/digest.md --out data/conversations.jsonl` | 没有导出文件时，手动粘贴摘要 |

先建目录：

```bash
mkdir -p data raw
```

`import.mjs`、`analyze.mjs` 和 `build-report.mjs` 都会自动创建 `--out` 的父目录；先建 `data/`、`raw/` 只是让命令更直观。

digest 格式示例：

```markdown
### 给待办页加筛选 | 2026-01-12
- 用户：先评估一下现有列表结构，不要直接改。
- 用户：这个判断不对，空状态和筛选是两件事。
- 用户：可以了，提交并写一句日报。

### 学习 CSS Grid | 2026-02-03
- 用户：这段没看懂，用白话重讲。
- 用户：给一个最小例子，不要贴整页代码。
```

规则：`###` 开头是新会话，`|` 后面可带日期；`- 用户：`、`- 我：`、`U:` 开头的行算一条用户发言。

Qoder 可以直接读取本地会话目录或单个 JSONL 文件，只统计用户和助手的文本消息，工具调用与 `tool_result` 会被跳过；目录模式只读顶层 `.jsonl`，不会递归 `subagents/`。Cursor、Codex 的本地数据入口写在 [references/adapters.md](references/adapters.md)，暂时需要先导出或自行抽取成通用 JSON。

### 2. 计算统计

```bash
npm run analyze -- --input data/conversations.jsonl --out data/stats.json
```

可选时间范围：

```bash
npm run analyze -- --input data/conversations.jsonl --out data/stats.json --from 2026-01-01 --to 2026-12-31
```

先看 `stats.json` 里的 `totals`、`topics`、`markers`、`coverage`，再写画像。

### 3. 写画像

这一步需要 AI 或人工完成，脚本不会调用模型。可以：

1. 把 `SKILL.md`、`references/input-format.md`、`references/analysis-rules.md` 和 `data/stats.json` 交给你的 AI 助手，让它按 schema 生成 `data/portrait.json`；
2. 或者复制示例后手动修改：

```bash
cp examples/portrait.example.json data/portrait.json
```

画像的硬规则：

- 每个特质至少 2 条证据，写「工具 / 会话标题」加一句转述，不贴长段原文。
- 负面结论同样要证据；至少 3 个盲区，每个都写可能的代价。
- 推测项写 `"speculative": true`。
- 公司、客户、项目名、代码、密钥、手机号、邮箱、URL 一律抽象或删除。
- 不做心理诊断，不贴人格标签。

完整 schema 见 [references/input-format.md](references/input-format.md)。

### 4. 生成报告

```bash
npm run build -- --stats data/stats.json --portrait data/portrait.json --out report.html
```

`npm run build` 已经包含模板参数。直接调用脚本时等价于：

```bash
node scripts/build-report.mjs \
  --stats data/stats.json \
  --portrait data/portrait.json \
  --template assets/report-template.html \
  --out report.html
```

用浏览器打开 `report.html`。打印时选择 A4、开启「背景图形」，分页样式已经处理好。

### 5. 自检

按 [references/quality-gates.md](references/quality-gates.md) 逐条检查，尤其是数据出处、证据条数和隐私。报告可以分享给同事或朋友，按这个标准自查。

## 输入格式

`conversations.jsonl` 一行一个会话：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 全局唯一，建议 `<source>:<原始 id>` |
| `source` | 是 | `qoder` / `cursor` / `codex` / `chatgpt` / `claude` / `kimi` / `doubao` / `workbuddy` / `other` |
| `title` | 否 | 会话标题 |
| `project` | 否 | 项目或工作区名，敏感名称先抽象 |
| `startedAt` | 否 | ISO 8601，带时区 |
| `endedAt` | 否 | ISO 8601，带时区 |
| `messages` | 是 | 至少一条用户消息 |

`messages[]` 只需要 `role`（`user` / `assistant`）、`text` 和可选的 `ts`。`system`、`tool` 会被忽略，工具输出不要放进来。

## 统计口径

- 主题分布是关键词粗分，只用于观察分布，不是严谨分类。
- 返工标记占比 = 含纠错词的会话数 / 总会话数，不等于真实返工次数。
- 活跃时段按消息本地时间统计；没有时间戳的消息不计入热力图。
- 少于 5 个会话或 30 条用户消息时，`stats.json` 和报告的数据页会标注「样本偏少」；画像应由撰写者按 [references/quality-gates.md](references/quality-gates.md) 降级为「样本不足」，不要硬写结论。

## 目录结构

```text
.
├── SKILL.md                    # 面向 AI 助手的工作流说明
├── README.md
├── package.json
├── CHANGELOG.md
├── LICENSE
├── scripts/
│   ├── import.mjs              # ChatGPT / Claude / Qoder / 通用 JSON / digest → JSONL
│   ├── analyze.mjs             # 统计与证据索引
│   ├── build-report.mjs        # stats + portrait → 单页 HTML
│   └── smoke-test.mjs          # 端到端测试
├── references/
│   ├── input-format.md         # conversations / portrait / digest 格式
│   ├── adapters.md             # 各工具导出路径与字段映射
│   ├── analysis-rules.md       # 指标定义、词表、写作规则
│   ├── html-spec.md            # 报告模板契约
│   └── quality-gates.md        # 交付前检查表
├── assets/
│   └── report-template.html    # 单文件模板，内联 CSS/JS
├── examples/
│   ├── digest.md               # 合成对话摘要
│   ├── chatgpt-export.json     # 合成 ChatGPT 导出
│   ├── claude-export.json      # 合成 Claude 导出
│   ├── generic-export.json     # 合成通用 JSON
│   ├── qoder-session.jsonl     # 合成 Qoder 本地会话（含工具调用，用于测试跳过）
│   ├── portrait.example.json   # 合成画像
│   └── sample-report.html      # 由上述数据生成的示例报告
└── docs/
    └── preview.png             # 封面预览图
```

## 作为 AI Skill 使用

`SKILL.md` 是本项目的 AI 助手工作流说明，包含预检、采集、统计、写画像、生成报告和自检步骤，以及隐私和证据规则。把整个目录放进你所用 AI 工具的 skills 目录，就可以在对话里直接触发「AI 使用年鉴 / 年度总结 / 人物画像」这类任务。

不依赖 AI 工具时，按上面的命令行流程使用即可。

## 隐私与数据安全

- **全程本地**：脚本不发起网络请求，不调用外部 API，没有第三方依赖。
- **不要提交真实数据**：`data/`、`raw/`、`conversations.jsonl`、`stats.json`、`portrait.json`、`report.html` 已在 `.gitignore` 中忽略。
- **Qoder 本地导入**：直接读取本机 JSONL，不复制原始会话文件；标题由首条用户消息生成，并对邮箱、链接、手机号、本机路径和密钥做脱敏，正文仍只保留在本机的 `conversations.jsonl`。
- **报告只嵌入聚合统计**：`report.html` 不写入会话标题、摘录和输入文件路径；`stats.json` 仍包含这些内容，属于本地中间文件。
- **脱敏是兜底，不是保证**：`analyze.mjs` 会对摘录做邮箱、链接、手机号、密钥和长串替换，但仍可能漏掉公司名、项目名或业务细节，分享前必须人工复核。
- **画像阶段同样要脱敏**：把真实项目名抽象成「某后台」「某 App」这类说法，不写代码、表名、接口路径和内部系统名。
- 分享报告前，建议按 [references/quality-gates.md](references/quality-gates.md) 的隐私部分逐条自查，并随机抽 5 条证据回读。

## 已知限制与 Roadmap

- **月度聚合未自适应**：当前统计区间由 `--from` / `--to` 或数据首尾日期决定，月度图最多 36 个月；更长的区间会按月截断并在 `notes` 里提示。按季度或按年自动聚合的方案讨论过，但尚未实现。
- **画像不是自动生成**：脚本只负责统计和拼装报告；画像需要 AI 或人工按规则撰写，这样便于控制证据和隐私。
- **主题分类是关键词粗分**：词表固定在 `scripts/analyze.mjs`，暂不支持外部配置。
- **本地库适配未内置**：Cursor、Codex 的读取方式只在 `references/adapters.md` 里说明，没有自动读取脚本。
- **Qoder 本地格式可能随版本变化**：当前适配 `~/.qoder/projects/.../*.jsonl` 的 `message.role` / `message.content[]` 结构；升级后先读一条样本核对字段。
- **Kimi / 豆包 / WorkBuddy 未自动接入**：建议使用产品自带导出，或按 digest 格式粘贴。
- **字段结构可能变化**：ChatGPT / Claude 的导出结构随产品版本变化，导入前先读一条样本核对字段。
- **时区**：活跃时段按运行环境的本地时区统计。

## 开发

```bash
npm run check   # 四个脚本的语法检查
npm test        # 端到端烟雾测试（临时目录，自动清理）
npm run demo    # 生成 demo-output/report.html，保留输出
```

## License

[MIT](LICENSE)
