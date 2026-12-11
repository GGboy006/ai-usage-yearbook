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
