// 端到端接口冒烟测试：登录 → 学习闭环 → 统计 → 导出 → 重置
// 用法：node --no-warnings scripts/smoke.mjs [baseUrl]
const BASE = (process.argv[2] || process.env.BASE || 'http://127.0.0.1:8789').replace(/\/$/, '');
let cookie = '';
const results = [];
function ok(name, cond, extra = '') {
  results.push({ name, pass: !!cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
  if (!cond) process.exitCode = 1;
}
async function req(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const sc = res.headers.getSetCookie?.() || [];
  if (sc.length && sc[0].startsWith('eng_token=')) cookie = sc[0].split(';')[0];
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.text();
  return { status: res.status, data };
}

const health = await req('GET', '/api/health');
ok('健康检查', health.status === 200 && health.data?.ok && health.data.words > 3000 && health.data.coreWords === 59, `${health.data?.words} 词 / 精讲 ${health.data?.coreWords}`);

const noAuthRes = await fetch(`${BASE}/api/today`);
ok('未登录访问受保护接口返回 401', noAuthRes.status === 401, `status=${noAuthRes.status}`);
const login = await req('POST', '/api/auth/login', { username: 'student', password: '123456' });
ok('默认账号登录 + 下发 HttpOnly Cookie', login.status === 200 && cookie.startsWith('eng_token=') && login.data?.user?.username === 'student');

// 重置，保证从干净状态开始
await req('POST', '/api/reset', {});
const today0 = await req('GET', '/api/today');
ok('今日接口初始化', today0.status === 200 && today0.data?.summary?.newTarget >= 4 && today0.data?.summary?.daysLeft >= 0, `daysLeft=${today0.data?.summary?.daysLeft} newTarget=${today0.data?.summary?.newTarget}`);
ok('今日一词使用图景精讲词', !!today0.data?.todayWord?.memory?.homophone && !!today0.data?.todayWord?.scene, today0.data?.todayWord?.w);

const words = await req('GET', '/api/words?scope=core&limit=10');
ok('词库筛选（精讲）', words.status === 200 && words.data.items.length === 10 && words.data.counts.core === 59 && words.data.items.every((x) => x.isCore));
const wordsAll = await req('GET', '/api/words?status=new&limit=5');
ok('词库状态筛选（未学）', wordsAll.data.items.length === 5 && wordsAll.data.items.every((x) => x.state === 'new'));
const detail = await req('GET', '/api/words/abandon');
ok('词条详情（精讲）', detail.status === 200 && detail.data.word.memory.homophone && detail.data.preview[1].label === '10 分钟');
const bank = await req('GET', '/api/words/ability');
ok('词库速刷词条', bank.status === 200 && bank.data.isCore === false && bank.data.word.fallback.root);
const dict = await req('GET', '/api/dictionary/abandoned');
ok('阅读点词还原（abandoned → abandon）', dict.status === 200 && dict.data.w === 'abandon');

// 背词：新词评分 + 到期复习
const q1 = await req('GET', '/api/study/queue?mode=mixed&limit=6');
ok('背词队列（混合）', q1.status === 200 && q1.data.items.length === 6 && q1.data.items[0].isNew && q1.data.items[0].preview[3].days > 0, `${q1.data.items.length} 张`);
const w0 = q1.data.items[0].word.id;
const rv1 = await req('POST', `/api/words/${w0}/review`, { rating: 3, responseMs: 1200 });
ok('新词评分（认识）→ 稳定性与到期时间更新', rv1.status === 200 && rv1.data.memory.reps === 1 && rv1.data.memory.stability > 1 && rv1.data.xpEarned === 12, `S=${rv1.data.memory?.stability} next=${rv1.data.memory?.intervalLabel}`);
const w1 = q1.data.items[1].word.id;
const rv2 = await req('POST', `/api/words/${w1}/review`, { rating: 1, responseMs: 800 });
ok('新词评分（忘记）→ 10 分钟重排', rv2.status === 200 && rv2.data.requeue === true && rv2.data.memory.intervalLabel === '10 分钟', rv2.data.memory?.intervalLabel);
const w1Detail = await req('GET', `/api/words/${w1}`);
ok('忘记后进入 10 分钟重排状态', w1Detail.data.memory?.intervalLabel === '10 分钟' && w1Detail.data.memory?.reps === 1, `next=${w1Detail.data.memory?.intervalLabel}`);
const qAfter = await req('GET', '/api/study/queue?mode=mixed&limit=10');
ok('评价后队列即时刷新（已学词不再当新词）', qAfter.data.items.every((x) => x.word.id !== w0), `剩余新词 ${qAfter.data.counts.newRemaining}`);
const rv3 = await req('POST', `/api/words/${w1}/review`, { rating: 4, responseMs: 600 });
ok('复习评分（秒懂）→ 稳定性回升', rv3.status === 200 && rv3.data.memory.reps === 2 && rv3.data.memory.stability > 0.4, `S=${rv3.data.memory?.stability}`);

// 计划
const plan0 = await req('GET', '/api/plan');
ok('7 天自适应计划生成', plan0.status === 200 && plan0.data.days.length === 7 && plan0.data.days[0].tasks.length === 5, `${plan0.data.days?.[0]?.tasks?.length} 项/天`);
const t0 = plan0.data.days[0].tasks.find((t) => t.kind === 'review');
if (t0) {
  const tg = await req('PUT', `/api/plan/tasks/${t0.id}`, { done: !t0.done });
  ok('计划任务勾选', tg.status === 200 && !!tg.data.done === !t0.done);
}
const plan1 = await req('POST', '/api/plan/regenerate', {});
ok('按最新学情重新规划', plan1.status === 200 && plan1.data.days.length === 7);

// 精读
const readings = await req('GET', '/api/readings');
ok('精读列表与今日推荐', readings.status === 200 && readings.data.readings.length === 6 && readings.data.readings.some((r) => r.recommended));
const longRead = readings.data.readings.find((r) => r.id === 'hundred-day-odyssey');
ok('全景长文覆盖精讲词', longRead && longRead.featuredCount >= 25, `${longRead?.featuredCount} 个精讲词`);
const rd = await req('GET', '/api/readings/brain-forgets');
ok('精读详情（段落/提示/题目/精讲词）', rd.status === 200 && rd.data.paragraphs.length === 6 && rd.data.quiz.length === 5 && rd.data.paragraphs.some((p) => p.note));
const rdSubmit = await req('POST', '/api/readings/brain-forgets/submit', { answers: [1, 1, 2, 2, 1], durationMs: 120000 });
ok('精读检测判分', rdSubmit.status === 200 && rdSubmit.data.score === 5 && rdSubmit.data.total === 5 && rdSubmit.data.firstToday === true, `${rdSubmit.data.score}/${rdSubmit.data.total} +${rdSubmit.data.xpEarned}XP`);

// 句子工坊
const sent = await req('GET', '/api/sentences');
ok('句子库加载', sent.status === 200 && sent.data.sentences.length === 24);
const s0 = sent.data.sentences[0];
const sa = await req('POST', `/api/sentences/${s0.id}/attempt`, { mode: 'puzzle', accuracy: 100, wpm: 36, durationMs: 22000 });
ok('句子输出记录', sa.status === 200 && sa.data.accuracy === 100 && sa.data.xpEarned > 0);
const sent2 = await req('GET', '/api/sentences');
ok('句子进度回写', sent2.data.byMode.puzzle?.count === 1 && sent2.data.sentences[0].progress.puzzle.best === 100);

// 语法
const gr = await req('GET', '/api/grammar');
ok('语法图谱 8 模块 + 6 题型', gr.status === 200 && gr.data.modules.length === 8 && gr.data.skills.length === 6);
const gm = await req('GET', '/api/grammar/tenses');
const gAnswers = gm.data.quiz.map((q) => (q.type === 'choice' ? q.answer : q.answer));
const gs = await req('POST', '/api/grammar/tenses/submit', { answers: gAnswers, durationMs: 65000 });
ok('语法检测判分与掌握度', gs.status === 200 && gs.data.score === gm.data.quiz.length && gs.data.mastery === 1, `${gs.data.score}/${gs.data.total}`);
const gr2 = await req('GET', '/api/grammar');
ok('语法掌握度回写', gr2.data.modules.find((m) => m.id === 'tenses').mastery === 1);

// 微模考
const exams = await req('GET', '/api/exams');
ok('微模考列表 3 套', exams.status === 200 && exams.data.exams.length === 3);
const paper = await req('GET', '/api/exams/paper-basic');
ok('试卷脱敏（不含答案与解析）', paper.status === 200 && paper.data.sections.length === 3 && JSON.stringify(paper.data).includes('"answer"') === false && JSON.stringify(paper.data).includes('explain') === false);
const wrongAnswers = {};
for (const sec of paper.data.sections) for (const it of sec.items) wrongAnswers[it.id] = sec.kind === 'choice' ? -1 : 'wrong';
const ex = await req('POST', '/api/exams/paper-basic/submit', { answers: wrongAnswers, durationMs: 300000 });
ok('微模考判分与解析返回', ex.status === 200 && ex.data.score === 0 && ex.data.total === 30 && ex.data.details.length === 10 && ex.data.details.every((d) => d.explain));

// 记忆实验室
const mem = await req('GET', '/api/memory');
ok('遗忘曲线（三种曲线 + 30 天数据）', mem.status === 200 && mem.data.curves.length === 31 && mem.data.curves[0].ebbinghaus === 100 && mem.data.curves[30].reviewed > mem.data.curves[30].ebbinghaus, `第30天：指数${mem.data.curves[30].ebbinghaus}% / 幂律${mem.data.curves[30].fsrs}% / 按90%复习${mem.data.curves[30].reviewed}%`);
ok('记忆实验室统计与词表', mem.data.summary.tracked === 2 && mem.data.words.length === 2 && mem.data.forecast.length === 7, `tracked=${mem.data.summary.tracked}`);

// 百日作战、学情报告
const camp = await req('GET', '/api/campaign');
ok('百日作战三阶段', camp.status === 200 && camp.data.phases.length === 3 && camp.data.phases.some((p) => p.active));
const stats = await req('GET', '/api/stats');
ok('学情报告多维 + 推荐 + 成就', stats.status === 200 && stats.data.skills.length === 7 && stats.data.recommendations.length > 0 && stats.data.achievements.length === 10, `estimated=${stats.data.estimated} ${stats.data.scoreLabel}`);
ok('跨模块统计汇总（精读/句子/语法/模考）', stats.data.totals.readingAttempts === 1 && stats.data.totals.sentenceAttempts === 1 && stats.data.totals.grammarAttempts === 1 && stats.data.totals.examAttempts === 1);
const today1 = await req('GET', '/api/today');
ok('今日四环随行为推进', today1.data.progress > 0 && today1.data.daily.xp > 0 && today1.data.daily.readings === 1 && today1.data.daily.sentences === 1, `progress=${today1.data.progress}% xp=${today1.data.daily.xp}`);

// 设置 / 导出 / 重置
const set1 = await req('PUT', '/api/settings', { user_name: '测试同学', daily_minutes: 40, new_per_day: 12, target_score: 125, exam_date: '2027-06-07' });
ok('设置保存与校验', set1.status === 200 && set1.data.user_name === '测试同学' && set1.data.new_per_day === 12);
const badSet = await req('PUT', '/api/settings', { daily_minutes: 5 });
ok('非法设置被拒绝（400）', badSet.status === 400);
const exp = await req('GET', '/api/export');
ok('学习数据导出', exp.status === 200 && exp.data?.app === 'gaokao-100-english' && exp.data.wordMemory.length === 2 && exp.data.examAttempts.length === 1);

// 复位默认账号，避免把测试数据留给用户
await req('POST', '/api/reset', {});
await req('PUT', '/api/settings', { user_name: '同学', daily_minutes: 35, new_per_day: 10, target_score: 120, exam_date: '2027-06-07' });
const todayEnd = await req('GET', '/api/today');
ok('测试后清空学习数据并恢复默认设置', todayEnd.data.summary.tracked === 0 && todayEnd.data.summary.xp === 0 && todayEnd.data.summary.userName === '同学');

const failed = results.filter((r) => !r.pass);
console.log(`\n=== 冒烟测试：${results.length - failed.length} / ${results.length} 通过 ===`);
if (failed.length) { console.log('失败项：', failed.map((f) => f.name).join('; ')); process.exit(1); }
