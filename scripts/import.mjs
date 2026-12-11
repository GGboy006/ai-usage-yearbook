#!/usr/bin/env node
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const input = opt('--in');
let tool = opt('--tool', 'auto');
const out = opt('--out', 'conversations.jsonl');

if (!input) {
  console.error('用法: node import.mjs --tool <chatgpt|claude|generic|digest|auto> --in <文件> --out <conversations.jsonl>');
  process.exit(1);
}

const raw = fs.readFileSync(input, 'utf8');
let convs = [];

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
      const first = Array.isArray(data) ? data[0] : (data.conversations || [])[0];
      if (first && first.mapping) tool = 'chatgpt';
      else if (first && first.chat_messages) tool = 'claude';
      else tool = 'generic';
    }
    if (tool === 'chatgpt') convs = fromChatGPT(data);
    else if (tool === 'claude') convs = fromClaude(data);
    else convs = fromGeneric(data);
  }
}

convs = convs.filter((c) => c.messages && c.messages.some((m) => m.role === 'user' && m.text.trim()));
if (!convs.length) {
  console.error('没有解析出任何含用户消息的会话。检查 --tool 是否正确，或改用 digest 格式。');
  process.exit(1);
}

fs.writeFileSync(out, convs.map((c) => JSON.stringify(c)).join('\n') + '\n');
const turns = convs.reduce((n, c) => n + c.messages.filter((m) => m.role === 'user').length, 0);
console.log(`已写入 ${convs.length} 个会话、${turns} 条用户消息 → ${out}`);
console.log(`来源: ${[...new Set(convs.map((c) => c.source))].join(', ')}`);

function textOfParts(parts) {
  return (Array.isArray(parts) ? parts : [])
    .map((p) => (typeof p === 'string' ? p : (p && typeof p.text === 'string' ? p.text : '')))
    .join('\n')
    .trim();
}

function fromChatGPT(data) {
  const list = Array.isArray(data) ? data : (data.conversations || []);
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
  const list = Array.isArray(data) ? data : (data.conversations || []);
  return list.map((c, idx) => {
    const msgs = (c.chat_messages || []).map((m) => {
      const text = typeof m.text === 'string' ? m.text : textOfParts(m.content);
      return {
        role: m.sender === 'human' ? 'user' : 'assistant',
        text: String(text || '').trim(),
        ts: m.created_at,
      };
    }).filter((m) => m.text);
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
  const list = Array.isArray(data) ? data : (data.conversations || []);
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
