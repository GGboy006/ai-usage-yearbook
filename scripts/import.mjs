#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const argv = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const ALLOWED_TOOLS = ['auto', 'chatgpt', 'claude', 'generic', 'digest', 'qoder'];
const input = opt('--in');
let tool = opt('--tool', 'auto');
const out = opt('--out', 'conversations.jsonl');

if (!input) {
  console.error('用法: node import.mjs --tool <chatgpt|claude|generic|digest|qoder|auto> --in <文件或目录> --out <conversations.jsonl>');
  process.exit(1);
}
if (!ALLOWED_TOOLS.includes(tool)) {
  console.error(`未知 --tool：${tool}。可选：${ALLOWED_TOOLS.join(' | ')}`);
  process.exit(1);
}
if (!fs.existsSync(input)) {
  console.error(`输入不存在：${input}`);
  process.exit(1);
}

const inputIsDir = fs.statSync(input).isDirectory();
if (inputIsDir && tool === 'auto') tool = 'qoder';
if (inputIsDir && tool !== 'qoder') {
  console.error(`输入是目录：${input}。只有 --tool qoder 支持直接读取目录。`);
  process.exit(1);
}

let convs = [];
if (tool === 'qoder') {
  try {
    convs = await fromQoder(input);
  } catch (err) {
    console.error(`Qoder 导入失败：${err.message}`);
    process.exit(1);
  }
} else {
  let raw;
  try {
    raw = fs.readFileSync(input, 'utf8');
  } catch (err) {
    console.error(`无法读取输入文件：${input}（${err.code || err.message}）`);
    process.exit(1);
  }
  if (tool === 'digest') {
    convs = parseDigest(raw);
  } else {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      convs = parseDigest(raw);
    }

    if (data) {
      if (tool === 'auto') {
        const first = listOf(data)[0];
        if (first && first.mapping) tool = 'chatgpt';
        else if (first && first.chat_messages) tool = 'claude';
        else tool = 'generic';
      }
      if (tool === 'chatgpt') convs = fromChatGPT(data);
      else if (tool === 'claude') convs = fromClaude(data);
      else convs = fromGeneric(data);
    }
  }
}

convs = convs.filter((c) => c.messages && c.messages.some((m) => m.role === 'user' && m.text.trim()));
if (!convs.length) {
  console.error('没有解析出任何含用户消息的会话。检查 --tool 是否正确；Qoder 本地 JSONL 请用 --tool qoder；也可改用 digest 格式。');
  process.exit(1);
}

const outPath = path.resolve(out);
try {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, convs.map((c) => JSON.stringify(c)).join('\n') + '\n');
} catch (err) {
  console.error(`无法写入 ${out}：${err.message}`);
  process.exit(1);
}
const turns = convs.reduce((n, c) => n + c.messages.filter((m) => m.role === 'user').length, 0);
console.log(`已写入 ${convs.length} 个会话、${turns} 条用户消息 → ${out}`);
console.log(`来源: ${[...new Set(convs.map((c) => c.source))].join(', ')}`);

function listOf(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.conversations)) return data.conversations;
  if (data.conversations && typeof data.conversations === 'object') return [data.conversations];
  return [data];
}

function textOfParts(parts) {
  return (Array.isArray(parts) ? parts : [])
    .map((p) => (typeof p === 'string' ? p : (p && typeof p.text === 'string' ? p.text : '')))
    .join('\n')
    .trim();
}

function fromChatGPT(data) {
  const list = listOf(data);
  return list.map((c, idx) => {
    const msgs = [];
    for (const node of Object.values(c.mapping || {})) {
      const m = node && node.message;
      if (!m || !m.author) continue;
      const role = m.author.role;
      if (role !== 'user' && role !== 'assistant') continue;
      const text = textOfParts(m.content && m.content.parts);
      if (!text) continue;
      msgs.push({
        role,
        text,
        ts: m.create_time ? new Date(m.create_time * 1000).toISOString() : undefined,
      });
    }
    msgs.sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')));
    return {
      id: 'chatgpt:' + (c.id || c.conversation_id || idx + 1),
      source: 'chatgpt',
      title: c.title || '未命名会话',
      startedAt: msgs[0] && msgs[0].ts,
      endedAt: msgs.length ? msgs[msgs.length - 1].ts : undefined,
      messages: msgs,
    };
  });
}

