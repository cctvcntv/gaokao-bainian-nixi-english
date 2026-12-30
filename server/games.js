// 放松一下：单词益智游戏元数据、游戏词包、结算与每日 XP 上限、农场存档
import { db, CORE_WORDS, CORE_MAP, WORD_MAP, PRIORITY_IDS } from './db.js';
import {
  getMemoryRows, serializeMemory, memoryR, bumpDaily, logActivity, startOfDay, endOfDay, todayStr, getDaily,
  getWordCounts, dateStr,
} from './engine.js';

export const GAME_META = [
  { id: 'tetris', title: '俄罗斯方块', subtitle: '单词消行', icon: 'blocks', tone: 'indigo', minutes: 5, skill: '词义辨认', desc: '经典 10×20 方块：旋转、消行、加速升级；每消行或每落 5 块触发一次词义选择，答对加分。', how: '← → 移动，↑ 旋转，↓ 加速，空格 直落，P 暂停；手机用下方按键。' },
  { id: 'sokoban', title: '推箱子', subtitle: '词义配对', icon: 'package', tone: 'amber', minutes: 6, skill: '英汉配对', desc: '箱子写着中文释义，目标点写着英文单词；把每个箱子推到与它匹配的单词上，4 关递进（热身 2 对 → 进阶 3 对 → 绕过障碍 → 终章 4 对）。', how: '方向键 / WASD 移动，Z 撤销，R 重来；手机用方向按钮。推错位置不会过关，箱子可以互相挪动。' },
  { id: 'raiden', title: '雷电2000', subtitle: '词弹突围', icon: 'rocket', tone: 'cyan', minutes: 6, skill: '快速辨认', desc: '纵版飞行射击：躲避弹幕、自动开火、四波敌机后迎战 Boss；每击落 6 架触发词汇空投，答对释放全屏清弹；击落精英敌机可能掉落绿色「+」补给，拾取修复 1 点机体或 +150 分。', how: '方向键 / WASD 移动，自动开火，P 暂停；手机拖动屏幕移动；击落 8 架后升级三发火力。' },
  { id: 'match3', title: '开心消消乐', subtitle: '词力连锁', icon: 'gem', tone: 'pink', minutes: 5, skill: '词义巩固', desc: '8×8 三消：交换相邻方块，三连及以上消除并触发连锁掉落；每 4 步一次词义配对，答对加步数、加分。', how: '点击一个方块，再点相邻方块交换；无法三连会自动换回。' },
  { id: 'iq250', title: '智商贼高250', subtitle: '英文脑筋急转弯', icon: 'brain', tone: 'violet', minutes: 4, skill: '词义双关', desc: '10 道英文文字陷阱与逻辑题：考的不是生僻词，而是对一词多义、拼写与句子结构的敏感度。', how: '每题 15 秒，四选一；答完立即看中英解析，最后按正确率与速度给出“脑力评级”。' },
  { id: 'watermelon', title: '合成大西瓜', subtitle: '单词合成', icon: 'circle', tone: 'green', minutes: 6, skill: '词形复现', desc: '把单词果实投进容器，两个同级相遇合成下一级单词，直到合成最大果实；超过警戒线即结束。', how: '← → 移动落点，空格 / 点击投放；手机点下方按钮投放。每合成 3 次触发一次词义配对。' },
  { id: 'goose', title: '抓大鹅', subtitle: '词义抓捕', icon: 'bird', tone: 'orange', minutes: 4, skill: '限时辨认', desc: '60 秒内按中文提示，在鹅群中抓出叼着对应英文单词的大鹅；连续抓对叠加连击，每满 5 连击额外 +80 分，抓错掉一颗心并记入错词本。', how: '点击大鹅；每 2.6 秒鹅群会换位。3 颗心用完或时间到即结算。' },
  { id: 'farm', title: '我的农场', subtitle: '种词得果', icon: 'sprout', tone: 'lime', minutes: 5, skill: '持续复现', desc: '播种、浇水、等待成熟、收获金币；5 种作物（小麦 / 胡萝卜 / 草莓 / 向日葵 / 玉米）每种绑定一个单词，收获前通过词义检测可得额外金币，农场进度自动保存。', how: '点击空地选种子 → 等待成熟（可浇水加速）→ 收获并完成词义检测；金币可扩建土地。' },
  { id: 'jet', title: '词海战机', subtitle: '听音击落', icon: 'plane', tone: 'cyan', minutes: 4, skill: '听辨词形', desc: '太空纵版射击：听到目标单词后，击落写着对应英文的敌机；每 3 连击掉落可点击补给（护盾恢复 / 星币 +120 分）；听音选词 10 题后迎战词海母舰（3 格装甲，击毁 +300 分）；字母拼写模式按顺序击落字母敌机拼出完整单词。', how: '点击敌机，或按 1–4 选择；← → / A D 或鼠标移动战机；每局 3 颗护盾，答错扣 1 颗；每 5 连击额外 +50 分；补给可直接点击拾取。' },
  { id: 'dash', title: '单词疾跑', subtitle: '换道冲门', icon: 'zap', tone: 'green', minutes: 4, skill: '听辨词形', desc: '公路竞速：听到目标单词后，驾驶赛车冲进写着对应英文的单词门；字母拼写模式则依次穿过写着正确字母的门；每 5 连击获得 1 层氮气护盾（最多 2 层），可自动抵消一次撞错。', how: '← → / A D 切换车道，也可点击车道；每局 3 格护盾，撞错门优先消耗氮气护盾，否则扣 1 格。' },
  { id: 'clash', title: '拼词拳王', subtitle: '听音格挡再拼写', icon: 'swords', tone: 'orange', minutes: 5, skill: '听写输出', desc: '拳击擂台：对手出拳时先听发音选出正确单词完成格挡，再拼写出完整单词打出反击；快速格挡积攒怒气（满 3 层下次反击暴击，对手 HP -2）；挑战赛限时扣体力，练习赛不限时不扣体力。', how: '听音三选一格挡（点击或按 1–3）→ 输入完整拼写（支持键盘与屏幕键盘）→ 命中对手；快速格挡（2.6 秒内）怒气 +1。' },
  { id: 'keep', title: '单词堡垒', subtitle: '守城听音再拼写', icon: 'shield', tone: 'violet', minutes: 5, skill: '听写输出', desc: '城堡守卫战：三只小怪举着单词牌逼近城门，听发音击退写着正确单词的那只，再拼写出来触发炮塔轰击；每答对 3 波炮塔升级（Lv1–Lv3，反击得分 +20%/级）；守城挑战 5 颗爱心且 5 连击可修复 1 颗爱心，守城练习不限时不扣爱心。', how: '听音后点击或按 1–3 选择小怪 → 按顺序输入单词拼写（拼完自动判定）→ 答错扣爱心并换下一波；2.6 秒内选对还有神速加分。' },
];
export const GAME_MAP = new Map(GAME_META.map((g) => [g.id, g]));
const DAILY_GAME_XP_CAP = 60;

