#!/usr/bin/env node
/**
 * 端到端烟雾测试：用 examples/ 的合成数据跑通
 * import → analyze → build，并检查报告占位符与隐私泄漏。
 *
 *   node scripts/smoke-test.mjs            # 在系统临时目录运行，结束后清理
 *   node scripts/smoke-test.mjs --out demo-output --keep
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, fallback = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const keep = argv.includes('--keep');
const requestedOut = opt('--out');
const isTemp = !requestedOut;
const outDir = requestedOut
  ? path.resolve(root, requestedOut)
  : fs.mkdtempSync(path.join(os.tmpdir(), 'ai-usage-yearbook-'));

fs.mkdirSync(outDir, { recursive: true });

let checks = 0;
const check = (cond, message) => {
  checks++;
  if (!cond) throw new Error(`检查失败：${message}`);
  console.log(`  ✓ ${message}`);
};

const run = (script, args) => {
  console.log(`$ node scripts/${script} ${args.map((a) => (a.includes(' ') ? JSON.stringify(a) : a)).join(' ')}`);
  const res = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.status !== 0) {
    if (res.stderr) process.stderr.write(res.stderr);
    throw new Error(`${script} 退出码 ${res.status}`);
  }
};

const readJsonl = (file) => fs.readFileSync(file, 'utf8')
  .split(/\r?\n/)
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line));

const importTool = (tool, input, name) => {
  const out = path.join(outDir, name);
  run('import.mjs', ['--tool', tool, '--in', input, '--out', out]);
  const convs = readJsonl(out);
  check(convs.length > 0, `${tool} 导入得到会话`);
  check(convs.every((c) => c.messages.some((m) => m.role === 'user' && m.text.trim())), `${tool} 会话都含用户消息`);
  return convs;
};

const runFail = (script, args, needle) => {
  const res = spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  const text = `${res.stdout || ''}${res.stderr || ''}`;
  check(res.status !== 0, `${script} 按预期失败`);
  if (needle) check(text.includes(needle), `${script} 错误信息包含「${needle}」`);
};

const writeJsonl = (file, items) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, items.map((x) => JSON.stringify(x)).join('\n') + '\n');
};

let success = false;
try {
  console.log(`工作目录：${outDir}\n`);

  // 1. digest → conversations.jsonl
  const convPath = path.join(outDir, 'conversations.jsonl');
  run('import.mjs', ['--tool', 'digest', '--in', 'examples/digest.md', '--out', convPath]);
  const convs = readJsonl(convPath);
  const userTurns = convs.reduce(
    (n, c) => n + c.messages.filter((m) => m.role === 'user').length,
    0,
  );
  check(convs.length >= 5, `会话数 ${convs.length} ≥ 5`);
  check(userTurns >= 30, `用户轮次 ${userTurns} ≥ 30`);
  check(convs.every((c) => c.startedAt), 'digest 会话带日期');

  // 2. 单行 JSONL 的兼容性（曾经会被误判为空）
  const oneLine = path.join(outDir, 'one-conversation.jsonl');
  fs.writeFileSync(oneLine, JSON.stringify(convs[0]) + '\n');
  const oneStatsPath = path.join(outDir, 'one-stats.json');
  run('analyze.mjs', ['--input', oneLine, '--out', oneStatsPath]);
  const oneStats = JSON.parse(fs.readFileSync(oneStatsPath, 'utf8'));
  check(oneStats.totals.sessions === 1, '单行 JSONL 也能统计出 1 个会话');

  // 3. 全量统计
  const statsPath = path.join(outDir, 'stats.json');
  run('analyze.mjs', ['--input', convPath, '--out', statsPath]);
  const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
  check(stats.totals.sessions === convs.length, 'stats 会话数与输入一致');
  check(stats.totals.userTurns === userTurns, 'stats 用户轮次与输入一致');
  check(stats.weekdayHour.length === 7 && stats.weekdayHour.every((r) => r.length === 24), '热力图为 7×24');
  check(stats.monthly.length === 12, '月度分布覆盖 12 个月');
  check(stats.topics.length > 0, '主题分布非空');
  check(stats.input === 'conversations.jsonl', 'stats.input 只保留文件名，不带路径');

  // 4. 生成报告
  const reportPath = path.join(outDir, 'report.html');
  run('build-report.mjs', [
    '--stats', statsPath,
    '--portrait', 'examples/portrait.example.json',
    '--template', 'assets/report-template.html',
    '--out', reportPath,
  ]);
  const report = fs.readFileSync(reportPath, 'utf8');
  check(report.includes('<title>AI 使用年鉴 · 2026</title>'), '报告年份占位符已替换');
  check(!report.includes('__YEAR__'), '没有残留 __YEAR__');
  check(!report.includes('<!--__'), '没有残留 HTML 占位符');
  check(!report.includes('"input":'), '报告未嵌入输入路径');
  check(!report.includes('"sessions":['), '报告未嵌入会话明细');
  check(!report.includes(root), '报告未嵌入本机项目路径');
  check(!report.includes(os.homedir()), '报告未嵌入用户主目录');
  check(report.includes('id="stat-cards"'), '报告模板结构完整');
  check(report.includes('先要评估再动手'), '画像文本已写入报告');

  // 5. 其他导入器
  importTool('chatgpt', 'examples/chatgpt-export.json', 'chatgpt.jsonl');
  importTool('claude', 'examples/claude-export.json', 'claude.jsonl');
  importTool('generic', 'examples/generic-export.json', 'generic.jsonl');

  // 6. Qoder 本地会话：跳过 tool_result，标题脱敏，输出目录自动创建
  const qoderOut = path.join(outDir, 'nested', 'deep', 'qoder.jsonl');
  run('import.mjs', ['--tool', 'qoder', '--in', 'examples/qoder-session.jsonl', '--out', qoderOut]);
  const qoderConvs = readJsonl(qoderOut);
  const qoder = qoderConvs[0];
  check(qoderConvs.length === 1, 'qoder 单文件导入得到 1 个会话');
  check(qoder.messages.filter((m) => m.role === 'user').length === 2, 'qoder tool_result 未被算作用户发言');
  check(qoder.messages.filter((m) => m.role === 'assistant').length === 2, 'qoder 助手文本已提取');
  check(qoder.title.includes('[路径]') && qoder.title.includes('[邮箱]'), 'qoder 标题已脱敏');
  check(!qoder.title.includes('/Users/demo') && !qoder.title.includes('test@example.com'), 'qoder 标题不含原始路径和邮箱');

  const qoderDir = path.join(outDir, 'qoder-dir');
  fs.mkdirSync(path.join(qoderDir, 'subagents'), { recursive: true });
  fs.copyFileSync(path.join(root, 'examples/qoder-session.jsonl'), path.join(qoderDir, 'session.jsonl'));
  fs.copyFileSync(path.join(root, 'examples/qoder-session.jsonl'), path.join(qoderDir, 'subagents', 'agent-x.jsonl'));
  const qoderDirOut = path.join(outDir, 'qoder-dir.jsonl');
  run('import.mjs', ['--tool', 'auto', '--in', qoderDir, '--out', qoderDirOut]);
  check(readJsonl(qoderDirOut).length === 1, 'qoder 目录导入只读顶层 .jsonl，忽略 subagents');

  // 7. 单对象导出（不是数组）也能导入
  const genericFirst = JSON.parse(fs.readFileSync(path.join(root, 'examples/generic-export.json'), 'utf8'));
  const singleObject = path.join(outDir, 'single-object.json');
  fs.writeFileSync(singleObject, JSON.stringify(Array.isArray(genericFirst) ? genericFirst[0] : genericFirst));
  const singleOut = path.join(outDir, 'single-object.jsonl');
  run('import.mjs', ['--tool', 'generic', '--in', singleObject, '--out', singleOut]);
  check(readJsonl(singleOut).length === 1, '单对象 JSON 导入得到 1 个会话');

  // 8. 跨年、多日会话与长区间提示
  const multiPath = path.join(outDir, 'multi-range.jsonl');
  writeJsonl(multiPath, [
    {
      id: 'multi-day', source: 'other', title: '跨年会话',
      startedAt: '2025-12-30T10:00:00.000Z', endedAt: '2026-01-05T10:00:00.000Z',
      messages: [
        { role: 'user', text: '先看日志', ts: '2025-12-30T10:00:00.000Z' },
        { role: 'assistant', text: '好', ts: '2025-12-30T10:01:00.000Z' },
        { role: 'user', text: '继续', ts: '2026-01-05T10:00:00.000Z' },
      ],
    },
    {
      id: 'feb', source: 'other', title: '二月会话',
      startedAt: '2026-02-01T09:00:00.000Z',
      messages: [{ role: 'user', text: '再试一次', ts: '2026-02-01T09:00:00.000Z' }],
    },
  ]);
  const multiStatsPath = path.join(outDir, 'multi-stats.json');
  run('analyze.mjs', ['--input', multiPath, '--out', multiStatsPath]);
  const multiStats = JSON.parse(fs.readFileSync(multiStatsPath, 'utf8'));
  check(multiStats.range.start === '2025-12-30' && multiStats.range.end === '2026-02-01', '跨年多日会话区间取到最后一天');
  check(
    JSON.stringify(multiStats.monthly.map((m) => m.month)) === JSON.stringify(['2025-12', '2026-01', '2026-02']),
    '跨年月度桶连续且不丢月份',
  );
  check(multiStats.monthly.reduce((n, m) => n + m.userTurns, 0) === 3, '跨月用户轮次全部计入');
  check(multiStats.notes.some((n) => n.includes('跨越多日')), '多日会话有说明');

  const longPath = path.join(outDir, 'long-range.jsonl');
  writeJsonl(longPath, [
    {
      id: 'long', source: 'other', title: '长区间',
      startedAt: '2020-01-01T00:00:00.000Z', endedAt: '2026-12-11T00:00:00.000Z',
      messages: [{ role: 'user', text: '六年记录', ts: '2020-01-01T00:00:00.000Z' }],
    },
  ]);
  const longStatsPath = path.join(outDir, 'long-stats.json');
  run('analyze.mjs', ['--input', longPath, '--out', longStatsPath]);
  const longStats = JSON.parse(fs.readFileSync(longStatsPath, 'utf8'));
  check(longStats.range.months === 84 && longStats.monthly.length === 36, '超长区间月度图截到 36 个月');
  check(longStats.notes.some((n) => n.includes('84 个月')), '长区间截断有说明');

  // 9. 错误信息可读
  runFail('import.mjs', ['--tool', 'nope', '--in', 'examples/digest.md'], '未知 --tool');
  runFail('import.mjs', ['--tool', 'generic', '--in', 'examples'], '只有 --tool qoder 支持直接读取目录');
  runFail('analyze.mjs', ['--input', convPath, '--from', '2026-13-01'], '--from 日期无效');
  runFail('build-report.mjs', [
    '--stats', path.join(outDir, 'missing.json'),
    '--portrait', 'examples/portrait.example.json',
    '--template', 'assets/report-template.html',
  ], '无法读取 --stats');

  // 10. 报告输出目录自动创建
  const nestedReport = path.join(outDir, 'nested', 'deep', 'report.html');
  run('build-report.mjs', [
    '--stats', statsPath,
    '--portrait', 'examples/portrait.example.json',
    '--template', 'assets/report-template.html',
    '--out', nestedReport,
  ]);
  check(fs.existsSync(nestedReport), 'build-report 自动创建输出目录');

  console.log(`\n通过 ${checks} 项检查。`);
  success = true;
} catch (err) {
  console.error(`\n${err.message}`);
  process.exitCode = 1;
} finally {
  if (success && isTemp && !keep) {
    fs.rmSync(outDir, { recursive: true, force: true });
    console.log('临时目录已清理。');
  } else {
    console.log(`输出目录：${outDir}`);
    if (success) {
      console.log(`用浏览器打开：${path.join(outDir, 'report.html')}`);
    }
  }
}
