// 听说训练接口测试：听力脱敏与判分、跟读记录、AI 陪练每日 XP、7 维统计与重置
const BASE = (process.argv[2] || process.env.BASE || 'http://127.0.0.1:8789').replace(/\/$/, '');
let cookie = '';
let pass = 0; let fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass += 1; else fail += 1; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
async function req(method, p, body) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const sc = res.headers.getSetCookie?.() || [];
  const set = sc.find((s) => s.startsWith('eng_token=')); if (set) cookie = set.split(';')[0];
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.text();
  return { status: res.status, data };
}

const health = await req('GET', '/api/health');
ok('健康检查包含听说内容数量', health.status === 200 && health.data.listening === 8 && health.data.speaking === 12, `listening=${health.data.listening} speaking=${health.data.speaking}`);
const noAuth = await req('GET', '/api/listening/items');
ok('未登录访问听说接口返回 401', noAuth.status === 401);

const login = await req('POST', '/api/auth/login', { username: 'student', password: '123456' });
ok('默认账号登录', login.status === 200);
await req('POST', '/api/reset', {});

/* ---------------- 听力 ---------------- */
const l0 = await req('GET', '/api/listening/items');
const totalQ = (l0.data.items || []).reduce((a, x) => a + x.questionCount, 0);
ok('听力列表：8 篇 / 24 题 / 推荐 1 篇', l0.status === 200 && l0.data.items.length === 8 && totalQ === 24 && l0.data.items.filter((x) => x.recommended).length === 1 && l0.data.stats.attempts === 0, `items=${l0.data.items.length} questions=${totalQ}`);

const d0 = await req('GET', '/api/listening/items/l01');
const rawDetail = JSON.stringify(d0.data);
ok('听力详情返回台词但题目脱敏（无答案/解析）', d0.status === 200 && d0.data.lines.length >= 4 && d0.data.questions.length === 3 && !rawDetail.includes('"answer"') && !rawDetail.includes('explain') && rawDetail.includes('"options"'));

const wrong = await req('POST', '/api/listening/items/l01/submit', { answers: [-1, -1, -1], durationMs: 90000 });
ok('听力判分：全错得 0 分并返回逐题答案与解析', wrong.status === 200 && wrong.data.score === 0 && wrong.data.total === 3 && wrong.data.details.length === 3 && wrong.data.details.every((d) => d.answer >= 0 && d.explain && d.chosen === -1), `xp=${wrong.data.xpEarned}`);
ok('听力首次完成奖励（8+0+4=12 XP）', wrong.data.xpEarned === 12 && wrong.data.firstToday === true);

const today1 = await req('GET', '/api/today');
ok('听力回写每日记录（daily.listening=1, xp=12）', today1.data.daily.listening === 1 && today1.data.daily.xp === 12, `listening=${today1.data.daily.listening} xp=${today1.data.daily.xp}`);

// 用已返回的正确答案全对重做
const rightAnswers = wrong.data.details.map((d) => d.answer);
const right = await req('POST', '/api/listening/items/l01/submit', { answers: rightAnswers, durationMs: 60000 });
ok('听力重做全对：3/3，不再重复计首练次数', right.status === 200 && right.data.score === 3 && right.data.firstToday === false && right.data.xpEarned === 20, `xp=${right.data.xpEarned}`);

const today2 = await req('GET', '/api/today');
const l1 = await req('GET', '/api/listening/items');
ok('每日听力篇数去重（仍为 1）且列表回写最佳分/次数', today2.data.daily.listening === 1 && l1.data.stats.itemsDone === 1 && l1.data.stats.attempts === 2 && l1.data.items[0].bestScore === 3 && l1.data.items[0].attempts === 2);

const d1 = await req('GET', '/api/listening/items/l01');
ok('听力历史记录与最佳分', d1.data.attempts.length === 2 && d1.data.bestScore === 3 && !JSON.stringify(d1.data.questions).includes('answer'));
const l404 = await req('GET', '/api/listening/items/nope');
ok('不存在的听力材料返回 404', l404.status === 404);

/* ---------------- 跟读 ---------------- */
const s0 = await req('GET', '/api/speaking/items');
ok('跟读句库：12 句，初始统计为空', s0.status === 200 && s0.data.items.length === 12 && s0.data.items.every((x) => x.en && x.zh && x.focus) && s0.data.stats.readAttempts === 0 && s0.data.stats.avgAccuracy === null);

const r1 = await req('POST', '/api/speaking/read', { sentenceId: 'sp01', accuracy: 92, wpm: 118, recognized: 'I usually go to the library after class', engine: 'speech', durationMs: 42000 });
ok('跟读（语音识别）记录成功并计 XP', r1.status === 200 && r1.data.engine === 'speech' && r1.data.accuracy === 92 && r1.data.xpEarned === Math.max(3, Math.round(4 + 92 * 0.08)), `xp=${r1.data.xpEarned}`);

