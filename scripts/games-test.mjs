// 放松一下：游戏接口、词包、结算 XP 上限、农场存档与“不改写记忆曲线”验证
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
const login = await req('POST', '/api/auth/login', { username: 'student', password: '123456' });
ok('登录', login.status === 200);
await req('POST', '/api/reset', {});

const overview0 = await req('GET', '/api/games');
ok('游戏概览：12 款游戏 + 每日 XP 上限 60', overview0.status === 200 && overview0.data.games.length === 12 && overview0.data.totals.dailyXpCap === 60 && overview0.data.totals.plays === 0, overview0.data.games.map((g) => g.title).join(' / '));
ok('12 款游戏 id 与名称齐全', ['tetris', 'sokoban', 'raiden', 'match3', 'iq250', 'watermelon', 'goose', 'farm', 'jet', 'dash', 'clash', 'keep'].every((id) => overview0.data.games.some((g) => g.id === id && g.title && g.desc && g.how)));
ok('游戏大厅同款 4 款（词海战机 / 单词疾跑 / 拼词拳王 / 单词堡垒）', ['jet', 'dash', 'clash', 'keep'].every((id) => { const g = overview0.data.games.find((x) => x.id === id); return g && ['听辨词形', '听写输出'].includes(g.skill) && g.subtitle && g.icon; }));

const wp = await req('GET', '/api/games/wordpack?count=14');
const words = wp.data.words || [];
ok('游戏词包：14 个词，含释义与精讲标记', wp.status === 200 && words.length === 14 && words.every((w) => w.id && w.w && w.zh && w.zhShort) && words.some((w) => w.isCore), `首个 ${words[0]?.w} · ${words[0]?.zhShort}`);
ok('词包优先取未学精讲词（干净账号）', words[0]?.source === 'new' && !!words[0]?.phonetic);

const w0 = words[0].id; const w1 = words[1].id; const w2 = words[2].id;
const r1 = await req('POST', '/api/games/result', { gameId: 'tetris', score: 1200, correct: 2, total: 3, words: [w0, w1, w0], wrongWords: [w2, w2, 'not-a-word'], durationMs: 125000 });
ok('游戏结算：记录成绩、词包去重与 XP', r1.status === 200 && r1.data.score === 1200 && r1.data.words.length === 2 && r1.data.xpEarned > 0 && r1.data.todayGameXp === r1.data.xpEarned, `+${r1.data.xpEarned} XP`);
ok('错词提交：去重并过滤非法词 id', Array.isArray(r1.data.wrongWords) && r1.data.wrongWords.length === 1 && r1.data.wrongWords[0] === w2, JSON.stringify(r1.data.wrongWords));
const rBad = await req('POST', '/api/games/result', { gameId: 'not-a-game', score: 1, correct: 0, total: 0, words: [], durationMs: 10 });
ok('非法游戏 id 被拒绝（404）', rBad.status === 404);

// 反复结算直到触达每日 60 XP 上限
let totalXp = r1.data.todayGameXp; let lastXp = r1.data.xpEarned;
for (let i = 0; i < 9; i += 1) {
  const r = await req('POST', '/api/games/result', { gameId: 'goose', score: 300 + i * 20, correct: 3, total: 3, words: [w2, words[3].id, words[4].id], durationMs: 60000 });
  totalXp = r.data.todayGameXp; lastXp = r.data.xpEarned;
  if (totalXp >= 60) break;
}
ok('每日游戏 XP 封顶 60', totalXp <= 60 && totalXp >= 60 && lastXp >= 0, `todayGameXp=${totalXp}`);
const rCap = await req('POST', '/api/games/result', { gameId: 'iq250', score: 900, correct: 6, total: 10, words: ['wrong', 'short', 'stone'], durationMs: 50000 });
ok('达到上限后仍可结算，但不计 XP', rCap.status === 200 && rCap.data.xpEarned === 0 && rCap.data.dailyCapReached === true, `xp=${rCap.data.xpEarned}`);

const detail0 = await req('GET', `/api/words/${w0}`);
ok('游戏不改写遗忘曲线（w0 仍未学）', detail0.status === 200 && detail0.data.memory === null, 'memory=null');

const ov1 = await req('GET', '/api/games');
const tetris = ov1.data.games.find((g) => g.id === 'tetris');
ok('游戏统计回写（最佳成绩 / 次数 / 遇见词数）', ov1.data.totals.plays >= 3 && tetris.best === 1200 && tetris.plays === 1 && ov1.data.totals.wordsUnique >= 3, `plays=${ov1.data.totals.plays} words=${ov1.data.totals.wordsUnique}`);
ok('今日挑战统计回写（今日局数 / 答对数 / 不同游戏数）', ov1.data.totals.todayPlays >= 3 && ov1.data.totals.todayCorrect >= 10 && ov1.data.totals.todayGames >= 3, `plays=${ov1.data.totals.todayPlays} correct=${ov1.data.totals.todayCorrect} games=${ov1.data.totals.todayGames}`);