function shortZh(zh) {
  const s = String(zh || '').split(/[；;，,（(]/)[0].trim();
  return s.length > 14 ? `${s.slice(0, 14)}…` : s || '—';
}

/** 从“到期词 → 巩固中 → 未学精讲词 → 优先词库”取一组游戏词包 */
export function getGameWordPack(uid, count = 12) {
  const n = Math.max(6, Math.min(20, Math.round(Number(count) || 12)));
  const now = Date.now();
  const rows = getMemoryRows(uid);
  const rowMap = new Map(rows.map((r) => [r.word_id, r]));
  const picked = []; const seen = new Set();
  const add = (id, source) => {
    if (!id || picked.length >= n || seen.has(id)) return;
    const data = CORE_MAP.get(id) || WORD_MAP.get(id);
    if (!data || !data.w) return;
    seen.add(id);
    const row = rowMap.get(id);
    picked.push({
      id, w: data.w, phonetic: data.phonetic || '', pos: data.pos || '', zh: data.zh || '', zhShort: shortZh(data.zh),
      core: data.core || '', scene: data.scene || '', palette: Array.isArray(data.palette) ? data.palette : [], caption: data.caption || '',
      isCore: CORE_MAP.has(id), source,
      memory: row ? serializeMemory(row, now) : null,
    });
  };
  const due = rows.filter((r) => r.reps > 0 && r.due_at && new Date(r.due_at).getTime() <= now).sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());
  for (const r of due) add(r.word_id, 'due');
  const tracked = rows.filter((r) => r.reps > 0 && !due.includes(r)).sort((a, b) => memoryR(a, now) - memoryR(b, now));
  for (const r of tracked) add(r.word_id, 'review');
  for (const w of CORE_WORDS) if (!rowMap.has(w.id)) add(w.id, 'new');
  for (const id of PRIORITY_IDS) add(id, 'bank');
  if (picked.length < n) for (const id of WORD_MAP.keys()) add(id, 'bank');
  return { words: picked.slice(0, n), generatedAt: new Date().toISOString() };
}

