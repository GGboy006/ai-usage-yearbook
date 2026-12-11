#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const input = opt('--input');
const out = opt('--out', 'stats.json');
const fromArg = normDate(opt('--from'));
const toArg = normDate(opt('--to'));

if (!input) {
  console.error('用法: node analyze.mjs --input conversations.jsonl --out stats.json [--from 2026-01-01 --to 2026-12-11]');
  process.exit(1);
}

const TOPICS = [
  { name: '编程与调试', words: ['报错', '接口', '代码', '组件', '页面', '函数', '样式', '部署', '分支', '提交', '推送', '测试', '编译', 'bug', '异步', '路由', '小程序', '前端', '后端', '数据库', '日志'] },
  { name: '学习与理解', words: ['学习', '课程', '视频', '笔记', '讲解', '理解', '不懂', '看不懂', '老师', '概念', '原理', '模型', '训练', '推导'] },
  { name: '设计与体验', words: ['设计', '样式', '配色', '布局', '视觉', '交互', '动效', '截图', '导航', '菜单', '字体', '间距', '图标'] },
  { name: '文档与表达', words: ['文档', '日报', '周报', '总结', '提示词', 'prompt', '汇报', '邮件', '清单'] },
  { name: '运维与环境', words: ['网络', '代理', '端口', '环境', '安装', '配置', '登录', '权限', '证书', '域名', '构建'] },
  { name: '调研与选型', words: ['对比', '选型', '哪个好', '评测', '价格', '套餐', '方案', '取舍'] },
];

const MARKERS = {
  rework: ['不对', '错了', '不是这样', '搞复杂', '走错方向', '撤销', '重来', '重讲', '打回', '太繁琐', '没必要', '不需要', '先别做', '看不懂', '很乱'],
  evidence: ['证据', '接口', '源码', '看一下', '查查', '为什么', '日志', '报错', '复现'],
  decision: ['先评估', '先讨论', '先看', '别急', '先别', '按照你的建议', '先不', '评估好再做', '是否可行'],
  closure: ['提交', '推送', '日报', '确认', '合并', '可以了'],
  learning: ['看不懂', '白话', '简短', '重讲', '老师', '通俗', '举个例子', '一句话'],
};

const raw = fs.readFileSync(input, 'utf8').trim();
let convs;
try {
  const parsed = JSON.parse(raw);
  if (Array.isArray(parsed)) convs = parsed;
  else if (Array.isArray(parsed.conversations)) convs = parsed.conversations;
  else convs = [parsed];
} catch {
  convs = raw.split(/\r?\n/).filter(Boolean).map((line, i) => {
    try {
      return JSON.parse(line);
    } catch {
      throw new Error(`第 ${i + 1} 行不是合法 JSON`);
    }
  });
}

