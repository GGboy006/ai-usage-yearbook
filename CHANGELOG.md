# Changelog

## 0.1.0 - 2026-12-11

首次公开发布。

- 支持 ChatGPT、Claude 官方导出，以及通用 JSON / JSONL 和 Markdown digest 四种输入。
- 提供会话统计：会话数、用户轮次、活跃天数、月度分布、星期 × 小时热力图、主题粗分、高频词、协作信号词。
- 提供单文件 HTML 报告模板，内联 CSS/JS，离线可打开，支持 A4 打印。
- 提供人物画像 schema 与质量检查清单，画像逐条附证据，推测单独标注。
- 新增 `npm run demo` 与 `npm test`：用合成数据跑通 import → analyze → build，并检查占位符残留与路径泄漏。
- 报告内嵌数据只保留聚合统计，不再写入会话标题、摘录和输入文件路径。