const r2 = await req('POST', '/api/speaking/read', { sentenceId: 'sp01', accuracy: 60, wpm: 0, recognized: '', engine: 'self', durationMs: 0 });
ok('跟读（自评）记录成功，仅允许 speech/self', r2.status === 200 && r2.data.engine === 'self' && r2.data.accuracy === 60 && r2.data.xpEarned === 9, `xp=${r2.data.xpEarned}`);

const r3 = await req('POST', '/api/speaking/read', { sentenceId: 'sp02', accuracy: 250, wpm: 999, recognized: 'x', engine: 'weird', durationMs: 99999999 });
ok('跟读分数/语速/耗时被合法钳制', r3.status === 200 && r3.data.accuracy === 100 && r3.data.wpm === 260 && r3.data.engine === 'speech');

const s1 = await req('GET', '/api/speaking/items');
const sp01 = s1.data.items.find((x) => x.id === 'sp01');
ok('跟读统计回写（最佳分、已练句数、平均匹配度）', s1.data.stats.readAttempts === 3 && s1.data.stats.sentencesTried === 2 && s1.data.stats.bestAccuracy === 100 && s1.data.stats.avgAccuracy === 84 && sp01.best === 92 && sp01.attempts === 2, `avg=${s1.data.stats.avgAccuracy}`);

const r404 = await req('POST', '/api/speaking/read', { sentenceId: 'nope', accuracy: 80 });
ok('不存在的跟读句子返回 404', r404.status === 404);

/* ---------------- AI 陪练 ---------------- */
let rpOk = 0; let lastRp = null;
for (let i = 0; i < 4; i += 1) {
  const r = await req('POST', '/api/speaking/roleplay/complete', { scenario: 'campus', durationMs: 120000 });
  if (r.status === 200 && r.data.scenario === 'campus' && r.data.roleplayToday === i + 1) rpOk += 1;
  if (i < 3) { if (r.data.xpEarned !== 8) rpOk -= 100; } else lastRp = r.data;
}
ok('AI 陪练每日前 3 次各 +8 XP，第 4 次封顶 0', rpOk === 4 && lastRp && lastRp.xpEarned === 0 && lastRp.capped === true, `第4次 xp=${lastRp?.xpEarned} capped=${lastRp?.capped}`);
const today3 = await req('GET', '/api/today');
ok('陪练计入每日口语次数（daily.speaking=3+4=7）', today3.data.daily.speaking === 7, `speaking=${today3.data.daily.speaking}`);

/* ---------------- 学情统计与导出 ---------------- */
const st = await req('GET', '/api/stats');
const listenSkill = (st.data.skills || []).find((x) => x.key === 'listen');
ok('学情报告：7 维能力包含听说', st.status === 200 && st.data.skills.length === 7 && !!listenSkill && listenSkill.value > 0 && listenSkill.detail.includes('听力 2') && listenSkill.detail.includes('跟读 3') && listenSkill.detail.includes('陪练 4'), listenSkill ? `${listenSkill.value} · ${listenSkill.detail}` : 'missing');
ok('学情报告：听说统计字段完整', st.data.listeningStats.attempts === 2 && st.data.listeningStats.itemsDone === 1 && st.data.listeningStats.avgAccuracy === 0.5 && st.data.speakingStats.readAttempts === 3 && st.data.speakingStats.roleplayAttempts === 4 && st.data.speakingStats.totalAttempts === 7 && st.data.speakingStats.sentencesTried === 2 && st.data.speakingStats.avgAccuracy === 0.84, `listening=${st.data.listeningStats.avgAccuracy} speaking=${st.data.speakingStats.avgAccuracy}`);
ok('跨模块 totals 含听说', st.data.totals.listeningAttempts === 2 && st.data.totals.speakingAttempts === 7 && st.data.totals.roleplayAttempts === 4);

const exp = await req('GET', '/api/export');
ok('导出备份包含听力/口语记录', exp.status === 200 && exp.data.listeningAttempts?.length === 2 && exp.data.speakingAttempts?.length === 7);

/* ---------------- 重置 ---------------- */
await req('POST', '/api/reset', {});
const l2 = await req('GET', '/api/listening/items');
const s2 = await req('GET', '/api/speaking/items');
const st2 = await req('GET', '/api/stats');
ok('重置学习数据清空听说记录', l2.data.stats.attempts === 0 && l2.data.items.every((x) => x.bestScore === null) && s2.data.stats.totalAttempts === 0 && st2.data.listeningStats.attempts === 0 && st2.data.speakingStats.totalAttempts === 0);
await req('POST', '/api/reset', {});

console.log(`\n=== 听说训练测试：${pass} 通过 / ${fail} 失败 ===`);
if (fail) process.exit(1);
