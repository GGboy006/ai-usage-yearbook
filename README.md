# AI 使用年鉴（AI Usage Yearbook）

把与 AI 的历史对话，整理成一份有证据的使用总结：范围、使用方式、工作习惯、盲区、变化和建议。

**这是一个 Qoder skill / 方法论，不是必须先跑的 CLI 工具。** 核心交付是“怎么总结、怎么写”的完整思路；数据读取、统计、画像、文案和报告都由使用者自己的 AI 模型完成。仓库里的脚本只是可选参考实现。

![报告封面预览](docs/preview.png)

> 示例报告由 `examples/` 里的合成数据生成，仅用于展示版式：[examples/sample-report.html](examples/sample-report.html)

## 一行安装

把仓库放进 Qoder 的技能目录即可：

```bash
mkdir -p ~/.qoder/skills && git clone https://github.com/GGboy006/ai-usage-yearbook.git ~/.qoder/skills/ai-usage-yearbook
```

已经有本地仓库时，也可以直接软链（确保目标不存在）：

```bash
mkdir -p ~/.qoder/skills && ln -s "$(pwd)" ~/.qoder/skills/ai-usage-yearbook
```

或者复制：

```bash
mkdir -p ~/.qoder/skills && cp -r . ~/.qoder/skills/ai-usage-yearbook
```

不需要 `npm install`，不需要安装任何包。纯技能方式只要 `SKILL.md` 和 `references/` 就能工作；Qoder 重新加载技能后即可使用。

## 怎么用

安装后，直接在对话里说：

> 帮我做一份 AI 使用总结，范围是 2026 年。

也可以说：

- “复盘一下我这半年是怎么用 AI 的。”
- “根据我的 Qoder 对话，写一份年终报告。”
- “不要只统计数字，写写我的工作方式和盲区。”
- “时间范围按上个季度算，输出一份可分享的 HTML。”

AI 会按技能里的流程：

1. 确认数据源和时间范围（最多问两件事）。
2. 读取你授权的导出/本地会话，或让你贴 10~20 个会话摘要。
3. 建立会话清单、统计和证据索引。
4. 写画像、盲区、变化和建议。
5. 按章节写成 Markdown 或单文件 HTML。
6. 做隐私脱敏和交付前质检。

默认输出到当前目录下的 `./ai-usage-yearbook-<范围标签>/`。时间范围可以是一个自然年、一个季度、一个项目周期或一次重写，**不一定是整年**。

不需要先跑任何脚本。只有你明确想自己算统计或复用固定 HTML 模板时，才看下面的“可选脚本”。

## 它分析什么

- **使用量**：会话数、用户轮次、活跃天数、时段分布、单条长度。
- **关注领域**：编程调试、学习理解、设计体验、文档表达、运维环境、调研选型等粗分主题。
- **工作方式**：先要证据、先评估再动手、返工纠错、交付收尾等协作信号。
- **工具组合**：不同工具各自承担什么；样本不足时不做跨工具推断。
- **变化**：前后半段或季度对比；区间太短、窗口不等长就不写趋势。
- **覆盖缺口**：日期缺失、未接入的工具、只有用户消息、重复导出。
- **画像与建议**：一句话画像、行为特质、盲区、变化、3 条可执行建议。

详细的统计口径、少样本阈值、报告章节、图表规则、写作语气和隐私要求，都在 [SKILL.md](SKILL.md)。可直接复制的提示词在 [references/prompts.md](references/prompts.md)。

## 输入从哪里来

| 来源 | 怎么拿 | 说明 |
| --- | --- | --- |
| Qoder | MCP 会话接口，或 `~/.qoder/projects/<项目目录>/*.jsonl` | 只取用户/助手文本；工具结果不算用户发言 |
| ChatGPT | Settings → Data controls → Export data | 取导出 zip 里的 `conversations.json` |
| Claude | Settings → Privacy → Export data | 取导出里的 `conversations.json` |
| 其他工具 | 产品自带导出、截图或摘要 | 格式不稳定时不要声称已自动读取 |
| 手动摘要 | 按 [digest 格式](references/input-format.md) 贴 10~20 个会话 | 没有导出文件时的合法输入 |

Qoder 本地 JSONL 的字段和过滤规则见 [references/adapters.md](references/adapters.md)。核心原则：`tool_result`、`tool_use`、附件和元数据不是用户发言，不能计入用户轮次。

## 报告长什么样

默认 7 个部分：

1. 封面：范围、起止日期、数据来源、生成时间。
2. 账本：数字卡、月度活跃、星期 × 小时热力、主题分布、高频词、覆盖率。
3. 人物画像：一句话画像、关键词、5~6 条有证据的特质。
4. 盲区：3 条，现象 + 可能的代价。
5. 变化：有证据才写，没有就显示“样本不足”。
6. 建议：3 条，具体到能当天执行。
7. 数据来源与缺口：覆盖表、统计口径、样本限制。

