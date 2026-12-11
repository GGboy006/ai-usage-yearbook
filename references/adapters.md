# 各工具的数据入口

先探测，再确认字段，最后批量。任何路径都可能随版本变化，读第一条样本核对后再转换。

本文件描述的是采集事实；下面的转换命令属于**可选脚本**，不是使用前提。纯文档方式可以让模型直接读导出/本地文件或粘贴摘要。

> 路径约定：`SKILL_DIR` 是技能目录（`SKILL.md` 所在目录），`WORK_DIR` 是当前工作目录下选定的输出目录。

## 优先级

1. 当前会话能直接读的（Qoder MCP、本机文件）
2. 用户已导出的官方文件
3. 用户粘贴的 digest
4. 读不到就写「未接入」，不猜

## Qoder Desktop

- 首选 MCP：`list_chat_sessions`（limit, archived）+ `read_chat_session`（sessionId, turnLimit, includeToolOutputs: false）。
- 本地兜底：`~/.qoder/projects/<编码后的工作区路径>/<sessionId>.jsonl`。一行一条记录，`sessionId`、`timestamp` 在顶层，正文在 `message.content`。
- 可选脚本转换：

  ```bash
  # 整个项目目录：每个顶层 .jsonl 变成一个会话，subagents/ 不递归
  node "$SKILL_DIR/scripts/import.mjs" --tool qoder --in ~/.qoder/projects/<项目目录> --out "$WORK_DIR/conversations.jsonl"

  # 单个会话文件
  node "$SKILL_DIR/scripts/import.mjs" --tool qoder --in ~/.qoder/projects/<项目目录>/<sessionId>.jsonl --out "$WORK_DIR/conversations.jsonl"
  ```

- 只取 `message.role` 为 `user` / `assistant` 且含 `{ "type": "text" }` 的内容；`tool_use`、`tool_result`、带 `toolUseResult` 的记录和 `attachment` 等元数据记录全部跳过。Qoder 会把工具结果也写成 `role: "user"`，不跳过会让用户轮次虚高几十倍。
- 会话标题由首条用户文本截断生成，并对邮箱、链接、手机号、本机路径和密钥做脱敏；正文不做二次改写。
- 画像阶段只需要用户消息与标题；工具调用、文件 diff、命令输出一律不进入分析。

## Cursor

- macOS：`~/Library/Application Support/Cursor/User/globalStorage/state.vscdb`（SQLite）。
- Windows：`%APPDATA%\Cursor\User\globalStorage\state.vscdb`。
- 常见表 `cursorDiskKV`，键前缀 `composerData:`、`bubbleId:`。先用 `sqlite3` 看 schema 和一条值，再决定映射；不同版本字段会变。
- 没有 `sqlite3` 或字段对不上：让用户导出，或改用 digest。不要为读一个库安装重型依赖。

## Codex CLI

- 常见路径：`~/.codex/sessions/**/rollout-*.jsonl`。
- 逐行 JSON，先确认消息类型与角色字段；只取用户输入。
- 老版本可能没有独立会话标题，用首条用户消息前 20 字代替，并在 coverage 里注明。

## ChatGPT

- 官方导出：Settings → Data controls → Export data，邮件里下载 zip，取 `conversations.json`。
- 结构：数组，每项含 `title`、`create_time`（epoch 秒）、`mapping`（节点树）。遍历 `mapping`，取 `message.author.role` 为 `user` / `assistant`，正文在 `content.parts`。
- 可选转换：`node "$SKILL_DIR/scripts/import.mjs" --tool chatgpt --in conversations.json --out "$WORK_DIR/conversations.jsonl"`

## Claude

- 官方导出：Settings → Privacy → Export data，取 `conversations.json`。
- 结构：数组，每项含 `name`、`created_at`、`chat_messages`（`sender` 为 `human` / `assistant`）。
- 可选转换：`node "$SKILL_DIR/scripts/import.mjs" --tool claude --in conversations.json --out "$WORK_DIR/conversations.jsonl"`

## Kimi / 豆包 / WorkBuddy

- 多数是云端产品，本机没有稳定可读的会话库。
- 优先让用户用产品自带的「导出 / 分享」功能，或复制 10~20 个代表性会话按 digest 格式粘贴。
- 不要声称能自动读取这些产品；读不到就在覆盖表写「未接入」。

## 通用 JSON

已经是 `conversations.jsonl` 同构的数组或 JSONL：

```bash
node "$SKILL_DIR/scripts/import.mjs" --tool generic --in export.json --out "$WORK_DIR/conversations.jsonl"
```

## 隐私处理

- 采集阶段就把公司、客户、项目代号替换成抽象词（如「某后台」「某 App」）。
- 不采集：密钥、token、cookie、手机号、邮箱、完整 URL、代码块、数据库连接串。
- 脚本会对摘录做二次脱敏，但不要依赖它兜底；人工复核一遍再写画像。
- 所有处理在本机完成，不把导出文件上传到第三方。