function fromClaude(data) {
  const list = listOf(data);
  return list.map((c, idx) => {
    const msgs = (c.chat_messages || []).map((m) => {
      const role = m.sender === 'human' ? 'user' : m.sender === 'assistant' ? 'assistant' : null;
      if (!role) return null;
      const text = typeof m.text === 'string' ? m.text : textOfParts(m.content);
      return {
        role,
        text: String(text || '').trim(),
        ts: m.created_at,
      };
    }).filter((m) => m && m.text);
    return {
      id: 'claude:' + (c.uuid || c.id || idx + 1),
      source: 'claude',
      title: c.name || c.title || '未命名会话',
      startedAt: c.created_at || (msgs[0] && msgs[0].ts),
      endedAt: msgs.length ? msgs[msgs.length - 1].ts : undefined,
      messages: msgs,
    };
  });
}

function fromGeneric(data) {
  const list = listOf(data);
  return list.map((c, idx) => ({
    id: c.id || 'generic:' + (idx + 1),
    source: c.source || 'other',
    title: c.title || '未命名会话',
    project: c.project,
    startedAt: c.startedAt,
    endedAt: c.endedAt,
    messages: (c.messages || [])
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant'))
      .map((m) => ({ role: m.role, text: String(m.text || ''), ts: m.ts }))
      .filter((m) => m.text.trim()),
  }));
}

function parseDigest(text) {
  const sessions = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const heading = t.match(/^#{2,3}\s+(.+)$/);
    if (heading) {
      const titlePart = heading[1];
      const date = titlePart.match(/(20\d{2}-\d{2}-\d{2})/);
      cur = {
        id: 'digest:' + (sessions.length + 1),
        source: 'other',
        title: titlePart.split('|')[0].trim() || '未命名会话',
        startedAt: date ? date[1] : undefined,
        messages: [],
      };
      sessions.push(cur);
      continue;
    }
    const m = t.match(/^(?:[-*]\s*)?(?:用户|我|U|user)\s*[：:]\s*(.+)$/i);
    if (m && cur) cur.messages.push({ role: 'user', text: m[1].trim() });
  }
  return sessions;
}

// Qoder Desktop 本地会话：一行一条记录，正文在 message.content 的 text part 里。
// 只取用户/助手文本，跳过 tool_result、tool_use 和工具输出。
function qoderText(content) {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  return content
    .filter((p) => p && p.type === 'text' && typeof p.text === 'string')
    .map((p) => p.text)
    .join('\n')
    .trim();
}

function redactTitle(text) {
  return String(text || '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[邮箱]')
    .replace(/https?:\/\/\S+/g, '[链接]')
    .replace(/\b1[3-9]\d{9}\b/g, '[手机号]')
    .replace(/\/Users\/[^\s"'`]+/g, '[路径]')
    .replace(/[A-Za-z]:\\[^\s"'`]+/g, '[路径]')
    .replace(/\b(?:sk|ghp|gho|xox[baprs])[-_][A-Za-z0-9_-]{10,}\b/g, '[密钥]')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateTitle(text) {
  const chars = [...String(text || '')];
  return chars.length > 30 ? chars.slice(0, 30).join('') + '…' : chars.join('');
}

async function readQoderSession(file) {
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  const messages = [];
  let sessionId = '';
  let firstTs = '';
  let lastTs = '';
  let firstUser = '';
  try {
    for await (const line of rl) {
      if (!line.trim()) continue;
      let rec;
      try {
        rec = JSON.parse(line);
      } catch {
        continue;
      }
      if (!sessionId && typeof rec.sessionId === 'string') sessionId = rec.sessionId;
      const role = rec.message && rec.message.role;
      if (role !== 'user' && role !== 'assistant') continue;
      if (rec.toolUseResult) continue;
      const text = qoderText(rec.message.content);
      if (!text) continue;
      const ts = typeof rec.timestamp === 'string' ? rec.timestamp : '';
      if (ts) {
        if (!firstTs) firstTs = ts;
        lastTs = ts;
      }
      if (role === 'user' && !firstUser) firstUser = text;
      messages.push({ role, text, ts: ts || undefined });
    }
  } finally {
    rl.close();
  }
  if (!messages.some((m) => m.role === 'user')) return null;

  const fallbackId = path.basename(file, path.extname(file));
  const idPart = sessionId || fallbackId;
  const title = truncateTitle(redactTitle(firstUser));
  return {
    id: 'qoder:' + idPart,
    source: 'qoder',
    title: title || ('Qoder 会话 ' + idPart.slice(0, 8)),
    startedAt: firstTs || undefined,
    endedAt: lastTs || undefined,
    messages,
  };
}

async function fromQoder(input) {
  const files = fs.statSync(input).isDirectory()
    ? fs.readdirSync(input)
      .filter((name) => name.toLowerCase().endsWith('.jsonl'))
      .sort()
      .map((name) => path.join(input, name))
    : [input];
  if (!files.length) throw new Error(`目录里没有 .jsonl 会话文件：${input}`);

  const sessions = [];
  for (const file of files) {
    const session = await readQoderSession(file);
    if (session) sessions.push(session);
  }
  return sessions;
}
