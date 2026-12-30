// 学习引擎：FSRS 风格遗忘曲线、图景词队列、自适应计划、统计与推荐
import {
  db, CORE_WORDS, CORE_MAP, WORD_MAP, PRIORITY_IDS, READINGS, READING_MAP, GRAMMAR, GRAMMAR_MAP, SENTENCES, SENTENCE_MAP, EXAMS, EXAM_MAP,
  LISTENING, LISTENING_MAP, SPEAKING, SPEAKING_MAP,
  getUserPrefs, lookupWord, normalizeToken,
} from './db.js';

/* ============================== 时间工具 ============================== */
export function dateStr(d = new Date()) {
  const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
export function shiftDate(ds, n) {
  const d = new Date(`${ds}T12:00:00`); d.setDate(d.getDate() + n); return dateStr(d);
}
export function dayDiff(a, b) {
  return Math.round((new Date(`${a}T00:00:00`).getTime() - new Date(`${b}T00:00:00`).getTime()) / 86400000);
}
export function endOfDay(date) { return new Date(`${date}T23:59:59.999`).getTime(); }
export function startOfDay(date) { return new Date(`${date}T00:00:00.000`).getTime(); }
export function weekLabel(date) { return ['日', '一', '二', '三', '四', '五', '六'][new Date(`${date}T12:00:00`).getDay()]; }
export function todayStr() { return dateStr(new Date()); }
function mondayOf(date) {
  const d = new Date(`${date}T12:00:00`); const w = d.getDay(); const diff = w === 0 ? -6 : 1 - w; d.setDate(d.getDate() + diff); return dateStr(d);
}
export function daysLeftOf(examDate) {
  const today = todayStr();
  return Math.max(0, dayDiff(examDate || '2027-06-07', today));
}

/* ============================== FSRS 风格记忆模型 ============================== */
export const FSRS = { DECAY: -0.5, FACTOR: 19 / 81, TARGET_RETENTION: 0.9 };
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const round = (x, n = 3) => Math.round(x * 10 ** n) / 10 ** n;

/** 幂律遗忘曲线：R(t) = (1 + 19/81 · t/S)^(-0.5)，t=S 时 R=0.9 */
export function retrievability(stability, elapsedDays) {
  const s = Math.max(0.05, Number(stability) || 0.05);
  const t = Math.max(0, Number(elapsedDays) || 0);
  return Math.pow(1 + FSRS.FACTOR * t / s, FSRS.DECAY);
}
/** 艾宾浩斯指数曲线（同样校准到 t=S 时 R=0.9）：R(t) = 0.9^(t/S) */
export function ebbinghaus(stability, elapsedDays) {
  const s = Math.max(0.05, Number(stability) || 0.05);
  return Math.pow(0.9, Math.max(0, elapsedDays) / s);
}
export function intervalForRetention(stability, retention = 0.9) {
  const s = Math.max(0.05, Number(stability) || 0.05);
  const days = (s / FSRS.FACTOR) * (Math.pow(retention, 1 / FSRS.DECAY) - 1);
  return Math.max(0.25, days);
}
export function intervalLabel(days) {
  const d = Number(days) || 0;
  if (d <= 10 / 1440) return '10 分钟';
  if (d < 1 / 24) return `${Math.max(1, Math.round(d * 1440))} 分钟`;
  if (d < 1) return `${Math.max(1, Math.round(d * 24))} 小时`;
  if (d < 10) return `${(Math.round(d * 10) / 10).toFixed(1).replace(/\.0$/, '')} 天`;
  return `${Math.round(d)} 天`;
}

/** rating: 1 忘记 / 2 模糊 / 3 认识 / 4 秒懂 */
export function schedule(mem, rating, now = new Date()) {
  const nowMs = now.getTime();
  const valid = rating >= 1 && rating <= 4 ? Math.round(rating) : 3;
  const isNew = !mem || !mem.reps;
  let S = isNew ? 0 : Number(mem.stability) || 0.4;
  let D = isNew ? 5 : Number(mem.difficulty) || 5;
  let reps = isNew ? 0 : Number(mem.reps) || 0;
  let lapses = isNew ? 0 : Number(mem.lapses) || 0;
  let R = 0;
  if (isNew) {
    S = [0.4, 1.2, 2.4, 4.5][valid - 1];
    D = clamp(5.5 - (valid - 3) * 1.3, 1, 10);
    reps = 1;
  } else {
    const lastMs = mem.last_review_at ? new Date(mem.last_review_at).getTime() : nowMs;
    const elapsed = Math.max(0, (nowMs - Math.max(lastMs, nowMs - 400 * 86400000)) / 86400000);
    R = retrievability(S, elapsed);
    reps += 1;
    if (valid === 1) {
      lapses += 1;
      D = clamp(D + 1.2, 1, 10);
      S = Math.max(0.25, S * 0.25);
    } else {
      const bonus = valid === 2 ? 0.9 : valid === 3 ? 1.3 : 1.9;
      const diffFactor = clamp((11 - D) / 6, 0.45, 1.6);
      const growth = 1 + bonus * Math.max(0.025, 1 - R) * 4 * diffFactor;
      S = clamp(S * growth, 0.3, 365);
      D = clamp(D + (valid === 2 ? 0.25 : valid === 4 ? -0.45 : 0), 1, 10);
    }
  }
  let intervalDays; let dueMs;
  if (valid === 1) {
    intervalDays = 10 / 1440;
    dueMs = nowMs + 10 * 60000;
  } else {
    intervalDays = Math.max(0.25, intervalForRetention(S, FSRS.TARGET_RETENTION));
    dueMs = nowMs + intervalDays * 86400000;
  }
  const state = reps <= 1 ? 'learning' : (S >= 14 && reps >= 3 ? 'mastered' : 'review');
  return {
    state, stability: round(S), difficulty: round(D, 2), reps, lapses,
    intervalDays: round(intervalDays, 5), intervalLabel: valid === 1 ? '10 分钟' : intervalLabel(intervalDays),
    dueAt: new Date(dueMs).toISOString(), retrievabilityAtReview: round(R), rating: valid,
  };
}

export function previewRatings(mem) {
  const now = new Date();
  const out = {};
  for (const r of [1, 2, 3, 4]) {
    const s = schedule(mem, r, now);
    out[r] = { label: s.intervalLabel, days: s.intervalDays, stability: s.stability, difficulty: s.difficulty };
  }
  return out;
}

export function memoryR(mem, nowMs = Date.now()) {
  if (!mem || !mem.reps) return 0;
  const last = mem.last_review_at ? new Date(mem.last_review_at).getTime() : nowMs;
  return retrievability(mem.stability, Math.max(0, (nowMs - last) / 86400000));
}

/* ============================== 每日记录与事件 ============================== */
const DAILY_FIELDS = new Set(['xp', 'words_new', 'words_review', 'sentences', 'readings', 'exams', 'grammar', 'listening', 'speaking', 'minutes', 'correct', 'total']);
export function bumpDaily(uid, patch, date = todayStr()) {
  db.prepare('INSERT OR IGNORE INTO daily(user_id,date) VALUES(?,?)').run(uid, date);
  const keys = Object.keys(patch).filter((k) => DAILY_FIELDS.has(k) && Number(patch[k]));
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = ${k} + ?`).join(', ');
  db.prepare(`UPDATE daily SET ${sets} WHERE user_id=? AND date=?`).run(...keys.map((k) => Math.round(Number(patch[k]))), uid, date);
}
export function getDaily(uid, date = todayStr()) {
  return db.prepare('SELECT * FROM daily WHERE user_id=? AND date=?').get(uid, date) || { user_id: uid, date, xp: 0, words_new: 0, words_review: 0, sentences: 0, readings: 0, exams: 0, grammar: 0, listening: 0, speaking: 0, minutes: 0, correct: 0, total: 0 };
}
export function logActivity(uid, { kind, ref = '', correct = false, durationMs = 0, hour = new Date().getHours(), date = todayStr() }) {
  db.prepare('INSERT INTO activity(user_id,date,kind,ref,correct,duration_ms,hour,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(uid, date, String(kind || 'study'), String(ref), correct ? 1 : 0, Math.max(0, Math.round(durationMs || 0)), Math.min(23, Math.max(0, hour)), new Date().toISOString());
}

/* ============================== 等级与连续学习 ============================== */
export function getTotalXp(uid) {
  return Number(db.prepare('SELECT COALESCE(SUM(xp),0) s FROM daily WHERE user_id=?').get(uid)?.s || 0);
}
export function levelOf(xp) {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
  return { level, nextLevelXp: 50 * level * level, prevLevelXp: 50 * (level - 1) * (level - 1) };
}
export function getStreakInfo(uid) {
  const dates = db.prepare(`SELECT date FROM daily WHERE user_id=? AND (xp>0 OR words_new>0 OR words_review>0 OR sentences>0 OR readings>0 OR exams>0 OR grammar>0 OR listening>0 OR speaking>0) ORDER BY date ASC`).all(uid).map((r) => r.date);
  const set = new Set(dates);
  const today = todayStr();
  let cursor = set.has(today) ? today : shiftDate(today, -1);
  let current = 0;
  while (set.has(cursor)) { current += 1; cursor = shiftDate(cursor, -1); }
  let best = 0; let run = 0; let prev = null;
  for (const d of dates) {
    if (prev && dayDiff(d, prev) === 1) run += 1; else run = 1;
    if (run > best) best = run; prev = d;
  }
  const mon = mondayOf(today);
  const weeklyActive = dates.filter((d) => d >= mon && d <= today).length;
  return { streakDays: current, bestStreak: best, weeklyActive, weekGoal: 5, totalActiveDays: dates.length };
}

/* ============================== 词汇队列与统计 ============================== */
export function getMemoryRows(uid) {
  return db.prepare('SELECT * FROM word_memory WHERE user_id=?').all(uid);
}
export function getMemoryRow(uid, wordId) {
  return db.prepare('SELECT * FROM word_memory WHERE user_id=? AND word_id=?').get(uid, wordId) || null;
}
export function wordStateView(row) {
  if (!row || !row.reps) return 'new';
  return row.state || 'learning';
}
export function serializeMemory(row, nowMs = Date.now()) {
  if (!row) return null;
  return {
    state: wordStateView(row), stability: round(row.stability || 0), difficulty: round(row.difficulty || 5, 2), reps: row.reps || 0, lapses: row.lapses || 0,
    intervalDays: round(row.interval_days || 0, 3), intervalLabel: row.last_rating === 1 && row.interval_days < 0.02 ? '10 分钟' : intervalLabel(row.interval_days || 0),
    dueAt: row.due_at, lastReviewAt: row.last_review_at, lastRating: row.last_rating || 0, retrievability: round(memoryR(row, nowMs), 3),
  };
}

export function adaptNewTarget(uid, prefs, dueCount) {
  let base = clamp(Math.round(Number(prefs.new_per_day) || 10), 4, 20);
  const last7 = db.prepare('SELECT * FROM daily WHERE user_id=? AND date>=?').all(uid, shiftDate(todayStr(), -6));
  const total = last7.reduce((a, r) => a + (r.total || 0), 0);
  const correct = last7.reduce((a, r) => a + (r.correct || 0), 0);
  const acc = total >= 5 ? correct / total : null;
  if (dueCount >= 32) base = Math.min(base, 6);
  else if (dueCount >= 22) base = Math.min(base, 8);
  else if (dueCount <= 6) base += 1;
  if (acc !== null) {
    if (acc < 0.72) base -= 3;
    else if (acc > 0.86) base += 2;
  }
  if ((Number(prefs.daily_minutes) || 35) <= 20) base = Math.min(base, 8);
  return { target: clamp(base, 4, 20), reason: acc === null ? '首次使用，按默认节奏起步' : `近 7 天正确率 ${Math.round(acc * 100)}%，结合当前到期量自动调节` };
}

export function getWordCounts(uid) {
  const rows = getMemoryRows(uid);
  const now = Date.now();
  let due = 0; let mastered = 0; let learning = 0; let review = 0; let rSum = 0;
  for (const r of rows) {
    const st = r.state || 'learning';
    if (st === 'mastered') mastered += 1;
    else if (st === 'review') review += 1;
    else learning += 1;
    if (r.due_at && new Date(r.due_at).getTime() <= now) due += 1;
    rSum += memoryR(r, now);
  }
  return {
    tracked: rows.length, due, mastered, learning, review,
    coreTotal: CORE_WORDS.length, coreTracked: rows.filter((r) => CORE_MAP.has(r.word_id)).length,
    avgRetention: rows.length ? rSum / rows.length : 0,
  };
}

export function buildQueue(uid, prefs, { mode = 'mixed', limit = 20 } = {}) {
  const now = Date.now();
  const rows = getMemoryRows(uid);
  const byId = new Map(rows.map((r) => [r.word_id, r]));
  const dueRows = rows.filter((r) => r.due_at && new Date(r.due_at).getTime() <= now)
    .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime());
  const daily = getDaily(uid);
  const targetInfo = adaptNewTarget(uid, prefs, dueRows.length);
  const newRemaining = Math.max(0, targetInfo.target - (daily.words_new || 0));
  const newIds = [];
  for (const w of CORE_WORDS) if (!byId.has(w.id)) newIds.push(w.id);
  for (const id of PRIORITY_IDS) { if (!byId.has(id)) newIds.push(id); }
  const lim = clamp(Number(limit) || 20, 1, 60);
  let ids = [];
  if (mode === 'review') ids = dueRows.slice(0, lim).map((r) => r.word_id);
  else if (mode === 'new') ids = newIds.slice(0, Math.min(lim, Math.max(newRemaining, 1)));
  else {
    const duePart = dueRows.slice(0, lim).map((r) => r.word_id);
    ids = [...duePart, ...newIds.slice(0, Math.min(Math.max(0, lim - duePart.length), Math.max(newRemaining, 0)))];
    if (!ids.length) ids = [...dueRows.slice(0, 5).map((r) => r.word_id), ...newIds.slice(0, 3)];
  }
  const items = ids.map((id) => {
    const data = CORE_MAP.get(id) || WORD_MAP.get(id);
    if (!data) return null;
    const row = byId.get(id) || null;
    return {
      word: data, isCore: CORE_MAP.has(id), isNew: !row,
      memory: row ? serializeMemory(row, now) : null,
      preview: previewRatings(row), added: false,
    };
  }).filter(Boolean);
  return {
    items, counts: {
      due: dueRows.length, newRemaining, newTarget: targetInfo.target, targetReason: targetInfo.reason,
      wordsNewToday: daily.words_new || 0, wordsReviewToday: daily.words_review || 0, totalTracked: rows.length,
    },
  };
}

export function studyWord(uid, wordId, { rating = 3, responseMs = 0, hour = new Date().getHours() } = {}) {
  const data = CORE_MAP.get(wordId) || WORD_MAP.get(wordId);
  if (!data) { const e = new Error('单词不存在'); e.status = 404; throw e; }
  const row = getMemoryRow(uid, wordId);
  const now = new Date();
  const isNew = !row || !row.reps;
  const next = schedule(row, rating, now);
  const nowIso = now.toISOString();
  if (isNew) {
    db.prepare(`INSERT INTO word_memory(user_id,word_id,state,stability,difficulty,reps,lapses,interval_days,due_at,last_review_at,last_rating,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(uid, wordId, next.state, next.stability, next.difficulty, next.reps, next.lapses, next.intervalDays, next.dueAt, nowIso, next.rating, nowIso, nowIso);
  } else {
    db.prepare(`UPDATE word_memory SET state=?, stability=?, difficulty=?, reps=?, lapses=?, interval_days=?, due_at=?, last_review_at=?, last_rating=?, updated_at=? WHERE user_id=? AND word_id=?`)
      .run(next.state, next.stability, next.difficulty, next.reps, next.lapses, next.intervalDays, next.dueAt, nowIso, next.rating, nowIso, uid, wordId);
  }
  const good = next.rating >= 3;
  const xp = isNew ? (good ? 12 : 6) : (good ? 7 : 2);
  bumpDaily(uid, isNew ? { words_new: 1, xp, correct: good ? 1 : 0, total: 1 } : { words_review: 1, xp, correct: good ? 1 : 0, total: 1 });
  logActivity(uid, { kind: 'word', ref: wordId, correct: good, durationMs: responseMs, hour });
  const saved = getMemoryRow(uid, wordId);
  return { memory: serializeMemory(saved, now.getTime()), preview: previewRatings(saved), result: next, xpEarned: xp, requeue: next.rating === 1, word: data };
}

/* ============================== 今日学习 ============================== */
export function pickTodayWord(uid) {
  const rows = getMemoryRows(uid);
  const byId = new Map(rows.map((r) => [r.word_id, r]));
  const fresh = CORE_WORDS.find((w) => !byId.has(w.id));
  if (fresh) return { ...fresh, progress: null };
  const now = Date.now();
  const weakest = rows.filter((r) => CORE_MAP.has(r.word_id)).sort((a, b) => memoryR(a, now) - memoryR(b, now))[0];
  if (weakest) return { ...CORE_MAP.get(weakest.word_id), progress: serializeMemory(weakest, now) };
  const seed = Math.abs(dayDiff(todayStr(), '2026-01-01')) % CORE_WORDS.length;
  return { ...CORE_WORDS[seed], progress: null };
}

export function forecastDue(uid, days = 7, nowMs = Date.now()) {
  const today = todayStr();
  const out = [];
  for (let i = 0; i < days; i += 1) { const date = shiftDate(today, i); out.push({ date, label: i === 0 ? '今天' : i === 1 ? '明天' : `周${weekLabel(date)}`, due: 0, overdue: 0, isToday: i === 0 }); }
  const rows = db.prepare('SELECT due_at FROM word_memory WHERE user_id=? AND reps>0').all(uid);
  const index = new Map(out.map((o, i) => [o.date, i]));
  for (const r of rows) {
    if (!r.due_at) continue;
    const dueMs = new Date(r.due_at).getTime();
    const ds = dueMs <= nowMs ? today : dateStr(new Date(dueMs));
    if (index.has(ds)) out[index.get(ds)].due += 1;
  }
  out[0].overdue = 0;
  return out;
}

export function getToday(uid) {
  const prefs = getUserPrefs(uid);
  const today = todayStr();
  const daily = getDaily(uid, today);
  const wc = getWordCounts(uid);
  const now = Date.now();
  const dueNow = db.prepare('SELECT COUNT(*) c FROM word_memory WHERE user_id=? AND reps>0 AND due_at<=?').get(uid, new Date(now).toISOString()).c;
  const targetInfo = adaptNewTarget(uid, prefs, dueNow);
  const totalXp = getTotalXp(uid);
  const lv = levelOf(totalXp);
  const streak = getStreakInfo(uid);
  const stats = getStats(uid);
  const rings = [
    { kind: 'review', title: '间隔复习', icon: 'review', done: daily.words_review || 0, total: dueNow + (daily.words_review || 0), minutes: Math.max(3, Math.round((dueNow + (daily.words_review || 0)) * 0.4)), href: '/study?mode=review', cta: '开始复习', subtitle: '按遗忘曲线，把快要溜走的词拉回来' },
    { kind: 'new', title: '图景新词', icon: 'new', done: Math.min(daily.words_new || 0, targetInfo.target), total: targetInfo.target, minutes: Math.round(targetInfo.target * 1.2), href: '/study?mode=new', cta: '学习新词', subtitle: targetInfo.reason },
    { kind: 'reading', title: '精读一篇', icon: 'reading', done: (daily.readings || 0) > 0 ? 1 : 0, total: 1, minutes: 7, href: `/reading/${pickReadingForDate(today).id}`, cta: '开始精读', subtitle: `今日推荐：${pickReadingForDate(today).titleZh}` },
    { kind: 'sentence', title: '句子输出', icon: 'sentence', done: Math.min(daily.sentences || 0, 3), total: 3, minutes: 8, href: '/sentences', cta: '去句子工坊', subtitle: '整句跟打 / 拼图 / 听写 / 中译英' },
  ];
  const active = rings.filter((r) => r.total > 0);
  const progress = active.length ? Math.round(100 * active.reduce((a, r) => a + Math.min(1, r.done / r.total), 0) / active.length) : 0;
  const dueList = db.prepare('SELECT * FROM word_memory WHERE user_id=? AND reps>0 AND due_at<=? ORDER BY due_at ASC LIMIT 30').all(uid, new Date(now).toISOString())
    .map((r) => ({ ...WORD_MAP.get(r.word_id), progress: serializeMemory(r, now) })).filter((x) => x.id).sort((a, b) => a.progress.retrievability - b.progress.retrievability).slice(0, 4);
  return {
    date: today, summary: {
      userName: prefs.user_name, examDate: prefs.exam_date, daysLeft: daysLeftOf(prefs.exam_date),
      streakDays: streak.streakDays, weeklyActive: streak.weeklyActive, weekGoal: streak.weekGoal,
      xp: totalXp, level: lv.level, nextLevelXp: lv.nextLevelXp, todayXp: daily.xp || 0,
      mastered: wc.mastered, tracked: wc.tracked, due: dueNow, newTarget: targetInfo.target, newRemaining: Math.max(0, targetInfo.target - (daily.words_new || 0)),
      avgRetention: wc.avgRetention,
      estimated: stats.estimated, scoreLabel: stats.scoreLabel, wordCount: WORD_MAP.size, coreTotal: CORE_WORDS.length,
    },
    daily, rings, progress, target: targetInfo, dueList, todayWord: pickTodayWord(uid), forecast: forecastDue(uid, 7), prefs,
  };
}

function pickReadingForDate(date) {
  const idx = Math.abs(dayDiff(date, '2026-01-01')) % READINGS.length;
  return READINGS[idx] || READINGS[0];
}

/* ============================== 阅读 / 句子 / 语法 / 模考记录 ============================== */
export function submitReading(uid, readingId, { answers = [], durationMs = 0, hour = new Date().getHours() } = {}) {
  const r = READING_MAP.get(readingId);
  if (!r) { const e = new Error('文章不存在'); e.status = 404; throw e; }
  const details = r.quiz.map((q, i) => {
    const chosen = Number(answers[i]);
    const correct = chosen === q.answer;
    return { index: i, chosen: Number.isFinite(chosen) ? chosen : -1, answer: q.answer, correct, explain: q.explain };
  });
  const score = details.filter((d) => d.correct).length;
  const total = r.quiz.length;
  const nowIso = new Date().toISOString();
  db.prepare('INSERT INTO reading_attempts(user_id,reading_id,score,total,duration_ms,answers_json,finished_at) VALUES(?,?,?,?,?,?,?)')
    .run(uid, readingId, score, total, Math.max(0, Math.round(durationMs || 0)), JSON.stringify(answers), nowIso);
  const today = todayStr();
  const firstToday = db.prepare('SELECT COUNT(*) c FROM reading_attempts WHERE user_id=? AND reading_id=? AND finished_at>=? AND finished_at<=?').get(uid, readingId, new Date(startOfDay(today)).toISOString(), new Date(endOfDay(today)).toISOString()).c === 1;
  const acc = total ? score / total : 0;
  const xp = 8 + score * 4 + (firstToday ? 6 : 0);
  bumpDaily(uid, { readings: firstToday ? 1 : 0, xp, correct: score, total: total, minutes: Math.max(1, Math.round((durationMs || 0) / 60000)) });
  logActivity(uid, { kind: 'reading', ref: readingId, correct: acc >= 0.6, durationMs, hour });
  return { readingId, score, total, accuracy: round(acc), details, xpEarned: xp, firstToday };
}

export function getReadingList(uid) {
  const rows = db.prepare('SELECT reading_id, MAX(score) best, COUNT(*) attempts, MAX(finished_at) last_at FROM reading_attempts WHERE user_id=? GROUP BY reading_id').all(uid);
  const map = new Map(rows.map((r) => [r.reading_id, r]));
  const todayPick = pickReadingForDate(todayStr()).id;
  return READINGS.map((r) => {
    const st = map.get(r.id);
    const coreIds = featuredCoreWords(r).map((w) => w.id);
    return {
      id: r.id, title: r.title, titleZh: r.titleZh, subtitle: r.subtitle, category: r.category, level: r.level, words: r.words, minutes: r.minutes,
      tags: r.tags, cover: r.cover, palette: r.palette, lead: r.lead,
      featuredCount: coreIds.length, featured: coreIds.slice(0, 8),
      bestScore: st ? st.best : null, quizTotal: r.quiz.length, attempts: st ? st.attempts : 0, lastAt: st ? st.last_at : null, recommended: r.id === todayPick,
    };
  });
}

export function featuredCoreWords(reading) {
  const text = String(reading.title + ' ' + reading.paragraphs.map((p) => p.en).join(' ') + ' ' + (reading.quiz || []).map((q) => q.q + ' ' + q.options.join(' ')).join(' ')).toLowerCase();
  const out = [];
  for (const w of CORE_WORDS) {
    const stem = w.id.length > 5 ? w.id.slice(0, Math.max(5, w.id.length - 2)) : w.id;
    const re = new RegExp(`\\b${w.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es|ed|d|ing|ly)?\\b`, 'i');
    if (re.test(text) || (w.id.length > 5 && text.includes(stem))) out.push({ id: w.id, w: w.w, zh: w.zh });
  }
  return out;
}

export function getReading(uid, readingId) {
  const r = READING_MAP.get(readingId);
  if (!r) { const e = new Error('文章不存在'); e.status = 404; throw e; }
  const attempts = db.prepare('SELECT id,score,total,duration_ms,finished_at FROM reading_attempts WHERE user_id=? AND reading_id=? ORDER BY id DESC LIMIT 5').all(uid, readingId);
  return {
    ...r,
    featured: featuredCoreWords(r),
    coreIds: featuredCoreWords(r).map((w) => w.id),
    attempts: attempts.map((a) => ({ id: a.id, score: a.score, total: a.total, durationMs: a.duration_ms, finishedAt: a.finished_at })),
    bestScore: attempts.length ? Math.max(...attempts.map((a) => a.score)) : null,
  };
}

export function submitSentence(uid, sentenceId, { mode = 'type', accuracy = 0, wpm = 0, durationMs = 0, hour = new Date().getHours() } = {}) {
  const s = SENTENCE_MAP.get(sentenceId);
  if (!s) { const e = new Error('句子不存在'); e.status = 404; throw e; }
  const modes = new Set(['type', 'dictation', 'translate', 'puzzle', 'chunk']);
  const m = modes.has(mode) ? mode : 'type';
  const acc = clamp(Number(accuracy) || 0, 0, 100);
  const speed = clamp(Number(wpm) || 0, 0, 300);
  db.prepare('INSERT INTO sentence_attempts(user_id,sentence_id,mode,accuracy,wpm,duration_ms,created_at) VALUES(?,?,?,?,?,?,?)')
    .run(uid, sentenceId, m, round(acc, 1), round(speed, 1), Math.max(0, Math.round(durationMs || 0)), new Date().toISOString());
  const xp = Math.max(3, Math.round(3 + acc * 0.12));
  bumpDaily(uid, { sentences: 1, xp, correct: acc >= 80 ? 1 : 0, total: 1, minutes: Math.max(1, Math.round((durationMs || 0) / 60000)) });
  logActivity(uid, { kind: 'sentence', ref: `${sentenceId}:${m}`, correct: acc >= 80, durationMs, hour });
  return { sentenceId, mode: m, accuracy: round(acc, 1), wpm: round(speed, 1), xpEarned: xp };
}

export function getSentenceList(uid) {
  const rows = db.prepare('SELECT sentence_id, mode, MAX(accuracy) best, COUNT(*) attempts FROM sentence_attempts WHERE user_id=? GROUP BY sentence_id, mode').all(uid);
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.sentence_id)) map.set(r.sentence_id, {});
    map.get(r.sentence_id)[r.mode] = { best: r.best, attempts: r.attempts };
  }
  const byMode = {};
  for (const r of db.prepare('SELECT mode, COUNT(*) c, AVG(accuracy) avg FROM sentence_attempts WHERE user_id=? GROUP BY mode').all(uid)) byMode[r.mode] = { count: r.c, avg: round(r.avg || 0, 1) };
  return {
    sentences: SENTENCES.map((s) => ({ ...s, progress: map.get(s.id) || {} })),
    byMode, totalAttempts: rows.reduce((a, r) => a + r.attempts, 0),
    avgAccuracy: round(db.prepare('SELECT AVG(accuracy) a FROM sentence_attempts WHERE user_id=?').get(uid)?.a || 0, 1),
  };
}