function todayGameXp(uid) {
  const s = db.prepare('SELECT COALESCE(SUM(xp),0) s FROM game_sessions WHERE user_id=? AND created_at>=? AND created_at<=?').get(uid, new Date(startOfDay(todayStr())).toISOString(), new Date(endOfDay(todayStr())).toISOString());
  return Number(s?.s) || 0;
}

export function recordGame(uid, body = {}) {
  const gameId = String(body.gameId || '');
  if (!GAME_MAP.has(gameId)) { const e = new Error('游戏不存在'); e.status = 404; throw e; }
  const score = Math.max(0, Math.min(10000000, Math.round(Number(body.score) || 0)));
  const correct = Math.max(0, Math.min(999, Math.round(Number(body.correct) || 0)));
  const total = Math.max(correct, Math.min(999, Math.round(Number(body.total) || 0)));
  const durationMs = Math.max(0, Math.min(3600000, Math.round(Number(body.durationMs) || 0)));
  const words = Array.isArray(body.words)
    ? [...new Set(body.words.map((x) => String(x || '').toLowerCase().trim().slice(0, 40)).filter(Boolean))].slice(0, 40)
    : [];
  const wrongWords = Array.isArray(body.wrongWords)
    ? [...new Set(body.wrongWords.map((x) => String(x || '').toLowerCase().trim().slice(0, 40)).filter((id) => id && (CORE_MAP.has(id) || WORD_MAP.has(id))))].slice(0, 20)
    : [];
  const nowIso = new Date().toISOString();
  const used = todayGameXp(uid);
  const baseXp = Math.max(3, Math.min(24, 3 + correct * 2 + Math.min(5, Math.floor(score / 500))));
  const xp = Math.max(0, Math.min(baseXp, DAILY_GAME_XP_CAP - used));
  const info = db.prepare('INSERT INTO game_sessions(user_id,game_id,score,correct,total,words_json,duration_ms,xp,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(uid, gameId, score, correct, total, JSON.stringify(words), durationMs, xp, nowIso);
  if (xp > 0) bumpDaily(uid, { xp, minutes: Math.max(1, Math.min(20, Math.round(durationMs / 60000))) });
  logActivity(uid, { kind: 'game', ref: gameId, correct: total > 0 ? correct / total >= 0.6 : true, durationMs });
  for (const wid of wrongWords) {
    db.prepare('INSERT INTO game_mistakes(user_id,word_id,count,last_at) VALUES(?,?,1,?) ON CONFLICT(user_id,word_id) DO UPDATE SET count=count+1, last_at=excluded.last_at').run(uid, wid, nowIso);
  }
  return {
    id: Number(info.lastInsertRowid), gameId, score, correct, total, words, wrongWords, durationMs, xpEarned: xp,
    todayGameXp: used + xp, dailyXpCap: DAILY_GAME_XP_CAP, dailyCapReached: used + xp >= DAILY_GAME_XP_CAP,
  };
}

export function getGamesOverview(uid) {
  const rows = db.prepare('SELECT game_id, COUNT(*) plays, MAX(score) best, SUM(correct) correct, SUM(total) total, SUM(xp) xp, MAX(created_at) last_at FROM game_sessions WHERE user_id=? GROUP BY game_id').all(uid);
  const map = new Map(rows.map((r) => [r.game_id, r]));
  const sessionWords = db.prepare('SELECT words_json FROM game_sessions WHERE user_id=? ORDER BY id DESC LIMIT 200').all(uid);
  const uniqueWords = new Set();
  for (const r of sessionWords) { try { for (const w of JSON.parse(r.words_json || '[]')) uniqueWords.add(w); } catch { /* ignore */ } }
  const games = GAME_META.map((g) => {
    const st = map.get(g.id);
    return { ...g, plays: st?.plays || 0, best: st?.best ?? null, correct: st?.correct || 0, total: st?.total || 0, xp: st?.xp || 0, lastAt: st?.last_at || null };
  });
  const recent = db.prepare('SELECT id,game_id,score,correct,total,words_json,xp,created_at FROM game_sessions WHERE user_id=? ORDER BY id DESC LIMIT 8').all(uid).map((r) => ({
    id: r.id, gameId: r.game_id, title: GAME_MAP.get(r.game_id)?.title || r.game_id, score: r.score, correct: r.correct, total: r.total, xp: r.xp, createdAt: r.created_at,
    words: (() => { try { return JSON.parse(r.words_json || '[]'); } catch { return []; } })(),
  }));
  const used = todayGameXp(uid);
  const daily = getDaily(uid);
  const today = todayStr();
  const trow = db.prepare('SELECT COUNT(*) plays, COALESCE(SUM(correct),0) correct, COUNT(DISTINCT game_id) games FROM game_sessions WHERE user_id=? AND created_at>=? AND created_at<=?')
    .get(uid, new Date(startOfDay(today)).toISOString(), new Date(endOfDay(today)).toISOString());
  const mistakes = db.prepare('SELECT word_id, count, last_at FROM game_mistakes WHERE user_id=? ORDER BY count DESC, last_at DESC LIMIT 12').all(uid).map((r) => {
    const data = CORE_MAP.get(r.word_id) || WORD_MAP.get(r.word_id);
    if (!data) return null;
    return { id: r.word_id, w: data.w, phonetic: data.phonetic || '', pos: data.pos || '', zhShort: shortZh(data.zh), zh: data.zh || '', count: Number(r.count) || 0, lastAt: r.last_at || null };
  }).filter(Boolean);
  // 本周同机榜（周一 00:00 起，同一台设备上的全部账号按本周累计得分排名）
  const d0 = new Date(`${today}T12:00:00`); const wd0 = d0.getDay(); d0.setDate(d0.getDate() + (wd0 === 0 ? -6 : 1 - wd0));
  const weekStartIso = new Date(startOfDay(dateStr(d0))).toISOString();
  const boardRows = db.prepare(`SELECT u.id uid, COALESCE(NULLIF(u.display_name,''), u.username) name, COUNT(*) plays, COALESCE(SUM(g.score),0) scoreSum, COALESCE(SUM(g.correct),0) correct, COALESCE(SUM(g.total),0) total
    FROM game_sessions g JOIN users u ON u.id=g.user_id WHERE g.created_at>=? GROUP BY u.id ORDER BY scoreSum DESC, plays DESC LIMIT 10`).all(weekStartIso);
  const weeklyBoard = boardRows.map((r, i) => ({ rank: i + 1, name: r.name, plays: Number(r.plays) || 0, scoreSum: Number(r.scoreSum) || 0, correct: Number(r.correct) || 0, total: Number(r.total) || 0, isMe: Number(r.uid) === Number(uid) }));
  let myWeek = weeklyBoard.find((r) => r.isMe) || null;
  if (!myWeek) {
    const own = db.prepare('SELECT COUNT(*) plays, COALESCE(SUM(score),0) scoreSum, COALESCE(SUM(correct),0) correct, COALESCE(SUM(total),0) total FROM game_sessions WHERE user_id=? AND created_at>=?').get(uid, weekStartIso);
    if (Number(own?.plays || 0) > 0) {
      const higher = db.prepare('SELECT COUNT(*) c FROM (SELECT user_id, SUM(score) s FROM game_sessions WHERE created_at>=? GROUP BY user_id HAVING s > ?)').get(weekStartIso, own.scoreSum);
      myWeek = { rank: Number(higher?.c || 0) + 1, name: '我', plays: Number(own.plays) || 0, scoreSum: Number(own.scoreSum) || 0, correct: Number(own.correct) || 0, total: Number(own.total) || 0, isMe: true };
    }
  }
  return {
    games,
    totals: {
      plays: rows.reduce((a, r) => a + r.plays, 0), wordsUnique: uniqueWords.size, todayGameXp: used, dailyXpCap: DAILY_GAME_XP_CAP, todayXp: daily.xp || 0, tracked: getWordCounts(uid).tracked,
      todayPlays: Number(trow?.plays || 0), todayCorrect: Number(trow?.correct || 0), todayGames: Number(trow?.games || 0),
    },
    recent,
    mistakes,
    weeklyBoard,
    myWeek,
  };
}

export function clearGameMistakes(uid) {
  db.prepare('DELETE FROM game_mistakes WHERE user_id=?').run(uid);
  return { ok: true };
}

function mistakeWordRow(row) {
  const data = CORE_MAP.get(row.word_id) || WORD_MAP.get(row.word_id);
  if (!data) return null;
  return { id: row.word_id, w: data.w, phonetic: data.phonetic || '', pos: data.pos || '', zh: data.zh || '', zhShort: shortZh(data.zh), count: Number(row.count) || 0, lastAt: row.last_at || null };
}

/** 错词特训：返回错词题目（按错误次数降序）+ 干扰项词池 */
export function getMistakeDrill(uid, count = 10) {
  const n = Math.max(1, Math.min(15, Math.round(Number(count) || 10)));
  const rows = db.prepare('SELECT word_id, count, last_at FROM game_mistakes WHERE user_id=? ORDER BY count DESC, last_at DESC LIMIT ?').all(uid, n);
  const words = rows.map(mistakeWordRow).filter(Boolean);
  const pool = [...words];
  if (pool.length < 6) {
    for (const w of getGameWordPack(uid, 10).words) {
      if (pool.length >= 8) break;
      if (!pool.some((x) => x.id === w.id)) pool.push(w);
    }
  }
  return { words, pool, mistakeCount: words.length, generatedAt: new Date().toISOString() };
}

/** 错词特训结算：答对减少错误次数（减到 0 移出错词本），答错累加错误次数 */
export function reviewMistakes(uid, body = {}) {
  const clean = (arr) => (Array.isArray(arr)
    ? [...new Set(arr.map((x) => String(x || '').toLowerCase().trim()).filter((id) => id && (CORE_MAP.has(id) || WORD_MAP.has(id))))].slice(0, 30)
    : []);
  const right = clean(body.right);
  const wrong = clean(body.wrong).filter((id) => !right.includes(id));
  const nowIso = new Date().toISOString();
  let mastered = 0; let reduced = 0;
  for (const wid of right) {
    const row = db.prepare('SELECT count FROM game_mistakes WHERE user_id=? AND word_id=?').get(uid, wid);
    if (!row) continue;
    const next = Math.max(0, Number(row.count || 0) - 1);
    if (next <= 0) { db.prepare('DELETE FROM game_mistakes WHERE user_id=? AND word_id=?').run(uid, wid); mastered += 1; }
    else { db.prepare('UPDATE game_mistakes SET count=?, last_at=? WHERE user_id=? AND word_id=?').run(next, nowIso, uid, wid); reduced += 1; }
  }
  for (const wid of wrong) {
    db.prepare('INSERT INTO game_mistakes(user_id,word_id,count,last_at) VALUES(?,?,1,?) ON CONFLICT(user_id,word_id) DO UPDATE SET count=count+1, last_at=excluded.last_at').run(uid, wid, nowIso);
  }
  const durationMs = Math.max(0, Math.min(1800000, Math.round(Number(body.durationMs) || 0)));
  if (right.length || wrong.length) {
    logActivity(uid, { kind: 'game', ref: 'mistake-drill', correct: right.length >= wrong.length, durationMs });
  }
  const left = Number(db.prepare('SELECT COUNT(*) c FROM game_mistakes WHERE user_id=?').get(uid)?.c || 0);
  return { ok: true, mastered, reduced, reinforced: wrong.length, remaining: left, reviewedAt: nowIso };
}

/* ---------------- 农场存档（每用户一份） ---------------- */
export function getFarmState(uid) {
  const row = db.prepare('SELECT state_json, updated_at FROM game_saves WHERE user_id=? AND game_id=?').get(uid, 'farm');
  if (!row) return { state: null, updatedAt: null };
  try { return { state: JSON.parse(row.state_json), updatedAt: row.updated_at }; } catch { return { state: null, updatedAt: row.updated_at }; }
}
export function putFarmState(uid, state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) { const e = new Error('农场存档格式不正确'); e.status = 400; throw e; }
  const raw = JSON.stringify(state);
  if (raw.length > 24000) { const e = new Error('农场存档过大'); e.status = 400; throw e; }
  const nowIso = new Date().toISOString();
  db.prepare('INSERT INTO game_saves(user_id,game_id,state_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,game_id) DO UPDATE SET state_json=excluded.state_json, updated_at=excluded.updated_at').run(uid, 'farm', raw, nowIso);
  return { ok: true, updatedAt: nowIso };
}
