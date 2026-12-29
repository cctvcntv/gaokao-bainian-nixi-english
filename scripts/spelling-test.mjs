// 单词拼写栏目接口测试：20 词词包、练习结果记录、书写曲线不受影响、导出与重置
const BASE = (process.argv[2] || process.env.BASE || 'http://127.0.0.1:8789').replace(/\/$/, '');
let cookie = '';
let pass = 0; let fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass += 1; else fail += 1; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
async function req(method, p, body) {
  const res = await fetch(`${BASE}${p}`, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const sc = res.headers.getSetCookie?.() || [];
  const set = sc.find((s) => s.startsWith('eng_token=')); if (set) cookie = set.split(';')[0];
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.text();
  return { status: res.status, data };
}

const noAuth = await req('POST', '/api/spelling/result', { correct: 1, total: 1 });
ok('未登录访问拼写记录接口返回 401', noAuth.status === 401);
const login = await req('POST', '/api/auth/login', { username: 'student', password: '123456' });
ok('默认账号登录', login.status === 200);
await req('POST', '/api/reset', {});

const wp = await req('GET', '/api/games/wordpack?count=20');
const words = wp.data.words || [];
ok('拼写页词包：20 个词且含拼写所需字段', wp.status === 200 && words.length === 20 && words.every((w) => w.id && w.w && /^[a-zA-Z][a-zA-Z' -]*$/.test(w.w) && w.zh && w.zhShort) && words.filter((w) => w.phonetic).length >= 18, `首词 ${words[0]?.w} ${words[0]?.phonetic}`);
ok('词包带精讲图景（scene / palette / caption）', words.some((w) => w.scene && Array.isArray(w.palette) && w.palette.length >= 3 && w.core), `${words.find((w) => w.scene)?.w || '无精讲词'}`);

const w0 = words[0];
const r1 = await req('POST', '/api/spelling/result', { correct: 16, total: 20, durationMs: 185000, words: [w0.id, w0.id, words[1].id], letterCorrect: 80, letterWrong: 4 });
ok('记录一轮拼写：正确率、去重词包', r1.status === 200 && r1.data.ok === true && r1.data.correct === 16 && r1.data.total === 20 && r1.data.accuracy === 80 && r1.data.words.length === 2, `accuracy=${r1.data.accuracy}`);

const r2 = await req('POST', '/api/spelling/result', { correct: 99, total: 5, durationMs: -1, words: 'bad' });
ok('异常入参被钳制（total >= correct，words 非数组忽略）', r2.status === 200 && r2.data.correct === 99 && r2.data.total === 99 && r2.data.accuracy === 100 && Array.isArray(r2.data.words) && r2.data.words.length === 0);

const r3 = await req('POST', '/api/spelling/result', {});
ok('空请求按 0/0 处理且不报错', r3.status === 200 && r3.data.correct === 0 && r3.data.total === 0 && r3.data.accuracy === 0);

const detail = await req('GET', `/api/words/${w0.id}`);
ok('拼写练习不改写遗忘曲线（首个词仍未学）', detail.status === 200 && detail.data.memory === null, 'memory=null');

const exp = await req('GET', '/api/export');
const spellingActs = (exp.data.activity || []).filter((a) => a.kind === 'spelling');
ok('导出备份包含拼写练习活动', exp.status === 200 && spellingActs.length === 3 && spellingActs.some((a) => a.correct === 1) && spellingActs.some((a) => a.correct === 0));

const stats = await req('GET', '/api/stats');
ok('拼写练习不增加 XP 与单词记忆量', stats.status === 200 && (stats.data.xp ?? 0) === 0 && (stats.data.words?.tracked ?? 0) === 0, `xp=${stats.data.xp} tracked=${stats.data.words?.tracked}`);

await req('POST', '/api/reset', {});
const exp2 = await req('GET', '/api/export');
ok('重置学习数据清空拼写活动记录', exp2.data.activity.filter((a) => a.kind === 'spelling').length === 0);

console.log(`\n=== 单词拼写测试：${pass} 通过 / ${fail} 失败 ===`);
if (fail) process.exit(1);
