// AI 助学 + 注册码端到端测试：使用本地 Mock LLM 与临时数据库，不接触真实 DeepSeek Key 与用户数据
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { encryptLicense, todayLocal, daysLeft } from '../server/license.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_PORT = 8796; const BASE = `http://127.0.0.1:${APP_PORT}`;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eng-ai-test-'));
const dbPath = path.join(tmpDir, 'test.db');
let pass = 0; let fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass += 1; else fail += 1; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };

/* ---------------- Mock DeepSeek ---------------- */
const calls = [];
const mock = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    let body = {}; try { body = JSON.parse(raw || '{}'); } catch { /* ignore */ }
    calls.push({ url: req.url, auth: req.headers.authorization || '', body });
    const sys = String(body.messages?.[0]?.content || '');
    const isConv = sys.includes('English conversation partner');
    const isFeedback = !!body.response_format;
    if (isFeedback) {
      const content = JSON.stringify({
        overall: '表达很清楚，能主动提问；注意过去时的使用。',
        corrections: [{ original: 'I go to library yesterday.', corrected: 'I went to the library yesterday.', reason: 'yesterday 要用一般过去时，library 前加 the。' }],
        upgrades: [{ basic: 'I am very happy.', better: 'I am really glad to hear that.', tip: '更自然的口语表达。' }],
        suggestedReply: 'What do you usually do there?（你通常在那里做什么？）',
        nextTip: '下次试着用 because 把理由说完整。',
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }));
      return;
    }
    const reply = isConv ? 'That sounds interesting! What do you like most about it?' : '模拟回复：这是来自 Mock DeepSeek 的讲解内容。';
    if (body.stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
      const parts = [reply.slice(0, Math.ceil(reply.length / 2)), reply.slice(Math.ceil(reply.length / 2))];
      let i = 0;
      const timer = setInterval(() => {
        if (i < parts.length) { res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parts[i] } }] })}\n\n`); i += 1; }
        else { clearInterval(timer); res.write('data: [DONE]\n\n'); res.end(); }
      }, 15);
    } else {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '连接成功' } }] }));
    }
  });
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const mockPort = mock.address().port;

const child = spawn(process.execPath, ['--no-warnings', 'server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(APP_PORT), APP_DB_PATH: dbPath, DEEPSEEK_BASE_URL: `http://127.0.0.1:${mockPort}` }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
child.stdout.on('data', (d) => { serverLog += d.toString(); });
child.stderr.on('data', (d) => { serverLog += d.toString(); });