convs = convs.map((c, i) => {
  const messages = (c.messages || [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({ role: m.role, text: m.text.trim(), ts: m.ts }));
  return {
    id: c.id || `session:${i + 1}`,
    source: c.source || 'other',
    title: c.title || '未命名会话',
    project: c.project || '',
    startedAt: c.startedAt || (messages[0] && messages[0].ts) || '',
    endedAt: c.endedAt || (messages.length ? messages[messages.length - 1].ts : ''),
    messages,
  };
}).filter((c) => c.messages.some((m) => m.role === 'user'));

const dateOf = (c) => parseDate(c.startedAt) || parseDate(firstTs(c)) || parseDate(c.endedAt);
let undatedExcluded = 0;
if (fromArg || toArg) {
  convs = convs.filter((c) => {
    const d = dateOf(c);
    if (!d) { undatedExcluded++; return false; }
    const k = dayKey(d);
    if (fromArg && k < fromArg) return false;
    if (toArg && k > toArg) return false;
    return true;
  });
}

const userMsgs = [];
const days = new Set();
const monthly = new Map();
const weekdayHour = Array.from({ length: 7 }, () => Array(24).fill(0));
const bySource = new Map();
const sessionInfos = [];
let assistantTurns = 0;
let totalUserChars = 0;
let cjk = 0;
let latin = 0;
let datedSessions = 0;
let titledSessions = 0;

for (const c of convs) {
  const start = dateOf(c);
  if (start) datedSessions++;
  if (c.title && c.title !== '未命名会话') titledSessions++;

  const src = bySource.get(c.source) || { source: c.source, sessions: 0, userTurns: 0 };
  src.sessions++;
  if (start) bumpMonth(monthKey(start), 'sessions');

  let u = 0;
  let a = 0;
  for (const m of c.messages) {
    if (m.role === 'assistant') { a++; continue; }
    const t = parseDate(m.ts) || start;
    u++;
    const len = [...m.text].length;
    totalUserChars += len;
    if (t) {
      days.add(dayKey(t));
      weekdayHour[t.getDay()][t.getHours()]++;
      bumpMonth(monthKey(t), 'userTurns');
    }
    for (const ch of m.text) {
      if (/[\u4e00-\u9fff]/.test(ch)) cjk++;
      else if (/[A-Za-z]/.test(ch)) latin++;
    }
    userMsgs.push({ text: m.text, session: c });
  }
  src.userTurns += u;
  bySource.set(c.source, src);
  assistantTurns += a;

  const allText = c.messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n');
  sessionInfos.push({
    id: c.id,
    source: c.source,
    title: c.title,
    date: start ? dayKey(start) : null,
    userTurns: u,
    assistantTurns: a,
    topic: classify(allText),
    markers: detectMarkers(allText),
    excerpt: truncate(redact(firstUserText(c)), 52),
  });
}

const totalSessions = convs.length;
const totalUserTurns = userMsgs.length;

if (!totalSessions) {
  console.error('过滤后没有任何会话，检查 --from/--to 或输入文件。');
  process.exit(1);
}

const datedKeys = sessionInfos.map((s) => s.date).filter(Boolean).sort();
const startKey = fromArg || datedKeys[0] || '';
const endKey = toArg || datedKeys[datedKeys.length - 1] || '';
const range = startKey && endKey
  ? { start: startKey, end: endKey, days: diffDays(startKey, endKey) + 1 }
  : { start: null, end: null, days: 0 };

const monthlyOut = [];
if (range.start && range.end) {
  let [y, m] = range.start.split('-').map(Number);
  const [ey, em] = range.end.split('-').map(Number);
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 36) {
    const k = `${y}-${p2(m)}`;
    const v = monthly.get(k) || { sessions: 0, userTurns: 0 };
    monthlyOut.push({ month: k, sessions: v.sessions, userTurns: v.userTurns });
    m++;
    if (m > 12) { m = 1; y++; }
    guard++;
  }
}

const allUserText = userMsgs.map((m) => m.text).join('\n');
const topicCounts = new Map();
for (const s of sessionInfos) topicCounts.set(s.topic, (topicCounts.get(s.topic) || 0) + 1);
const topicList = [...topicCounts.entries()]
  .map(([name, sessions]) => ({ name, sessions, share: +(sessions / totalSessions).toFixed(3) }))
  .sort((a, b) => b.sessions - a.sessions);

const vocab = [...new Set(TOPICS.flatMap((t) => t.words))];
const keywords = vocab
  .map((term) => ({ term, count: countOcc(allUserText, term) }))
  .filter((x) => x.count > 0)
  .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
  .slice(0, 14);

const markers = {};
for (const [key, words] of Object.entries(MARKERS)) {
  const hitSessions = sessionInfos.filter((s) => s.markers[key]);
  const examples = [];
  for (const m of userMsgs) {
    if (examples.length >= 3) break;
    const hit = words.find((w) => m.text.includes(w));
    if (hit) examples.push({ session: m.session.title, excerpt: truncate(redact(m.text), 48) });
  }
  markers[key] = {
    sessions: hitSessions.length,
    share: +(hitSessions.length / totalSessions).toFixed(3),
    examples,
  };
}

const totals = {
  sessions: totalSessions,
  userTurns: totalUserTurns,
  assistantTurns,
  activeDays: days.size,
  avgUserChars: Math.round(totalUserChars / Math.max(1, totalUserTurns)),
  cjkRatio: +(cjk / Math.max(1, cjk + latin)).toFixed(3),
  reworkShare: markers.rework.share,
  decisionShare: markers.decision.share,
  closureShare: markers.closure.share,
};