少样本会降级：少于 5 个会话或 30 条用户轮次时，只出数据摘要，不写画像和盲区。图表没有数据就留白，不画空图，不出现 `NaN` 或负宽度。完整规则见 [SKILL.md](SKILL.md) 和 [references/quality-gates.md](references/quality-gates.md)。

## 隐私

- 公司、客户、项目名抽象成“某后台”“某 App”“某平台”。
- 不出现姓名、手机号、邮箱、URL、密钥、token、代码、接口路径、表名和业务细节。
- 证据只写转述和脱敏后的会话标题，不贴原始对话。
- `stats.json` 等中间文件也可能含标题和摘录，不要和报告一起公开分享。
- 脚本的自动脱敏只是兜底，分享前要人工复核，并随机抽 5 条证据回读。

## 可选：想自己跑统计和出 HTML/PDF 时用

这一步不是技能使用前提，只是仓库附带的参考实现。需要 Node.js 18+；没有第三方依赖，**仍然不需要 `npm install`**。脚本只负责导入、统计和拼装模板，不负责写画像和文案。

```bash
SKILL_DIR="${SKILL_DIR:-$HOME/.qoder/skills/ai-usage-yearbook}"
WORK_DIR="${WORK_DIR:-$PWD/ai-usage-yearbook-2026}"
mkdir -p "$WORK_DIR"

# 1) 可选：把导出/本地会话转成统一 JSONL
node "$SKILL_DIR/scripts/import.mjs" \
  --tool qoder \
  --in ~/.qoder/projects/<项目目录> \
  --out "$WORK_DIR/conversations.jsonl"

# 2) 可选：算统计
node "$SKILL_DIR/scripts/analyze.mjs" \
  --input "$WORK_DIR/conversations.jsonl" \
  --out "$WORK_DIR/stats.json" \
  --from 2026-01-01 --to 2026-12-11

# 3) 可选：按模型/人工写好的 portrait.json 生成固定 HTML
node "$SKILL_DIR/scripts/build-report.mjs" \
  --stats "$WORK_DIR/stats.json" \
  --portrait "$WORK_DIR/portrait.json" \
  --template "$SKILL_DIR/assets/report-template.html" \
  --out "$WORK_DIR/report.html"
```

路径都以 `SKILL_DIR` / `WORK_DIR` 为准，所以从任意 cwd 都能跑；数据不会写进技能目录。

`package.json` 只用于本仓库开发和测试，没有 `dependencies`、`devDependencies`、`install` 或 `postinstall`：

```bash
npm test        # 可选：端到端烟雾测试，临时目录自动清理
npm run demo    # 可选：生成 demo-output/report.html
npm run check   # 可选：四个脚本的语法检查
```

## 目录结构

```text
.
├── SKILL.md                    # 核心技能文档：不依赖脚本也能完成方法论
├── README.md
├── references/
│   ├── prompts.md              # 可直接复制的统计/画像/写报告/质检提示词
│   ├── input-format.md         # 可选脚本格式 + digest 格式
│   ├── adapters.md             # 各工具导出路径与字段映射
│   ├── analysis-rules.md       # 指标定义、证据与隐私规则
│   ├── quality-gates.md        # 交付前检查表
│   └── html-spec.md            # 可选 HTML 模板的视觉与章节契约
├── assets/
│   └── report-template.html    # 可选固定模板
├── scripts/                    # 可选参考实现
│   ├── import.mjs
│   ├── analyze.mjs
│   ├── build-report.mjs
│   └── smoke-test.mjs
├── examples/                   # 合成样例，可直接拿来演示
├── docs/preview.png
├── package.json                # 仅开发/测试用，无第三方依赖
├── CHANGELOG.md
└── LICENSE
```

## 常见问题

**必须装 Node 或 npm 吗？**

纯技能方式不需要。只有想用仓库里的可选脚本时，才需要 Node.js 18+；仍然不需要 npm 安装任何包。

**必须先把对话转成 JSONL 吗？**

不需要。AI 可以直接读导出文件、本地会话或你粘贴的摘要。JSONL 是可选脚本的输入格式，不是方法论的起点。

**时间必须是一整年吗？**

不是。季度、项目周期、半年、某次重写都可以；封面写清真实范围即可。

**样本很少怎么办？**

只出数据摘要，不写画像和盲区。少于 5 个会话或 30 条用户轮次时，硬写画像会被质检打回。

## 已知限制与 Roadmap

- **脚本是可选实现**：模型侧的采集、统计、画像、文案和质检仍是核心，脚本不会替模型下结论。
- **多年区间聚合**：可选脚本的月度图最多 36 个月，超出会提示截断；纯文档方式可由模型按季度/年份聚合。
- **本地工具格式不稳定**：Cursor、Codex 等工具的本地库可能随版本变化，先读样本确认字段，不要猜。
- **Qoder 本地 JSONL 可能变化**：当前适配 `~/.qoder/projects/.../*.jsonl` 的 `message.role` / `message.content[]` 结构；升级后先核对字段。
- **时区**：活跃时段按运行环境或导出数据的本地时区统计，跨时区要在说明里写清。

## License

[MIT](LICENSE)
