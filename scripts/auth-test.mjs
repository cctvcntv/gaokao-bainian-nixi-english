// 多用户注册 / 数据隔离 / 修改密码 验证，运行结束后清理测试账号
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.argv[2] || process.env.BASE || 'http://127.0.0.1:8789').replace(/\/$/, '');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const username = `smoke_auth_${Date.now().toString(36)}`;
let cookie = '';
let pass = 0; let fail = 0;
function ok(name, cond, extra = '') { if (cond) pass += 1; else fail += 1; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); }
async function req(method, p, body) {
  const res = await fetch(`${BASE}${p}`, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const sc = res.headers.getSetCookie?.() || [];
  const set = sc.find((s) => s.startsWith('eng_token='));
  if (set) cookie = set.split(';')[0];
  const j = await res.json().catch(() => null);
  return { status: res.status, data: j };
}
try {
  const reg = await req('POST', '/api/auth/register', { username, password: 'abc123', displayName: '隔离测试' });
  ok('注册新用户并自动登录', reg.status === 200 && reg.data.user.username === username && cookie.startsWith('eng_token='));
  const dup = await fetch(`${BASE}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'abc123' }) });
  ok('重复用户名被拒绝（400）', dup.status === 400);
  const badReg = await fetch(`${BASE}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'x', password: '123' }) });
  ok('非法用户名/短密码被拒绝（400）', badReg.status === 400);

  const t0 = await req('GET', '/api/today');
  ok('新用户初始学习数据为空', t0.status === 200 && t0.data.summary.tracked === 0 && t0.data.summary.xp === 0);
  const q = await req('GET', '/api/study/queue?mode=mixed&limit=2');
  const rv = await req('POST', `/api/words/${q.data.items[0].word.id}/review`, { rating: 3, responseMs: 900 });
  ok('新用户独立背词', rv.status === 200 && rv.data.memory.reps === 1);
  const t1 = await req('GET', '/api/today');
  ok('新用户数据回写', t1.data.summary.tracked === 1 && t1.data.summary.xp === 12);

  // 默认账号视角（独立会话）：数据不应被新用户影响
  const loginMain = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'student', password: '123456' }) });
  const mainCookie = loginMain.headers.getSetCookie().find((s) => s.startsWith('eng_token=')).split(';')[0];
  const mainToday = await (await fetch(`${BASE}/api/today`, { headers: { cookie: mainCookie } })).json();
  ok('多用户数据隔离（默认账号不受影响）', mainToday.summary.tracked === 0 && mainToday.summary.xp === 0, `main tracked=${mainToday.summary.tracked}`);

  const cp = await req('POST', '/api/account/password', { oldPassword: 'abc123', newPassword: 'newpass456' });
  ok('修改密码成功', cp.status === 200 && cp.data.relogin === true);
  const oldLogin = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'abc123' }) });
  ok('旧密码失效', oldLogin.status === 400);
  const newLogin = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'newpass456' }) });
  ok('新密码可登录', newLogin.status === 200);
  const badOld = await req('POST', '/api/auth/login', { username, password: 'wrongpass' });
  ok('错误密码被拒绝', badOld.status === 400);
} finally {
  // 清理测试账号全部数据
  try {
    const db = new DatabaseSync(path.join(ROOT, 'data', 'app.db'));
    const u = db.prepare('SELECT id FROM users WHERE username=?').get(username);
    if (u) {
      for (const t of ['user_prefs', 'auth_tokens', 'word_memory', 'daily', 'activity', 'plan_tasks', 'reading_attempts', 'sentence_attempts', 'grammar_progress', 'exam_attempts']) {
        try { db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(u.id); } catch { /* ignore */ }
      }
      db.prepare('DELETE FROM users WHERE id=?').run(u.id);
      console.log('CLEAN  已清理测试账号', username);
    }
  } catch (e) { console.log('WARN   清理测试账号失败：', e.message); }
  console.log(`\n=== 账号与隔离测试：${pass} 通过 / ${fail} 失败 ===`);
  if (fail) process.exit(1);
}
