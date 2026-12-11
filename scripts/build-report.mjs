#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const statsPath = opt('--stats');
const portraitPath = opt('--portrait');
const templatePath = opt('--template');
const out = opt('--out', 'report.html');

if (!statsPath || !portraitPath || !templatePath) {
  console.error('用法: node build-report.mjs --stats stats.json --portrait portrait.json --template assets/report-template.html --out report.html');
  process.exit(1);
}

const stats = readJson(statsPath, '--stats');
const portrait = readJson(portraitPath, '--portrait');
let html = readText(templatePath, '--template');

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const para = (v) => esc(v).replace(/\n/g, '<br>');
const list = (v) => (Array.isArray(v) ? v : []);
const put = (token, payload) => {
  html = html.replaceAll(token, () => payload);
};
const empty = (text) => `<p class="empty">${esc(text)}</p>`;

const endDate = (stats.range && stats.range.end) || new Date().toISOString().slice(0, 10);
const year = String(endDate).slice(0, 4) || String(new Date().getFullYear());
const rangeText = stats.range && stats.range.start ? `${stats.range.start} — ${stats.range.end}` : '日期覆盖不足';
const generated = new Date().toLocaleString('zh-CN', { hour12: false });

put('__YEAR__', esc(year));
put('__RANGE__', esc(rangeText));
put('__GENERATED__', esc(generated));

put('<!--__HEADLINE__-->', `<p class="headline">${para(portrait.headline || '样本不足，暂不下结论。')}</p>`);

const keywordHtml = list(portrait.keywords)
  .map((k) => `<span class="chip">${esc(k)}</span>`)
  .join('');
put('<!--__KEYWORDS__-->', keywordHtml || '<span class="muted">关键词样本不足</span>');

const traits = list(portrait.traits).map((t, i) => {
  const evidence = list(t.evidence).map((e) => {
    if (typeof e === 'string') return `<li>${para(e)}</li>`;
    const src = e && e.session ? `<span class="src">${esc(e.session)}</span>` : '';
    return `<li>${src}${para(e && e.paraphrase ? e.paraphrase : '')}</li>`;
  }).join('');
  const badge = t && t.speculative
    ? '<span class="badge badge--spec">推测</span>'
    : '<span class="badge">有证据</span>';
  return `<article class="trait">
  <div class="trait__no">${String(i + 1).padStart(2, '0')}</div>
  <div class="trait__body">
    <h3>${esc(t && t.title ? t.title : '')} ${badge}</h3>
    <p class="trait__conclusion">${para(t && t.conclusion ? t.conclusion : '')}</p>
    ${evidence ? `<div class="evidence"><div class="kicker">证据</div><ul>${evidence}</ul></div>` : ''}
    ${t && t.meaning ? `<div class="meaning"><span class="kicker">这意味着</span>${para(t.meaning)}</div>` : ''}
  </div>
</article>`;
}).join('');
put('<!--__TRAITS__-->', traits || empty('画像样本不足，未下结论。'));

const blinds = list(portrait.blindspots).map((b) => `<article class="blind">
  <h3>${esc(b && b.title ? b.title : '')}</h3>
  <p><span class="kicker">现象</span>${para(b && b.phenomenon ? b.phenomenon : '')}</p>
  <p><span class="kicker">代价</span>${para(b && b.cost ? b.cost : '')}</p>
</article>`).join('');
put('<!--__BLINDSPOTS__-->', blinds || empty('样本不足以确认盲区，不硬写。'));

const changes = list(portrait.changes).map((c) => {
  if (typeof c === 'string') return `<li><p>${para(c)}</p></li>`;
  const delta = `<div class="delta"><span class="then">${para(c && c.then ? c.then : '')}</span><span class="arrow">→</span><span class="now">${para(c && c.now ? c.now : '')}</span></div>`;
  const src = c && c.evidence ? `<div class="src">${esc(c.evidence)}</div>` : '';
  return `<li>${delta}${src}</li>`;
}).join('');
put('<!--__CHANGES__-->', changes ? `<ul class="changes">${changes}</ul>` : empty('样本不足以判断变化，不硬写。'));

const suggestions = list(portrait.suggestions).map((s, i) => `<li class="suggestion">
  <span class="suggestion__no">${String(i + 1).padStart(2, '0')}</span>
  <div>
    <h3>${esc(s && s.title ? s.title : '')}</h3>
    <p class="suggestion__action">${para(s && s.action ? s.action : '')}</p>
    ${s && s.why ? `<p class="why">${para(s.why)}</p>` : ''}
  </div>
</li>`).join('');
put('<!--__SUGGESTIONS__-->', suggestions || empty('暂无建议。'));

const insufficient = list(portrait.insufficient).map((x) => `<li>${para(x)}</li>`).join('');
put('<!--__INSUFFICIENT__-->', insufficient
  ? `<div class="insufficient"><div class="kicker">样本不足</div><ul>${insufficient}</ul></div>`
  : '');

// 只把报告实际用到的聚合数据写进 HTML，避免把输入路径、会话标题和摘录带进可分享的文件。
const embedded = {
  generatedAt: stats.generatedAt,
  range: stats.range,
  totals: stats.totals,
  bySource: stats.bySource,
  monthly: stats.monthly,
  weekdayHour: stats.weekdayHour,
  topics: stats.topics,
  keywords: stats.keywords,
  coverage: stats.coverage,
  notes: stats.notes,
};
const safeStats = JSON.stringify(embedded)
  .replace(/</g, '\\u003c')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029');
put('__STATS__', safeStats);

if (html.includes('<!--__') || html.includes('__YEAR__') || html.includes('__STATS__')) {
  console.warn('[report] 模板里还有未替换的占位符，检查 template 是否与 html-spec.md 一致。');
}

const outPath = path.resolve(out);
try {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html);
} catch (err) {
  console.error(`无法写入 ${out}：${err.code || err.message}`);
  process.exit(1);
}
const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(`[report] 已生成 ${out}（${kb} KB）`);
console.log(`[report] 年份 ${year}；区间 ${rangeText}`);
console.log('[report] 提醒：打开浏览器检查封面、图表和打印分页。');

function readText(file, flag) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (err) {
    console.error(`无法读取 ${flag} 文件：${file}（${err.code || err.message}）`);
    process.exit(1);
  }
}

function readJson(file, flag) {
  const raw = readText(file, flag);
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.error(`${flag} 不是合法 JSON：${file}（${err.message}）`);
    process.exit(1);
  }
}