// 游戏错词本
ok('错词本返回词条信息（英文 / 释义 / 次数）', Array.isArray(ov1.data.mistakes) && ov1.data.mistakes.length === 1 && ov1.data.mistakes[0].id === w2 && ov1.data.mistakes[0].w && ov1.data.mistakes[0].zhShort && ov1.data.mistakes[0].count === 1, JSON.stringify(ov1.data.mistakes?.[0]));
await req('POST', '/api/games/result', { gameId: 'jet', score: 400, correct: 1, total: 2, words: [w1], wrongWords: [w2, w0], durationMs: 40000 });
const ovM = await req('GET', '/api/games');
const m2 = ovM.data.mistakes?.find((x) => x.id === w2); const m0 = ovM.data.mistakes?.find((x) => x.id === w0);
ok('同一错词累计次数并按次数降序', m2?.count === 2 && m0?.count === 1 && ovM.data.mistakes[0].id === w2, `w2=${m2?.count} w0=${m0?.count}`);
const exporters = await req('GET', '/api/export');
ok('导出数据包含游戏错词本', Array.isArray(exporters.data.gameMistakes) && exporters.data.gameMistakes.some((x) => x.word_id === w2 && x.count === 2));

// 错词特训（drill / review）
const drill = await req('GET', '/api/games/mistakes/drill?count=10');
ok('错词特训：错词按次数排序并带干扰词池', drill.status === 200 && drill.data.words?.length >= 2 && drill.data.words[0].id === w2 && drill.data.words[0].count === 2 && !!drill.data.words[0].zh && !!drill.data.words[0].phonetic && drill.data.pool?.length >= 6 && drill.data.pool.some((x) => x.id === w2), `words=${(drill.data.words || []).map((x) => `${x.id}(${x.count})`).join(',')} pool=${drill.data.pool?.length}`);
const rev1 = await req('POST', '/api/games/mistakes/review', { right: [w2, w1], wrong: [words[3].id, 'not-a-word', w2], durationMs: 45000 });
const rev2 = await req('POST', '/api/games/mistakes/review', { right: [w0], wrong: [], durationMs: 12000 });
ok('错词特训结算：答对减少/消除、答错累加、非法词忽略', rev1.status === 200 && rev1.data.reduced === 1 && rev1.data.mastered === 0 && rev1.data.reinforced === 1 && rev1.data.remaining === 3 && rev2.status === 200 && rev2.data.mastered === 1 && rev2.data.remaining === 2, `r1=${JSON.stringify({ reduced: rev1.data.reduced, reinforced: rev1.data.reinforced, remaining: rev1.data.remaining })} r2=${JSON.stringify({ mastered: rev2.data.mastered, remaining: rev2.data.remaining })}`);
const ovR = await req('GET', '/api/games');
ok('错词特训结果回写错词本', !ovR.data.mistakes.some((x) => x.id === w0) && ovR.data.mistakes.find((x) => x.id === w2)?.count === 1 && ovR.data.mistakes.some((x) => x.id === words[3].id), ovR.data.mistakes.map((x) => `${x.id}(${x.count})`).join(','));

// 本周同机榜
ok('本周同机榜结构与当前用户标记', Array.isArray(ovM.data.weeklyBoard) && ovM.data.weeklyBoard.length >= 1 && ovM.data.weeklyBoard[0].name && ovM.data.weeklyBoard[0].isMe === true && ovM.data.myWeek?.rank === 1 && ovM.data.weeklyBoard[0].scoreSum >= 1600, JSON.stringify(ovM.data.weeklyBoard[0]));

// 清空错词本（保留战绩）
const clearRes = await req('POST', '/api/games/mistakes/clear');
const ovClear = await req('GET', '/api/games');
ok('清空错词本后误词清零、战绩仍保留', clearRes.status === 200 && clearRes.data.ok === true && ovClear.data.mistakes.length === 0 && ovClear.data.totals.plays >= 5, `plays=${ovClear.data.totals.plays}`);

// 农场存档
const farm0 = await req('GET', '/api/games/farm');
ok('新账号农场无存档', farm0.status === 200 && farm0.data.state === null);
const farmState = { coins: 21, plots: [{ crop: 'wheat', plantedAt: Date.now(), readyAt: Date.now() + 12000, watered: false }, ...Array.from({ length: 5 }, () => ({ crop: null, plantedAt: 0, readyAt: 0, watered: false }))], harvested: 2, totalEarned: 16 };
const put = await req('PUT', '/api/games/farm', { state: farmState });
ok('农场存档保存', put.status === 200 && put.data.ok === true);
const farm1 = await req('GET', '/api/games/farm');
ok('农场存档读取一致', farm1.data.state?.coins === 21 && farm1.data.state?.plots?.[0]?.crop === 'wheat' && farm1.data.state?.harvested === 2);
const badFarm = await req('PUT', '/api/games/farm', { state: ['bad'] });
ok('非法农场存档被拒绝（400）', badFarm.status === 400);

// 清零并确认游戏/农场/错词本/周榜记录被清空
await req('POST', '/api/games/result', { gameId: 'keep', score: 500, correct: 2, total: 2, words: [w0], wrongWords: [w0], durationMs: 30000 });
const ovBefore = await req('GET', '/api/games');
await req('POST', '/api/reset', {});
const farm2 = await req('GET', '/api/games/farm');
const ov2 = await req('GET', '/api/games');
ok('重置学习数据同时清空游戏与农场', farm2.data.state === null && ov2.data.totals.plays === 0 && ov2.data.totals.todayGameXp === 0);
ok('重置同时清空游戏错词本与本周榜', ovBefore.data.mistakes.length === 1 && ov2.data.mistakes.length === 0 && ov2.data.weeklyBoard.length === 0 && ov2.data.myWeek === null);

console.log(`\n=== 游戏与农场测试：${pass} 通过 / ${fail} 失败 ===`);
if (fail) process.exit(1);
