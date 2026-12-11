# Changelog

## 0.3.0 - 2026-12-11

重新定位为“Qoder skill / 方法论优先”，脚本降级为可选实现。

- 重写 `SKILL.md`：不依赖脚本也能完成采集、区间设定、统计维度、少样本处理、报告结构、图表、画像、文案、隐私和质检。
- 新增 `references/prompts.md`：可复制的清单/统计、画像、逐章写报告、隐私质检和一条龙提示词。
- README 改为技能安装优先：支持 clone / symlink / copy 到 `~/.qoder/skills/`，装好后直接对 AI 说“帮我做一份 AI 使用总结”。
- 明确 `conversations.jsonl` / `stats.json` / `report.html` 是可选脚本的中间格式，不是使用前提。
- 文档中的脚本命令改为相对 `SKILL_DIR` 的调用，避免从任意 cwd 失效；脚本本身未增加功能。
- `input-format.md`、`adapters.md`、`analysis-rules.md`、`quality-gates.md`、`html-spec.md` 同步标注“可选脚本”和纯文档方式边界。

## 0.2.0 - 2026-12-11

体验修复与 Qoder 本地适配。

- 新增 `--tool qoder`：直接读取 `~/.qoder/projects` 下的单个 JSONL 或项目目录；跳过 `tool_use` / `tool_result` / 元数据记录，避免把工具输出算成用户发言。
- Qoder 导入的目录模式只读顶层 `.jsonl`，不递归 `subagents/`；标题对邮箱、链接、手机号、本机路径和密钥做脱敏。
- 修复跨年、多日会话的统计区间：区间结束日取会话最后一条消息，月度桶连续补齐，不再丢月份。
- 统计超过 36 个月的区间时，在 `notes` 中明确提示月度图截断。
- `analyze.mjs` 现在支持 `YYYY-M-D` 日期输入，并对无效日期、缺失文件、目录输入和非法 JSON 给出可读错误。
- `import.mjs` 支持单对象导出、未知 `--tool` 校验、目录输入提示；`build-report.mjs` 对缺失/损坏的 stats、portrait、template 给出可读错误。
- 三个脚本都会自动创建 `--out` 的父目录。
- 烟雾测试扩展到 47 项，覆盖 Qoder、单对象、跨年区间、长区间提示和错误路径。

## 0.1.0 - 2026-12-11

首次公开发布。

- 支持 ChatGPT、Claude 官方导出，以及通用 JSON / JSONL 和 Markdown digest 四种输入。
- 提供会话统计：会话数、用户轮次、活跃天数、月度分布、星期 × 小时热力图、主题粗分、高频词、协作信号词。
- 提供单文件 HTML 报告模板，内联 CSS/JS，离线可打开，支持 A4 打印。
- 提供人物画像 schema 与质量检查清单，画像逐条附证据，推测单独标注。
- 新增 `npm run demo` 与 `npm test`：用合成数据跑通 import → analyze → build，并检查占位符残留与路径泄漏。
- 报告内嵌数据只保留聚合统计，不再写入会话标题、摘录和输入文件路径。