let cookie = '';
async function req(method, p, body, raw = false) {
  const res = await fetch(`${BASE}${p}`, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const sc = res.headers.getSetCookie?.() || []; const set = sc.find((s) => s.startsWith('eng_token=')); if (set) cookie = set.split(';')[0];
  const ct = res.headers.get('content-type') || '';
  if (raw) return { status: res.status, ct, text: await res.text() };
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.text();
  return { status: res.status, ct, data };
}
function sseText(raw) {
  let full = '';
  for (const line of String(raw || '').split('\n')) {
    const s = line.trim(); if (!s.startsWith('data:')) continue;
    const p = s.slice(5).trim(); if (p === '[DONE]') continue;
    try { const j = JSON.parse(p); if (j.delta) full += j.delta; if (j.error) full += `[ERROR:${j.error}]`; } catch { /* ignore */ }
  }
  return full;
}
async function waitHealth() {
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return true; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

try {
  const up = await waitHealth();
  ok('测试服务启动（临时数据库 + Mock LLM）', up, up ? '' : serverLog.slice(0, 300));
  if (!up) throw new Error('server did not start');

  const login = await req('POST', '/api/auth/login', { username: 'student', password: '123456' });
  ok('临时库默认账号登录', login.status === 200 && cookie.startsWith('eng_token='));

  const un = await req('POST', '/api/ai/chat', { messages: [{ role: 'user', content: 'hi' }] });
  ok('未授权调用 AI 返回 403 LICENSE_REQUIRED', un.status === 403 && un.data?.code === 'LICENSE_REQUIRED' && String(un.data?.message || '').includes('注册码'), un.data?.code);
  const lic0 = await req('GET', '/api/license');
  ok('初始授权状态 missing', lic0.status === 200 && lic0.data.license.active === false && lic0.data.license.reason === 'missing');
  ok('未授权时没有任何 LLM 请求发出', calls.length === 0);

  const bad = await req('POST', '/api/license/activate', { code: 'GKL1.bad.bad.bad' });
  ok('篡改/非法注册码被拒绝（400）', bad.status === 400 && String(bad.data?.error || '').length > 0, bad.data?.error);
  const expiredCode = encryptLicense({ key: 'sk-test-expired-123456', exp: '2020-01-01', note: 'expired test' });
  const exp = await req('POST', '/api/license/activate', { code: expiredCode });
  ok('过期注册码被拒绝并提示到期日（400）', exp.status === 400 && String(exp.data?.error || '').includes('已过期'), exp.data?.error);
  const fake = await req('POST', '/api/license/activate', { code: 'GKL1.aaa.bbb.ccc' });
  ok('伪造签名被拒绝（400）', fake.status === 400);

  const future = new Date(Date.now() + 30 * 86400000); const expStr = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
  const code = encryptLicense({ key: 'sk-test-1234567890abcdef', exp: expStr, note: '自动化测试授权' });
  const act = await req('POST', '/api/license/activate', { code });
  ok('有效注册码激活成功 + DeepSeek 连通性测试', act.status === 200 && act.data?.ok === true && act.data?.license?.active === true && act.data?.test?.reply === '连接成功' && act.data?.license?.daysLeft === daysLeft(expStr), `至 ${expStr} · ${act.data?.message || ''}`);
  ok('授权激活后保存 DeepSeek 配置（token 头正确）', calls.length === 1 && calls[0].auth === 'Bearer sk-test-1234567890abcdef' && calls[0].url.includes('/chat/completions'));
  const settings = await req('GET', '/api/settings');
  ok('设置接口返回授权状态且不泄露 Key', settings.status === 200 && settings.data.license.active === true && !JSON.stringify(settings.data).includes('sk-test-1234567890abcdef'));

  const chat = await req('POST', '/api/ai/chat', { mode: 'assistant', messages: [{ role: 'user', content: '帮我区分 abandon 和 abundant' }] }, true);
  ok('AI 助教流式回答（SSE）', chat.status === 200 && chat.ct.includes('text/event-stream') && sseText(chat.text).includes('Mock DeepSeek'), sseText(chat.text).slice(0, 30));
  const lastAssistantCall = calls[calls.length - 1];
  ok('AI 助教系统提示词注入（高考英语视角）', lastAssistantCall.body.messages[0].role === 'system' && lastAssistantCall.body.messages[0].content.includes('高考英语') && lastAssistantCall.body.stream === true);

  const conv = await req('POST', '/api/ai/chat', { mode: 'conversation', scenario: 'campus', messages: [{ role: 'assistant', content: "Hi! I'm Alex." }, { role: 'user', content: 'I usually read books after class.' }] }, true);
  const convText = sseText(conv.text);
  ok('英语情景对话流式回答（仅英文 + 追问）', conv.status === 200 && convText.includes('What do you like most') && !/[\u4e00-\u9fa5]/.test(convText), convText);
  const convCall = calls[calls.length - 1];
  ok('对话提示词包含场景与“仅英文回复”约束', convCall.body.messages[0].content.includes('English conversation partner') && convCall.body.messages[0].content.includes('Scenario: 校园生活') && convCall.body.messages[0].content.includes('ONLY in natural, correct English'));

  const fb = await req('POST', '/api/ai/feedback', { scenario: 'campus', messages: [{ role: 'assistant', content: 'Hi!' }, { role: 'user', content: 'I go to library yesterday.' }] });
  ok('AI 对话点评（JSON 结构化反馈）', fb.status === 200 && fb.data?.overall?.includes('表达') && fb.data.corrections?.length === 1 && fb.data.corrections[0].corrected.includes('went') && fb.data.upgrades?.length === 1 && fb.data.suggestedReply && fb.data.nextTip, 'corrections/upgrades/suggestedReply 齐全');
  const fbCall = calls[calls.length - 1];
  ok('对话点评携带场景上下文、聚焦学生发言并强制 JSON', fbCall.body.response_format?.type === 'json_object' && fbCall.body.messages[1].content.includes('Student: I go to library yesterday') && fbCall.body.messages[1].content.includes('只点评 Student') && fbCall.body.messages[1].content.includes('场景：校园生活'));

  const exps = [
    ['question', { kind: 'question', kindLabel: '阅读理解', skill: '阅读', passage: 'Most people believe success requires one huge decision.', question: 'What do most people believe?', options: ['one huge decision', 'small habits', 'luck', 'talent'], answer: 0, userAnswer: 2, explain: '首句直接给出。' }],
    ['sentence', { kind: 'sentence', mode: 'translate', modeLabel: '中译英', zh: '他昨天去了图书馆。', target: 'He went to the library yesterday.', user: 'He go to library yesterday.', accuracy: 60, grammar: '一般过去时', tip: 'yesterday 用过去式。' }],
    ['word', { kind: 'word', word: 'abandon' }],
    ['report', { kind: 'report' }],
    ['speaking', { kind: 'speaking', target: 'I usually go to the library after class.', zh: '我通常课后去图书馆。', recognized: 'I usually go to library after class', accuracy: 86, missed: ['the'], focus: '冠词与连读', tips: ['the library 连读'], engine: 'speech' }],
  ];
  let expPass = 0;
  for (const [name, body] of exps) {
    const r = await req('POST', '/api/ai/explain', body, true);
    const txt = sseText(r.text);
    if (r.status === 200 && txt.includes('Mock DeepSeek')) expPass += 1; else console.log('  explain failed:', name, r.status, txt.slice(0, 120));
  }
  ok('AI 讲解五种类型（题目 / 句子 / 单词 / 学情报告 / 口语朗读）均可用', expPass === 5, `${expPass}/5`);
  const explainCalls = calls.slice(-5);
  ok('口语朗读点评基于转写、声明不评判真实音色', explainCalls[4].body.messages[0].content.includes('只能看到语音识别转写') && explainCalls[4].body.messages[1].content.includes('I usually go to library') && explainCalls[4].body.messages[1].content.includes('86'));
  ok('题目讲解带原文/选项/学生答案', explainCalls[0].body.messages[1].content.includes('Most people believe') && explainCalls[0].body.messages[1].content.includes('学生作答') && explainCalls[0].body.messages[1].content.includes('C'));
  ok('单词讲解由服务端词库补全音标释义', explainCalls[2].body.messages[1].content.includes('abandon') && explainCalls[2].body.messages[1].content.includes('放弃'));
  ok('学情报告提示词带真实统计（学生数据）', explainCalls[3].body.messages[1].content.includes('学生数据') && explainCalls[3].body.messages[1].content.includes('已掌握') && explainCalls[3].body.messages[1].content.includes('多维能力'));
  const badKind = await req('POST', '/api/ai/explain', { kind: 'unknown' });
  ok('不支持的讲解类型返回 400', badKind.status === 400);

  const testConn = await req('POST', '/api/ai/test', {});
  ok('AI 连通性测试接口', testConn.status === 200 && testConn.data?.ok === true && testConn.data.reply === '连接成功');

  await req('POST', '/api/reset', {});
  const licAfterReset = await req('GET', '/api/license');
  ok('重置学习数据保留整机授权', licAfterReset.data.license.active === true);
  const today = await req('GET', '/api/today');
  ok('重置后学习数据清零', today.data.summary.xp === 0 && today.data.summary.tracked === 0);
} catch (e) {
  ok('AI 测试执行异常', false, e.message);
} finally {
  child.kill();
  mock.close();
  await new Promise((r) => setTimeout(r, 200));
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  console.log(`\n=== AI 与注册码测试：${pass} 通过 / ${fail} 失败 ===`);
  if (fail) process.exit(1);
}