function normAnswer(x) { return String(x ?? '').trim().toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' '); }

export function submitGrammar(uid, moduleId, { answers = [], durationMs = 0, hour = new Date().getHours() } = {}) {
  const m = GRAMMAR_MAP.get(moduleId);
  if (!m) { const e = new Error('语法模块不存在'); e.status = 404; throw e; }
  const details = m.quiz.map((q, i) => {
    let correct = false; let user = answers[i];
    if (q.type === 'choice') correct = Number(user) === q.answer;
    else { const accepts = [q.answer, ...(q.accept || [])].map(normAnswer); correct = accepts.includes(normAnswer(user)); }
    return { index: i, correct, answer: q.answer, user: user ?? null, explain: q.explain };
  });
  const score = details.filter((d) => d.correct).length;
  const total = m.quiz.length;
  const ratio = total ? score / total : 0;
  const old = db.prepare('SELECT * FROM grammar_progress WHERE user_id=? AND module_id=?').get(uid, moduleId);
  const mastery = old ? clamp((old.mastery || 0) * 0.55 + ratio * 0.45, 0, 1) : ratio;
  const nowIso = new Date().toISOString();
  db.prepare(`INSERT INTO grammar_progress(user_id,module_id,quiz_score,quiz_total,mastery,attempts,last_at) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(user_id,module_id) DO UPDATE SET quiz_score=excluded.quiz_score, quiz_total=excluded.quiz_total, mastery=excluded.mastery, attempts=excluded.attempts, last_at=excluded.last_at`)
    .run(uid, moduleId, score, total, round(mastery), (old?.attempts || 0) + 1, nowIso);
  const xp = 6 + score * 5;
  bumpDaily(uid, { grammar: 1, xp, correct: score, total: total, minutes: Math.max(1, Math.round((durationMs || 0) / 60000)) });
  logActivity(uid, { kind: 'grammar', ref: moduleId, correct: ratio >= 0.67, durationMs, hour });
  return { moduleId, score, total, ratio: round(ratio), mastery: round(mastery), details, xpEarned: xp };
}