const notes = [
  '主题分布为关键词粗分，仅供观察分布，不代表严谨分类。',
  '返工标记会话占比 = 含纠错词的会话数 / 总会话数，不等于真实返工次数。',
  '活跃时段按消息本地时间统计；没有时间戳的消息不计入热力图。',
];
if (totalSessions - datedSessions > 0) notes.push(`有 ${totalSessions - datedSessions} 个会话缺少日期，未计入月度与时段图。`);
if (undatedExcluded > 0) notes.push(`按时间过滤时排除了 ${undatedExcluded} 个无日期会话。`);
if (totalSessions < 5 || totalUserTurns < 30) notes.push('样本偏少，画像结论应降级为「样本不足」。');

const stats = {
  generatedAt: new Date().toISOString(),
  input: path.basename(input),
  range,
  totals,
  bySource: [...bySource.values()].sort((a, b) => b.sessions - a.sessions),
  monthly: monthlyOut,
  weekdayHour,
  topics: topicList,
  keywords,
  markers,
  sessions: sessionInfos,
  coverage: {
    sources: [...bySource.keys()],
    sessions: totalSessions,
    datedSessions,
    undatedSessions: totalSessions - datedSessions,
    titledSessions,
  },
  notes,
};

fs.writeFileSync(out, JSON.stringify(stats, null, 2));
console.log(`[stats] ${totalSessions} 个会话 / ${totalUserTurns} 条用户消息 / ${days.size} 个活跃日`);
console.log(`[stats] 区间: ${range.start || '未知'} → ${range.end || '未知'}`);
console.log(`[stats] 来源: ${stats.bySource.map((s) => `${s.source}(${s.sessions})`).join(', ')}`);
console.log(`[stats] 返工标记会话: ${markers.rework.sessions}/${totalSessions}；主题 Top: ${topicList.slice(0, 3).map((t) => `${t.name}(${t.sessions})`).join(', ')}`);
console.log(`[stats] 已写入 ${out}`);

function parseDate(v) {
  if (!v) return null;
  const s = String(v);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
function firstTs(c) {
  const m = c.messages.find((x) => x.ts);
  return m ? m.ts : '';
}
function firstUserText(c) {
  const m = c.messages.find((x) => x.role === 'user');
  return m ? m.text : '';
}
function dayKey(d) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
function monthKey(d) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
}
function diffDays(a, b) {
  const A = new Date(a + 'T00:00:00');
  const B = new Date(b + 'T00:00:00');
  return Math.round((B - A) / 86400000);
}
function bumpMonth(key, field) {
  const v = monthly.get(key) || { sessions: 0, userTurns: 0 };
  v[field]++;
  monthly.set(key, v);
}
function p2(n) {
  return String(n).padStart(2, '0');
}
function normDate(s) {
  const m = String(s || '').match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : '';
}
function countOcc(text, term) {
  return text.split(term).length - 1;
}
function classify(text) {
  let best = '其他';
  let score = 0;
  for (const t of TOPICS) {
    const hits = t.words.filter((w) => text.includes(w)).length;
    if (hits > score) { score = hits; best = t.name; }
  }
  return best;
}
function detectMarkers(text) {
  const result = {};
  for (const [key, words] of Object.entries(MARKERS)) {
    const hits = words.filter((w) => text.includes(w));
    if (hits.length) result[key] = hits;
  }
  return result;
}
function redact(s) {
  return String(s)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[邮箱]')
    .replace(/https?:\/\/\S+/g, '[链接]')
    .replace(/\b1[3-9]\d{9}\b/g, '[手机号]')
    .replace(/\b(?:sk|ghp|gho|xox[baprs])[-_][A-Za-z0-9_-]{10,}\b/g, '[密钥]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[长串]')
    .replace(/\s+/g, ' ')
    .trim();
}
function truncate(s, n) {
  const chars = [...s];
  return chars.length > n ? chars.slice(0, n).join('') + '…' : s;
}