export function getGrammarList(uid) {
  const rows = db.prepare('SELECT * FROM grammar_progress WHERE user_id=?').all(uid);
  const map = new Map(rows.map((r) => [r.module_id, r]));
  return (GRAMMAR.modules || []).map((m) => {
    const p = map.get(m.id);
    return { id: m.id, title: m.title, en: m.en, level: m.level, tagline: m.tagline, hook: m.hook, mastery: p ? p.mastery : 0, attempts: p ? p.attempts : 0, lastAt: p ? p.last_at : null, quizTotal: m.quiz.length };
  });
}
export function getGrammarDetail(uid, moduleId) {
  const m = GRAMMAR_MAP.get(moduleId);
  if (!m) { const e = new Error('语法模块不存在'); e.status = 404; throw e; }
  const p = db.prepare('SELECT * FROM grammar_progress WHERE user_id=? AND module_id=?').get(uid, moduleId);
  return { ...m, progress: p ? { mastery: p.mastery, attempts: p.attempts, lastScore: p.quiz_score, lastTotal: p.quiz_total, lastAt: p.last_at } : null };
}

export function publicExam(exam) {
  return {
    id: exam.id, title: exam.title, subtitle: exam.subtitle, level: exam.level, minutes: exam.minutes, total: exam.total, focus: exam.focus,
    sections: exam.sections.map((s) => ({
      title: s.title, kind: s.kind, points: s.points, instructions: s.instructions, passage: s.passage, options: s.options,
      items: s.items.map((it) => ({ id: it.id, q: it.q, options: it.options, skill: it.skill })),
    })),
  };
}
export function getExamList(uid) {
  const rows = db.prepare('SELECT exam_id, MAX(score) best, COUNT(*) attempts, MAX(created_at) last_at FROM exam_attempts WHERE user_id=? GROUP BY exam_id').all(uid);
  const map = new Map(rows.map((r) => [r.exam_id, r]));
  return EXAMS.map((e) => {
    const st = map.get(e.id);
    return { id: e.id, title: e.title, subtitle: e.subtitle, level: e.level, minutes: e.minutes, total: e.total, focus: e.focus, questionCount: e.sections.reduce((a, s) => a + s.items.length, 0), best: st ? st.best : null, attempts: st ? st.attempts : 0, lastAt: st ? st.last_at : null };
  });
}
export function submitExam(uid, examId, { answers = {}, durationMs = 0, hour = new Date().getHours() } = {}) {
  const exam = EXAM_MAP.get(examId);
  if (!exam) { const e = new Error('试卷不存在'); e.status = 404; throw e; }
  let score = 0; const details = []; let totalItems = 0;
  for (const s of exam.sections) {
    for (const it of s.items) {
      totalItems += 1;
      const user = answers[it.id];
      let correct = false;
      if (s.kind === 'choice') correct = Number(user) === it.answer;
      else correct = [it.answer, ...(it.accept || [])].map(normAnswer).includes(normAnswer(user));
      if (correct) score += s.points;
      details.push({ id: it.id, section: s.title, q: it.q, user: user ?? null, answer: it.answer, kind: s.kind, options: it.options, correct, explain: it.explain, points: s.points, skill: it.skill, passage: s.passage });
    }
  }
  const total = exam.total || exam.sections.reduce((a, s) => a + s.items.length * s.points, 0);
  const nowIso = new Date().toISOString();
  const info = db.prepare('INSERT INTO exam_attempts(user_id,exam_id,score,total,duration_ms,answers_json,detail_json,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(uid, examId, score, total, Math.max(0, Math.round(durationMs || 0)), JSON.stringify(answers), JSON.stringify(details), nowIso);
  const ratio = total ? score / total : 0;
  const xp = 12 + Math.round(score);
  bumpDaily(uid, { exams: 1, xp, correct: details.filter((d) => d.correct).length, total: totalItems, minutes: Math.max(1, Math.round((durationMs || 0) / 60000)) });
  logActivity(uid, { kind: 'exam', ref: examId, correct: ratio >= 0.6, durationMs, hour });
  return { attemptId: Number(info.lastInsertRowid), examId, score, total, ratio: round(ratio), details, xpEarned: xp, durationMs: Math.max(0, Math.round(durationMs || 0)) };
}

/* ============================== 听说训练：听力与口语跟读 ============================== */
export function getListeningList(uid) {
  const rows = db.prepare('SELECT item_id, MAX(score) best, COUNT(*) attempts, MAX(created_at) last_at FROM listening_attempts WHERE user_id=? GROUP BY item_id').all(uid);
  const map = new Map(rows.map((r) => [r.item_id, r]));
  const items = LISTENING.map((x) => {
    const st = map.get(x.id);
    return {
      id: x.id, title: x.title, titleZh: x.titleZh, type: x.type, scene: x.scene, level: x.level, accent: x.accent,
      minutes: x.minutes, words: x.words, questionCount: x.questions.length, keywords: x.keywords.slice(0, 4),
      bestScore: st ? st.best : null, attempts: st ? st.attempts : 0, lastAt: st ? st.last_at : null, recommended: false,
    };
  });
  const fresh = items.find((i) => i.attempts === 0);
  const weakest = [...items].sort((a, b) => (a.bestScore === null ? -1 : a.bestScore / a.questionCount) - (b.bestScore === null ? -1 : b.bestScore / b.questionCount))[0];
  const rec = fresh || weakest; if (rec) rec.recommended = true;
  const totalScore = rows.reduce((a, r) => a + r.best, 0);
  const totalQ = rows.reduce((a, r) => a + (LISTENING_MAP.get(r.item_id)?.questions.length || 0), 0);
  const stats = {
    totalItems: LISTENING.length, itemsDone: rows.length, attempts: rows.reduce((a, r) => a + r.attempts, 0),
    avgBestAccuracy: totalQ ? totalScore / totalQ : null,
  };
  return { items, stats };
}

export function getListeningDetail(uid, itemId) {
  const item = LISTENING_MAP.get(itemId);
  if (!item) { const e = new Error('听力材料不存在'); e.status = 404; throw e; }
  const rows = db.prepare('SELECT score,total,duration_ms,created_at FROM listening_attempts WHERE user_id=? AND item_id=? ORDER BY id DESC LIMIT 5').all(uid, itemId);
  return {
    ...item,
    // 题目先不返回答案与解析，避免在作答前直接看到答案
    questions: item.questions.map((q) => ({ q: q.q, options: q.options })),
    attempts: rows.map((r) => ({ score: r.score, total: r.total, durationMs: r.duration_ms, createdAt: r.created_at })),
    bestScore: rows.length ? Math.max(...rows.map((r) => r.score)) : null,
  };
}

export function submitListening(uid, itemId, { answers = [], durationMs = 0, hour = new Date().getHours() } = {}) {
  const item = LISTENING_MAP.get(itemId);
  if (!item) { const e = new Error('听力材料不存在'); e.status = 404; throw e; }
  const details = item.questions.map((q, i) => {
    const chosen = Number(answers[i]);
    const correct = chosen === q.answer;
    return { index: i, chosen: Number.isFinite(chosen) ? chosen : -1, answer: q.answer, correct, explain: q.explain };
  });
  const score = details.filter((d) => d.correct).length;
  const total = item.questions.length;
  const nowIso = new Date().toISOString();
  const today = todayStr();
  const beforeToday = db.prepare('SELECT COUNT(*) c FROM listening_attempts WHERE user_id=? AND item_id=? AND created_at>=? AND created_at<=?').get(uid, itemId, new Date(startOfDay(today)).toISOString(), new Date(endOfDay(today)).toISOString()).c;
  db.prepare('INSERT INTO listening_attempts(user_id,item_id,score,total,duration_ms,answers_json,created_at) VALUES(?,?,?,?,?,?,?)').run(uid, itemId, score, total, Math.max(0, Math.round(durationMs || 0)), JSON.stringify(answers), nowIso);
  const acc = total ? score / total : 0;
  const firstToday = beforeToday === 0;
  const xp = 8 + score * 4 + (firstToday ? 4 : 0);
  bumpDaily(uid, { listening: firstToday ? 1 : 0, xp, minutes: Math.max(1, Math.round((durationMs || 0) / 60000)) });
  logActivity(uid, { kind: 'listening', ref: itemId, correct: acc >= 0.6, durationMs, hour });
  return { itemId, score, total, accuracy: round(acc), details, xpEarned: xp, firstToday };
}

export function getSpeakingList(uid) {
  const rows = db.prepare("SELECT ref_id, MAX(accuracy) best, COUNT(*) attempts, MAX(created_at) last_at FROM speaking_attempts WHERE user_id=? AND kind='read' GROUP BY ref_id").all(uid);
  const map = new Map(rows.map((r) => [r.ref_id, r]));
  const items = SPEAKING.map((s) => {
    const st = map.get(s.id);
    return { ...s, best: st ? st.best : null, attempts: st ? st.attempts : 0, lastAt: st ? st.last_at : null };
  });
  const readRows = db.prepare("SELECT accuracy, wpm FROM speaking_attempts WHERE user_id=? AND kind='read'").all(uid);
  const roleplayCount = db.prepare("SELECT COUNT(*) c FROM speaking_attempts WHERE user_id=? AND kind='roleplay'").get(uid).c;
  const stats = {
    readAttempts: readRows.length, roleplayAttempts: roleplayCount, totalAttempts: readRows.length + roleplayCount,
    avgAccuracy: readRows.length ? readRows.reduce((a, r) => a + (r.accuracy || 0), 0) / readRows.length : null,
    bestAccuracy: readRows.length ? Math.max(...readRows.map((r) => r.accuracy || 0)) : null,
    sentencesTried: rows.length, totalSentences: SPEAKING.length,
  };
  return { items, stats };
}

export function submitSpeakingRead(uid, body = {}) {
  const s = SPEAKING_MAP.get(String(body.sentenceId || ''));
  if (!s) { const e = new Error('跟读句子不存在'); e.status = 404; throw e; }
  const accuracy = clamp(Number(body.accuracy) || 0, 0, 100);
  const wpm = clamp(Number(body.wpm) || 0, 0, 260);
  const recognized = String(body.recognized || '').slice(0, 1200);
  const engine = body.engine === 'self' ? 'self' : 'speech';
  const durationMs = Math.max(0, Math.min(600000, Math.round(Number(body.durationMs) || 0)));
  db.prepare("INSERT INTO speaking_attempts(user_id,kind,ref_id,accuracy,wpm,recognized,engine,duration_ms,correct,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(uid, 'read', s.id, round(accuracy, 1), round(wpm, 1), recognized, engine, durationMs, accuracy >= 75 ? 1 : 0, new Date().toISOString());
  const xp = Math.max(3, Math.round(4 + accuracy * 0.08));
  bumpDaily(uid, { speaking: 1, xp, minutes: Math.max(1, Math.round(durationMs / 60000)) });
  logActivity(uid, { kind: 'speaking', ref: `read:${s.id}`, correct: accuracy >= 75, durationMs });
  return { sentenceId: s.id, accuracy: round(accuracy, 1), wpm: round(wpm, 1), xpEarned: xp, engine };
}

const ROLEPLAY_SCENARIOS = new Set(['campus', 'cafe', 'travel', 'future', 'free']);
export function completeRoleplay(uid, { scenario = 'free', durationMs = 0 } = {}) {
  const sc = ROLEPLAY_SCENARIOS.has(scenario) ? scenario : 'free';
  const today = todayStr();
  const beforeToday = db.prepare("SELECT COUNT(*) c FROM speaking_attempts WHERE user_id=? AND kind='roleplay' AND created_at>=? AND created_at<=?").get(uid, new Date(startOfDay(today)).toISOString(), new Date(endOfDay(today)).toISOString()).c;
  const duration = Math.max(0, Math.min(1800000, Math.round(Number(durationMs) || 0)));
  db.prepare("INSERT INTO speaking_attempts(user_id,kind,ref_id,accuracy,wpm,recognized,engine,duration_ms,correct,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)").run(uid, 'roleplay', sc, 0, 0, '', 'ai', duration, 1, new Date().toISOString());
  const xp = beforeToday < 3 ? 8 : 0;
  bumpDaily(uid, { speaking: 1, xp, minutes: Math.max(1, Math.round(duration / 60000)) });
  logActivity(uid, { kind: 'speaking', ref: `roleplay:${sc}`, correct: true, durationMs: duration });
  return { scenario: sc, roleplayToday: beforeToday + 1, xpEarned: xp, capped: beforeToday >= 3 };
}

/* ============================== 自适应 7 天计划 ============================== */
function createPlanDay(uid, date, prefs, isToday) {
  const existing = db.prepare('SELECT COUNT(*) c FROM plan_tasks WHERE user_id=? AND date=?').get(uid, date).c;
  if (existing > 0) return;
  const nowMs = Date.now();
  const end = isToday ? nowMs : endOfDay(date);
  const wc = getWordCounts(uid);
  const due = db.prepare('SELECT COUNT(*) c FROM word_memory WHERE user_id=? AND reps>0 AND due_at<=?').get(uid, new Date(end).toISOString()).c;
  const target = adaptNewTarget(uid, prefs, wc.due);
  const reading = pickReadingForDate(date);
  const modules = GRAMMAR.modules || [];
  const gm = modules[Math.abs(dayDiff(date, '2026-01-01')) % modules.length];
  const rows = [
    { kind: 'review', title: due > 0 ? `到期复习 · ${due} 词` : '到期复习 · 暂无到期', subtitle: due > 0 ? '先清到期词，再学新词，记忆最省力' : '今天没有到期词，可自由巩固薄弱词', minutes: Math.max(0, Math.round(due * 0.4)), target: due, href: due > 0 ? '/study?mode=review' : '/memory', priority: 1 },
    { kind: 'new', title: `图景新词 · ${target.target} 词`, subtitle: `${target.reason}；精讲词配图 + 4 种记忆法`, minutes: Math.round(target.target * 1.2), target: target.target, href: '/study?mode=new', priority: 2 },
    { kind: 'reading', title: `精读《${reading.titleZh}》`, subtitle: `${reading.words} 词 · 约 ${reading.minutes} 分钟 · 读后 5 题检测`, minutes: reading.minutes, target: 1, href: `/reading/${reading.id}`, priority: 3 },
    { kind: 'sentence', title: '句子工坊 · 3 句主动输出', subtitle: '整句跟打 / 拼图 / 听写 / 中译英，任选模式', minutes: 8, target: 3, href: '/sentences', priority: 4 },
    { kind: 'grammar', title: `语法图谱 · ${gm.title}`, subtitle: `${gm.tagline}；学完做 3 题当堂检测`, minutes: 6, target: 1, href: `/grammar/${gm.id}`, priority: 5 },
  ];
  const ins = db.prepare('INSERT INTO plan_tasks(user_id,date,kind,title,subtitle,minutes,target_count,href,done,source,created_at) VALUES(?,?,?,?,?,?,?,?,0,?,?)');
  const nowIso = new Date().toISOString();
  for (const r of rows) ins.run(uid, date, r.kind, r.title, r.subtitle, r.minutes, r.target, r.href, 'adaptive', nowIso);
}

export function ensurePlan(uid, prefs, force = false) {
  const today = todayStr();
  if (force) db.prepare('DELETE FROM plan_tasks WHERE user_id=? AND date>=?').run(uid, today);
  for (let i = 0; i < 7; i += 1) createPlanDay(uid, shiftDate(today, i), prefs, i === 0);
}

function reconcileToday(uid) {
  const today = todayStr();
  const daily = getDaily(uid, today);
  const tasks = db.prepare('SELECT * FROM plan_tasks WHERE user_id=? AND date=?').all(uid, today);
  for (const t of tasks) {
    let done = t.done;
    if (!done) {
      if (t.kind === 'review' && t.target_count > 0 && (daily.words_review || 0) >= t.target_count) done = 1;
      else if (t.kind === 'new' && t.target_count > 0 && (daily.words_new || 0) >= t.target_count) done = 1;
      else if (t.kind === 'reading' && (daily.readings || 0) >= 1) done = 1;
      else if (t.kind === 'sentence' && (daily.sentences || 0) >= t.target_count) done = 1;
      else if (t.kind === 'grammar' && (daily.grammar || 0) >= 1) done = 1;
    }
    if (done && !t.done) db.prepare('UPDATE plan_tasks SET done=1, completed_at=? WHERE id=?').run(new Date().toISOString(), t.id);
  }
}

export function getPlan(uid) {
  const prefs = getUserPrefs(uid);
  const today = todayStr();
  ensurePlan(uid, prefs);
  reconcileToday(uid);
  const todayTasks = db.prepare('SELECT * FROM plan_tasks WHERE user_id=? AND date=? ORDER BY priority ASC, id ASC').all(uid, today);
  const days = [];
  let totalTasks = 0; let doneTasks = 0; let totalMinutes = 0;
  for (let i = 0; i < 7; i += 1) {
    const date = shiftDate(today, i);
    const tasks = db.prepare('SELECT * FROM plan_tasks WHERE user_id=? AND date=? ORDER BY priority ASC, id ASC').all(uid, date).map((t) => ({ ...t, done: !!t.done }));
    totalTasks += tasks.length; doneTasks += tasks.filter((t) => t.done).length;
    if (i > 0) totalMinutes += tasks.reduce((a, t) => a + (t.minutes || 0), 0);
    days.push({ date, week: weekLabel(date), dayNum: Number(date.slice(8, 10)), month: Number(date.slice(5, 7)), isToday: i === 0, tasks, minutes: tasks.reduce((a, t) => a + (t.minutes || 0), 0), done: tasks.filter((t) => t.done).length });
  }
  const overdue = db.prepare('SELECT COUNT(*) c FROM plan_tasks WHERE user_id=? AND date<? AND date>=? AND done=0').get(uid, today, shiftDate(today, -7)).c;
  return {
    today, days, todayTasks: todayTasks.map((t) => ({ ...t, done: !!t.done })),
    summary: {
      todayDone: todayTasks.filter((t) => t.done).length, todayTotal: todayTasks.length,
      weekDone: doneTasks, weekTotal: totalTasks, remainingMinutes: days.slice(1).reduce((a, d) => a + d.tasks.reduce((x, t) => x + (t.done ? 0 : t.minutes || 0), 0), 0) + todayTasks.filter((t) => !t.done).reduce((a, t) => a + (t.minutes || 0), 0),
      overdue, projectedWeekMinutes: totalMinutes + todayTasks.reduce((a, t) => a + (t.minutes || 0), 0),
    },
  };
}
export function togglePlanTask(uid, id, done) {
  const row = db.prepare('SELECT * FROM plan_tasks WHERE id=? AND user_id=?').get(id, uid);
  if (!row) { const e = new Error('任务不存在'); e.status = 404; throw e; }
  db.prepare('UPDATE plan_tasks SET done=?, completed_at=? WHERE id=?').run(done ? 1 : 0, done ? new Date().toISOString() : null, id);
  if (done) { bumpDaily(uid, { xp: 3 }); logActivity(uid, { kind: 'plan', ref: row.kind, correct: true }); }
  return db.prepare('SELECT * FROM plan_tasks WHERE id=?').get(id);
}

/* ============================== 统计、画像与推荐 ============================== */
export function getDailySeries(uid, days = 14) {
  const today = todayStr();
  const start = shiftDate(today, -(days - 1));
  const rows = db.prepare('SELECT * FROM daily WHERE user_id=? AND date>=? ORDER BY date ASC').all(uid, start);
  const map = new Map(rows.map((r) => [r.date, r]));
  const out = [];
  for (let i = 0; i < days; i += 1) {
    const date = shiftDate(start, i);
    const r = map.get(date);
    out.push({ date, label: date.slice(5), xp: r?.xp || 0, wordsNew: r?.words_new || 0, wordsReview: r?.words_review || 0, readings: r?.readings || 0, sentences: r?.sentences || 0, exams: r?.exams || 0, grammar: r?.grammar || 0, listening: r?.listening || 0, speaking: r?.speaking || 0, minutes: r?.minutes || 0, correct: r?.correct || 0, total: r?.total || 0 });
  }
  return out;
}

export function getStats(uid) {
  const prefs = getUserPrefs(uid);
  const daily = getDailySeries(uid, 14);
  const wc = getWordCounts(uid);
  const totalXp = getTotalXp(uid);
  const lv = levelOf(totalXp);
  const streak = getStreakInfo(uid);
  const wordTotals = db.prepare('SELECT COALESCE(SUM(correct),0) c, COALESCE(SUM(total),0) t FROM daily WHERE user_id=?').get(uid);
  const accuracy = wordTotals.t >= 5 ? wordTotals.c / wordTotals.t : null;
  const readingRows = db.prepare('SELECT * FROM reading_attempts WHERE user_id=? ORDER BY id DESC').all(uid);
  const readingAvg = readingRows.length ? readingRows.reduce((a, r) => a + (r.total ? r.score / r.total : 0), 0) / readingRows.length : null;
  const sentenceRows = db.prepare('SELECT * FROM sentence_attempts WHERE user_id=? ORDER BY id DESC').all(uid);
  const sentenceAvg = sentenceRows.length ? sentenceRows.reduce((a, r) => a + (r.accuracy || 0), 0) / sentenceRows.length / 100 : null;
  const sentenceWpm = sentenceRows.length ? sentenceRows.reduce((a, r) => a + (r.wpm || 0), 0) / sentenceRows.length : 0;
  const grammarRows = db.prepare('SELECT * FROM grammar_progress WHERE user_id=?').all(uid);
  const grammarAvg = grammarRows.length ? grammarRows.reduce((a, r) => a + (r.mastery || 0), 0) / grammarRows.length : null;
  const examRows = db.prepare('SELECT * FROM exam_attempts WHERE user_id=? ORDER BY id DESC').all(uid);
  const examAvg = examRows.length ? examRows.reduce((a, r) => a + (r.total ? r.score / r.total : 0), 0) / examRows.length : null;
  const listeningRows = db.prepare('SELECT * FROM listening_attempts WHERE user_id=? ORDER BY id DESC').all(uid);
  const listeningAvg = listeningRows.length ? listeningRows.reduce((a, r) => a + (r.total ? r.score / r.total : 0), 0) / listeningRows.length : null;
  const listeningItemsDone = new Set(listeningRows.map((r) => r.item_id)).size;
  const speakingRows = db.prepare('SELECT * FROM speaking_attempts WHERE user_id=? ORDER BY id DESC').all(uid);
  const speakReadRows = speakingRows.filter((r) => r.kind === 'read');
  const roleplayRows = speakingRows.filter((r) => r.kind === 'roleplay');
  const speakingAvg = speakReadRows.length ? speakReadRows.reduce((a, r) => a + (r.accuracy || 0), 0) / speakReadRows.length / 100 : null;
  const listenSpeakAvg = clamp((listeningAvg ?? 0) * 0.55 + (speakingAvg ?? 0) * 0.45, 0, 1);

  const vocabScore = clamp((wc.mastered + wc.learning * 0.35 + wc.review * 0.65) / Math.max(20, CORE_WORDS.length * 0.75), 0, 1);
  const skills = [
    { key: 'vocab', name: '词汇', value: Math.round(vocabScore * 100), detail: `已掌握 ${wc.mastered} 词` },
    { key: 'reading', name: '阅读', value: Math.round((readingAvg ?? 0) * 100), detail: readingRows.length ? `${readingRows.length} 次练习` : '待测' },
    { key: 'grammar', name: '语法', value: Math.round((grammarAvg ?? 0) * 100), detail: grammarRows.length ? `${grammarRows.length}/${GRAMMAR.modules.length} 个模块` : '待测' },
    { key: 'sentence', name: '句子输出', value: Math.round((sentenceAvg ?? 0) * 100), detail: sentenceRows.length ? `${sentenceRows.length} 次输出` : '待测' },
    { key: 'listen', name: '听说', value: Math.round(listenSpeakAvg * 100), detail: listeningRows.length || speakReadRows.length || roleplayRows.length ? `听力 ${listeningRows.length} · 跟读 ${speakReadRows.length} · 陪练 ${roleplayRows.length}` : '待测' },
    { key: 'speed', name: '速度', value: Math.round(clamp(sentenceWpm / 28, 0, 1) * 100), detail: sentenceRows.length ? `均速 ${Math.round(sentenceWpm)} WPM` : '待测' },
    { key: 'habit', name: '坚持', value: Math.round(clamp(streak.streakDays / 21, 0, 1) * 100), detail: `连续 ${streak.streakDays} 天` },
  ];
  const composite = 0.28 * vocabScore + 0.20 * (readingAvg ?? 0) + 0.12 * (grammarAvg ?? 0) + 0.12 * (sentenceAvg ?? 0) + 0.08 * (examAvg ?? 0) + 0.10 * listenSpeakAvg + 0.04 * clamp(sentenceWpm / 28, 0, 1) + 0.06 * clamp(streak.totalActiveDays / 14, 0, 1);
  let estimated = Math.round(55 + 85 * composite);
  if (!wc.tracked && !readingRows.length && !sentenceRows.length && !grammarRows.length && !examRows.length && !listeningRows.length && !speakingRows.length) estimated = 0;
  const scoreLabel = !estimated ? '完成首次学习后生成' : estimated < 70 ? '基础待夯实' : estimated < 90 ? '稳中有升' : estimated < 105 ? '中档突破期' : estimated < 120 ? '冲刺一本段位' : estimated < 135 ? '高分冲刺段位' : '顶尖水平';

  const weakWords = db.prepare('SELECT * FROM word_memory WHERE user_id=? AND reps>0 ORDER BY lapses DESC, stability ASC LIMIT 8').all(uid)
    .map((r) => ({ ...WORD_MAP.get(r.word_id), progress: serializeMemory(r) })).filter((x) => x.id);
  const recentActivity = db.prepare('SELECT * FROM activity WHERE user_id=? ORDER BY id DESC LIMIT 12').all(uid);
  const readingHistory = readingRows.slice(0, 8).map((r) => ({ id: r.id, readingId: r.reading_id, title: READING_MAP.get(r.reading_id)?.titleZh || r.reading_id, score: r.score, total: r.total, finishedAt: r.finished_at }));
  const examHistory = examRows.slice(0, 5).map((r) => ({ id: r.id, examId: r.exam_id, title: EXAM_MAP.get(r.exam_id)?.title || r.exam_id, score: r.score, total: r.total, createdAt: r.created_at }));
  const grammarProgress = getGrammarList(uid).map((m) => ({ ...m, mastery: round(m.mastery) }));

  const result = {
    level: lv.level, xp: totalXp, nextLevelXp: lv.nextLevelXp, todayXp: getDaily(uid).xp || 0, streakDays: streak.streakDays, bestStreak: streak.bestStreak, weeklyActive: streak.weeklyActive, totalActiveDays: streak.totalActiveDays,
    daysLeft: daysLeftOf(prefs.exam_date), examDate: prefs.exam_date, targetScore: Number(prefs.target_score) || 120,
    words: { ...wc, totalBank: WORD_MAP.size, avgRetention: round(wc.avgRetention), dueNow: wc.due },
    accuracy: accuracy === null ? null : round(accuracy), estimated, scoreLabel, skills,
    daily, weakWords, recentActivity, readingHistory, examHistory, grammarProgress,
    listeningStats: { attempts: listeningRows.length, itemsDone: listeningItemsDone, totalItems: LISTENING.length, avgAccuracy: listeningAvg === null ? null : round(listeningAvg) },
    speakingStats: { readAttempts: speakReadRows.length, roleplayAttempts: roleplayRows.length, totalAttempts: speakingRows.length, sentencesTried: new Set(speakReadRows.map((r) => r.ref_id)).size, totalSentences: SPEAKING.length, avgAccuracy: speakingAvg === null ? null : round(speakingAvg), bestAccuracy: speakReadRows.length ? Math.max(...speakReadRows.map((r) => r.accuracy || 0)) : null },
    totals: { readingAttempts: readingRows.length, sentenceAttempts: sentenceRows.length, grammarAttempts: grammarRows.length, examAttempts: examRows.length, listeningAttempts: listeningRows.length, speakingAttempts: speakingRows.length, roleplayAttempts: roleplayRows.length, plannedSessions: 0 },
    achievements: getAchievements(uid, { wc, daily, streak, readingRows, sentenceRows, grammarRows, examRows }),
  };
  result.recommendations = getRecommendations(uid, result);
  return result;
}

export function getAchievements(uid, ctx) {
  const { wc, daily, streak, readingRows, sentenceRows, grammarRows, examRows } = ctx;
  const totalNew = db.prepare('SELECT COALESCE(SUM(words_new),0) s FROM daily WHERE user_id=?').get(uid).s || 0;
  const totalReview = db.prepare('SELECT COALESCE(SUM(words_review),0) s FROM daily WHERE user_id=?').get(uid).s || 0;
  const list = [
    { id: 'first', title: '初次启程', desc: '完成第一次学习动作', unlocked: daily.some((d) => d.xp > 0) },
    { id: 'words20', title: '图景猎手', desc: '累计学习 20 个新词', unlocked: totalNew >= 20 },
    { id: 'review20', title: '复习守约', desc: '累计完成 20 次间隔复习', unlocked: totalReview >= 20 },
    { id: 'memory10', title: '记忆生根', desc: '掌握 10 个单词（稳定性 ≥ 14 天）', unlocked: wc.mastered >= 10 },
    { id: 'read3', title: '精读达人', desc: '完成 3 篇精读检测', unlocked: readingRows.length >= 3 },
    { id: 'speak10', title: '句子工匠', desc: '完成 10 次句子输出', unlocked: sentenceRows.length >= 10 },
    { id: 'grammar', title: '语法通关', desc: '任一语法模块掌握度 ≥ 85%', unlocked: grammarRows.some((g) => (g.mastery || 0) >= 0.85) },
    { id: 'exam', title: '模考勇士', desc: '完成 1 套微模考', unlocked: examRows.length >= 1 },
    { id: 'streak7', title: '七日之约', desc: '连续学习 7 天', unlocked: streak.streakDays >= 7 },
    { id: 'xp300', title: '百日新芽', desc: '累计获得 300 XP', unlocked: getTotalXp(uid) >= 300 },
  ];
  return list;
}

export function getRecommendations(uid, stats) {
  const recs = [];
  const due = stats.words.dueNow;
  if (due > 0) recs.push({ tone: 'amber', title: `先清掉 ${due} 个到期词`, desc: '这些词的记忆保持率已低于 90%，现在复习最省时间；拖到明天，稳定性会继续下降。', href: '/study?mode=review', cta: '去复习' });
  else if (stats.words.tracked === 0) recs.push({ tone: 'green', title: '从 10 个图景词开始', desc: '先看图景、读谐音/词根/故事，再点“认识/模糊/忘记”，系统会自动安排下一次复习。', href: '/study?mode=new', cta: '开始背词' });
  else recs.push({ tone: 'green', title: '今日到期已清空，可以加一点新词', desc: '记忆负荷较低时适当加 2–4 个新词，稳定性增长最快。', href: '/study?mode=new', cta: '学新词' });

  const gp = [...stats.grammarProgress].sort((a, b) => (a.attempts ? a.mastery : -1) - (b.attempts ? b.mastery : -1));
  const weakG = gp.find((g) => g.attempts > 0 && g.mastery < 0.8) || gp.find((g) => !g.attempts);
  if (weakG) recs.push({ tone: 'violet', title: `语法补一处：${weakG.title}`, desc: weakG.attempts ? `当前掌握度 ${Math.round(weakG.mastery * 100)}%，用“规则 + 3 题检测”补上这一块。` : `还没检测过这个模块，先读规则再做 3 题，找到盲区。`, href: `/grammar/${weakG.id}`, cta: '去学习' });

  const readingBest = stats.daily.slice(-7).reduce((a, d) => a + d.readings, 0);
  if (stats.readingHistory.length === 0) recs.push({ tone: 'blue', title: '做一次精读，打通输入', desc: '推荐《大脑为什么会遗忘，又该如何记住》：一篇说明文，同时讲清间隔复习的原理。', href: '/reading/brain-forgets', cta: '开始精读' });
  else if (readingBest < 2) recs.push({ tone: 'blue', title: '本周精读还差一点', desc: '精读时先看段落作用，再点词查义；读后 5 题检测能暴露“看懂但选错”的陷阱。', href: '/reading', cta: '挑一篇' });

  if (stats.totals.sentenceAttempts === 0) recs.push({ tone: 'orange', title: '试一次句子工坊', desc: '从“拼图模式”开始，把句子拆成词块再拼回去；再挑战“中译英”，解决看得懂但写不出。', href: '/sentences', cta: '去练句子' });
  else if (stats.totals.sentenceAttempts < 10) recs.push({ tone: 'orange', title: '句子输出再练 3 句', desc: '每天 3 句主动输出，重点是“凭记忆写出来”，不是照着抄；写完看准确率和语序提示。', href: '/sentences', cta: '继续练习' });

  return recs.slice(0, 4);
}

/* ============================== 记忆实验室 ============================== */
export function getMemoryLab(uid) {
  const now = Date.now();
  const rows = getMemoryRows(uid);
  const wc = getWordCounts(uid);
  const tracked = rows.filter((r) => r.reps > 0);
  const avgStability = tracked.length ? tracked.reduce((a, r) => a + (r.stability || 0), 0) / tracked.length : 1.5;
  const avgDifficulty = tracked.length ? tracked.reduce((a, r) => a + (r.difficulty || 5), 0) / tracked.length : 5;
  const avgRetention = wc.avgRetention;

  const days = Array.from({ length: 31 }, (_, i) => i);
  // 新词（S=1.5 天）的两条基础曲线：艾宾浩斯指数 vs FSRS 幂律
  const S0 = 1.5;
  // 按 90% 保持率复习的锯齿曲线：每次到期复习，稳定性 ×1.35
  const reviewed = []; let S = S0; let lastReview = 0; let nextReview = S; let curS = S0;
  for (const t of days) {
    if (t >= nextReview && t > 0) {
      lastReview = t; curS = curS * 1.35; nextReview = t + curS;
      reviewed.push({ t, r: 100 });
    } else {
      reviewed.push({ t, r: Math.round(retrievability(curS, t - lastReview) * 100) });
    }
  }
  const curves = days.map((t) => ({
    t, day: `${t}天`,
    ebbinghaus: Math.round(ebbinghaus(S0, t) * 100),
    fsrs: Math.round(retrievability(S0, t) * 100),
    reviewed: reviewed.find((x) => x.t === t)?.r ?? 0,
    average: Math.round(retrievability(avgStability, t) * 100),
  }));

  const trackedView = tracked.map((r) => ({ ...WORD_MAP.get(r.word_id), progress: serializeMemory(r, now), lapses: r.lapses || 0 })).filter((x) => x.id)
    .sort((a, b) => a.progress.retrievability - b.progress.retrievability);

  const hourRows = db.prepare('SELECT hour, COUNT(*) c, SUM(correct) ok, AVG(duration_ms) avg_ms FROM activity WHERE user_id=? AND kind IN (\'word\',\'reading\',\'sentence\',\'grammar\',\'exam\') GROUP BY hour').all(uid);
  const hours = Array.from({ length: 24 }, (_, h) => { const r = hourRows.find((x) => x.hour === h); return { hour: h, label: `${h}时`, count: r?.c || 0, correct: r?.ok || 0, accuracy: r?.c ? Math.round((r.ok / r.c) * 100) : 0 }; });
  const eligible = hours.filter((h) => h.count >= 2).sort((a, b) => b.correct - a.correct || b.count - a.count);
  const best = eligible[0] || [...hours].sort((a, b) => b.count - a.count)[0];
  const bestHour = best && best.count > 0 ? `${best.hour}:00–${best.hour + 1}:00` : null;
  const avgMsRow = db.prepare('SELECT AVG(duration_ms) a, COUNT(*) c FROM activity WHERE user_id=? AND kind=\'word\' AND duration_ms>0').get(uid);
  const avgResponseMs = avgMsRow?.c ? Math.round(avgMsRow.a) : 0;
  const lapses = tracked.filter((r) => (r.lapses || 0) > 0).length;

  return {
    summary: {
      tracked: wc.tracked, mastered: wc.mastered, learning: wc.learning, review: wc.review, dueNow: wc.due, lapses,
      avgStability: round(avgStability, 1), avgDifficulty: round(avgDifficulty, 1), avgRetention: round(avgRetention, 3),
      bestHour, avgResponseMs, totalReviews: tracked.reduce((a, r) => a + (r.reps || 0), 0),
    },
    curves, forecast: forecastDue(uid, 7), hours, words: trackedView.slice(0, 80),
    algorithm: {
      name: 'FSRS 风格间隔模型（本地实现）', retention: '90%', decay: '-0.5', factor: '19/81',
      formula: 'R(t) = (1 + 19/81 · t/S)^(-0.5)',
      description: '每个词记录难度 D、稳定性 S 与可提取性 R。当 R 接近 90% 时安排复习；回忆成功则 S 增长，遗忘则 S 回落、D 上升。相比传统艾宾浩斯指数曲线，幂律曲线在后期下降更慢，更接近真实记忆表现。',
    },
  };
}

/* ============================== 百日作战 ============================== */
export function getCampaign(uid) {
  const stats = getStats(uid);
  const prefs = getUserPrefs(uid);
  const daily = getDaily(uid);
  const daysLeft = daysLeftOf(prefs.exam_date);
  const stage = daysLeft > 60 ? 1 : daysLeft > 25 ? 2 : 3;
  const readingCount = stats.totals.readingAttempts;
  const phases = [
    {
      id: 'foundation', name: '词汇筑基营', en: 'FOUNDATION', range: '第 1–30 天', desc: '用图景 + 记忆法把高频词变“有画面”，同时建立每天复习的节律。',
      metrics: [
        { label: '掌握单词', value: stats.words.mastered, target: 20, unit: '词' },
        { label: '累计新词', value: db.prepare('SELECT COALESCE(SUM(words_new),0) s FROM daily WHERE user_id=?').get(uid).s || 0, target: 60, unit: '词' },
        { label: '精读文章', value: readingCount, target: 2, unit: '篇' },
      ],
      boss: '10 词图景速认：任选 10 个精讲词，看图说出核心义', badge: '基础通关', unlocked: stats.words.mastered >= 10 || readingCount >= 1,
    },
    {
      id: 'reading', name: '阅读爆破营', en: 'READING', range: '第 31–70 天', desc: '用精读 + 句子工坊把“认得”变成“读得懂、写得出”，攻克阅读与七选五。',
      metrics: [
        { label: '掌握单词', value: stats.words.mastered, target: 40, unit: '词' },
        { label: '句子输出', value: stats.totals.sentenceAttempts, target: 15, unit: '次' },
        { label: '精读文章', value: readingCount, target: 4, unit: '篇' },
        { label: '语法模块', value: stats.grammarProgress.filter((g) => g.attempts > 0).length, target: 5, unit: '个' },
      ],
      boss: '完成「阅读专项卷」微模考，得分 ≥ 24 / 30', badge: '阅读突破', unlocked: readingCount >= 3 && stats.totals.sentenceAttempts >= 10,
    },
    {
      id: 'sprint', name: '输出冲刺营', en: 'SPRINT', range: '第 71–100 天', desc: '输出驱动：限时微模考 + 高频复习 + 错题回炉，把稳定性转化为分数。',
      metrics: [
        { label: '掌握单词', value: stats.words.mastered, target: 50, unit: '词' },
        { label: '微模考', value: stats.totals.examAttempts, target: 3, unit: '套' },
        { label: '平均保持率', value: Math.round(stats.words.avgRetention * 100), target: 90, unit: '%' },
      ],
      boss: '完成「冲刺综合卷」，得分 ≥ 24 / 30，并清空当日到期词', badge: '冲刺通关', unlocked: stats.totals.examAttempts >= 2 && stats.words.avgRetention >= 0.85,
    },
  ].map((p) => ({
    ...p, metrics: p.metrics.map((m) => ({ ...m, progress: Math.min(1, m.target ? m.value / m.target : 0) })),
    progress: Math.round(100 * p.metrics.reduce((a, m) => a + Math.min(1, m.target ? m.value / m.target : 0), 0) / p.metrics.length),
    active: p.id === (stage === 1 ? 'foundation' : stage === 2 ? 'reading' : 'sprint'),
  }));
  const totalProgress = Math.round(phases.reduce((a, p) => a + p.progress, 0) / phases.length);
  return { day: Math.max(1, 100 - daysLeft), daysLeft, stage, phases, totalProgress, activeToday: daily.xp > 0, stats: { mastered: stats.words.mastered, estimated: stats.estimated, scoreLabel: stats.scoreLabel } };
}

/* ============================== 导出 ============================== */
export function exportUserData(uid) {
  const user = db.prepare('SELECT id, username, display_name, created_at FROM users WHERE id=?').get(uid);
  return {
    exportedAt: new Date().toISOString(), app: 'gaokao-100-english', version: 1,
    user: { username: user?.username, displayName: user?.display_name },
    prefs: getUserPrefs(uid),
    daily: db.prepare('SELECT * FROM daily WHERE user_id=? ORDER BY date').all(uid),
    activity: db.prepare('SELECT * FROM activity WHERE user_id=? ORDER BY id').all(uid),
    wordMemory: getMemoryRows(uid),
    readingAttempts: db.prepare('SELECT * FROM reading_attempts WHERE user_id=? ORDER BY id').all(uid),
    sentenceAttempts: db.prepare('SELECT * FROM sentence_attempts WHERE user_id=? ORDER BY id').all(uid),
    grammarProgress: db.prepare('SELECT * FROM grammar_progress WHERE user_id=?').all(uid),
    examAttempts: db.prepare('SELECT * FROM exam_attempts WHERE user_id=? ORDER BY id').all(uid),
    listeningAttempts: db.prepare('SELECT * FROM listening_attempts WHERE user_id=? ORDER BY id').all(uid),
    speakingAttempts: db.prepare('SELECT * FROM speaking_attempts WHERE user_id=? ORDER BY id').all(uid),
    pet: db.prepare('SELECT * FROM pet WHERE user_id=?').get(uid) || null,
    focusSessions: db.prepare('SELECT * FROM focus_sessions WHERE user_id=? ORDER BY id').all(uid),
    gameMistakes: db.prepare('SELECT * FROM game_mistakes WHERE user_id=? ORDER BY count DESC, last_at DESC').all(uid),
    planTasks: db.prepare('SELECT * FROM plan_tasks WHERE user_id=? ORDER BY date, priority').all(uid),
  };
}
