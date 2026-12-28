// 服务端入口：本地多用户鉴权 + 英语学习引擎 API + 前端静态资源托管
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  db, ROOT, CORE_WORDS, CORE_MAP, WORD_MAP, PRIORITY_IDS, READINGS, READING_MAP, GRAMMAR, SENTENCES, EXAMS, EXAM_MAP,
  initDefaultUser, createUser, verifyUser, getUserById, publicUser, createToken, getUserIdByToken, deleteToken, changePassword,
  getUserPrefs, setUserPref, lookupWord, resetUserData, DEFAULT_USER, DATA_DIR, getSetting, setSetting, LISTENING, SPEAKING,
} from './db.js';
import {
  getToday, getStats, getMemoryLab, getPlan, togglePlanTask, getCampaign, buildQueue, studyWord, getMemoryRow, serializeMemory, previewRatings,
  getReadingList, getReading, submitReading, getSentenceList, submitSentence, getGrammarList, getGrammarDetail, submitGrammar,
  getExamList, publicExam, submitExam, exportUserData, ensurePlan, todayStr, logActivity,
  getListeningList, getListeningDetail, submitListening, getSpeakingList, submitSpeakingRead, completeRoleplay,
} from './engine.js';
import { decryptLicense, evaluateLicensePayload, formatCnDate, activationMessage, licenseRequiredPayload, LICENSE_CONTACT, LICENSE_REQUIRED_MESSAGE, LICENSE_PLAN } from './license.js';
import { getLicenseStatus, publicLicenseStatus } from './licenseService.js';
import {
  llmChat, llmJson, llmStream, testConnection, testConnectionWithKey, systemAssistant, CONVERSATION_SCENARIOS,
  promptConversation, promptConversationFeedback, promptExplainQuestion, promptExplainSentence, promptExplainWord, promptReportAdvice, promptSpeakCoach,
} from './ai.js';
import { getGamesOverview, getGameWordPack, recordGame, getFarmState, putFarmState, GAME_META } from './games.js';

initDefaultUser();
const app = express();
app.use(express.json({ limit: '2mb' }));

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  console.error('[api error]', req.method, req.path, e.message);
  if (!res.headersSent) res.status(e.status && e.status >= 400 && e.status < 600 ? e.status : 500).json({ error: e.message || '服务器内部错误' });
});

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); } }
  }
  return out;
}
const setAuthCookie = (res, token) => res.setHeader('Set-Cookie', `eng_token=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 86400}`);
const clearAuthCookie = (res) => res.setHeader('Set-Cookie', 'eng_token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
const AUTH_FREE = new Set(['/api/health', '/api/auth/login', '/api/auth/register', '/api/auth/me', '/api/auth/logout']);

app.use((req, res, next) => {
  if (!req.path.startsWith('/api/') || AUTH_FREE.has(req.path)) return next();
  const token = parseCookies(req).eng_token;
  const uid = getUserIdByToken(token);
  const user = uid ? getUserById(uid) : null;
  if (!user) return res.status(401).json({ error: '未登录或登录已过期' });
  req.user = user; req.uid = user.id; req.token = token;
  next();
});

// 系统注册码门禁：未授权 / 已过期时，AI 功能统一返回 403 LICENSE_REQUIRED（基础学习与游戏不受影响）
function requireLicense(req, res, next) {
  const st = getLicenseStatus();
  if (st.active) return next();
  return res.status(403).json(licenseRequiredPayload(publicLicenseStatus(st)));
}
app.use('/api/ai', requireLicense);

/* ---------------- 基础与鉴权 ---------------- */
app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString(), words: WORD_MAP.size, coreWords: CORE_WORDS.length, readings: READINGS.length, sentences: SENTENCES.length, grammar: GRAMMAR.modules?.length || 0, exams: EXAMS.length, listening: LISTENING.length, speaking: SPEAKING.length }));

app.post('/api/auth/register', wrap(async (req, res) => {
  const { username, password, displayName } = req.body || {};
  try {
    const user = createUser({ username, password, displayName: displayName || username });
    const token = createToken(user.id); setAuthCookie(res, token);
    res.json({ user: publicUser(user) });
  } catch (e) { res.status(400).json({ error: e.message }); }
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  const row = verifyUser(username, password);
  if (!row) return res.status(400).json({ error: '用户名或密码不正确' });
  const token = createToken(row.id); setAuthCookie(res, token);
  res.json({ user: publicUser(getUserById(row.id)) });
}));
app.post('/api/auth/logout', wrap(async (req, res) => {
  const token = parseCookies(req).eng_token; if (token) deleteToken(token);
  clearAuthCookie(res); res.json({ ok: true });
}));
app.get('/api/auth/me', wrap(async (req, res) => {
  const token = parseCookies(req).eng_token; const uid = getUserIdByToken(token); const user = uid ? getUserById(uid) : null;
  res.json({ user: publicUser(user), defaultAccount: user ? null : { username: DEFAULT_USER.username, password: DEFAULT_USER.password } });
}));
app.post('/api/account/password', wrap(async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  try { changePassword(req.uid, oldPassword, newPassword); clearAuthCookie(res); res.json({ ok: true, relogin: true }); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));

/* ---------------- 设置与数据 ---------------- */
function publicSettings(req) {
  const p = getUserPrefs(req.uid);
  return { username: req.user.username, displayName: req.user.displayName, ...p, daily_minutes: Number(p.daily_minutes), target_score: Number(p.target_score), new_per_day: Number(p.new_per_day), wordCount: WORD_MAP.size, coreCount: CORE_WORDS.length, llm_model: 'deepseek-chat', license: publicLicenseStatus(getLicenseStatus()) };
}
app.get('/api/settings', wrap(async (req, res) => res.json(publicSettings(req))));
app.put('/api/settings', wrap(async (req, res) => {
  const b = req.body || {};
  const next = {};
  if (b.user_name !== undefined) { const s = String(b.user_name).trim(); if (!s || s.length > 20) return res.status(400).json({ error: '称呼需为 1–20 个字符' }); next.user_name = s; }
  if (b.exam_date !== undefined) {
    const s = String(b.exam_date).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(new Date(`${s}T12:00:00`).getTime())) return res.status(400).json({ error: '高考日期格式应为 YYYY-MM-DD' });
    next.exam_date = s;
  }
  if (b.daily_minutes !== undefined) { const n = Number(b.daily_minutes); if (!Number.isFinite(n) || n < 10 || n > 120) return res.status(400).json({ error: '每日时长应在 10–120 分钟之间' }); next.daily_minutes = String(Math.round(n)); }
  if (b.target_score !== undefined) { const n = Number(b.target_score); if (!Number.isFinite(n) || n < 60 || n > 150) return res.status(400).json({ error: '目标分数应在 60–150 之间' }); next.target_score = String(Math.round(n)); }
  if (b.new_per_day !== undefined) { const n = Number(b.new_per_day); if (!Number.isFinite(n) || n < 4 || n > 20) return res.status(400).json({ error: '每日新词应在 4–20 之间' }); next.new_per_day = String(Math.round(n)); }
  for (const [k, v] of Object.entries(next)) setUserPref(req.uid, k, v);
  if (Object.keys(next).length) db.prepare('DELETE FROM plan_tasks WHERE user_id=? AND date>=?').run(req.uid, todayStr());
  res.json(publicSettings(req));
}));
app.post('/api/reset', wrap(async (req, res) => {
  resetUserData(req.uid);
  res.json({ ok: true });
}));
app.get('/api/export', wrap(async (req, res) => {
  const data = exportUserData(req.uid);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="english-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(data, null, 2));
}));

/* ---------------- 词典与词库 ---------------- */
function guessAffixHint(w) {
  const prefix = [
    ['un', '不、相反'], ['re', '再、回'], ['dis', '分开、否定'], ['im', '不、向内'], ['in', '不、向内'], ['pre', '在……之前'], ['post', '在……之后'],
    ['inter', '在……之间、相互'], ['trans', '跨越、改变'], ['sub', '在下面、次'], ['super', '超级、超过'], ['over', '越过、过度'], ['under', '在下面、不足'],
    ['mis', '错误地'], ['non', '非'], ['anti', '反对'], ['auto', '自己'], ['co', '共同'], ['con', '共同、完全'], ['com', '共同、完全'], ['de', '向下、去除'],
    ['ex', '向外、前任'], ['en', '使……'], ['em', '使……'], ['pro', '向前、支持'], ['tele', '远'], ['micro', '微小'], ['multi', '多'], ['semi', '半'], ['bi', '两、双'],
  ];
  const suffix = [
    ['tion', '常构成名词，表示动作/状态'], ['sion', '常构成名词，表示动作/状态'], ['ment', '常构成名词，表示行为/结果'], ['ness', '常构成名词，表示性质/状态'],
    ['able', '形容词后缀，“能……的”'], ['ible', '形容词后缀，“能……的”'], ['ful', '形容词后缀，“充满……的”'], ['less', '形容词后缀，“没有……的”'],
    ['ly', '常构成副词，“以……方式”'], ['ist', '名词后缀，“……的人”'], ['ism', '名词后缀，“……主义/现象”'], ['ive', '形容词后缀，“有……性质的”'],
    ['ous', '形容词后缀，“多……的”'], ['ity', '名词后缀，“性质/状态”'], ['ize', '动词后缀，“使……”'], ['ise', '动词后缀，“使……”'], ['ing', '动名词/现在分词'], ['ed', '过去式/过去分词'],
  ];
  const p = prefix.find(([a]) => w.startsWith(a) && w.length > a.length + 3);
  const s = suffix.find(([a]) => w.endsWith(a) && w.length > a.length + 2);
  const parts = [];
  if (p) parts.push(`前缀 ${p[0]}- 表示“${p[1]}”`);
  if (s) parts.push(`后缀 -${s[0]} ${s[1]}`);
  return parts.length ? `${parts.join('；')}。结合核心义和语境记，不要死背字母顺序。` : '把单词放进例句和画面里记：先抓住核心义，再想一个和自己有关的场景。';
}
function fallbackFor(word) {
  const firstZh = String(word.zh || '').split(/[；;，,（(]/)[0].trim() || word.zh;
  return {
    homophone: '',
    root: guessAffixHint(word.w),
    story: `把 “${word.w}” 和“${firstZh}”绑成一个小画面：想象你在日记里写下它，并读出声来。`,
    image: `先记住核心义“${firstZh}”，再在阅读和句子中反复遇见它。`,
  };
}
function wordDetailFor(word) {
  if (word.isCore) return word;
  return { ...word, fallback: fallbackFor(word) };
}

app.get('/api/dictionary/:word', wrap(async (req, res) => {
  const hit = lookupWord(req.params.word);
  if (!hit) return res.status(404).json({ error: '词库中暂未收录该词' });
  res.json(wordDetailFor(hit));
}));

app.get('/api/words', wrap(async (req, res) => {
  const { q = '', status = 'all', tag = '', scope = 'all', sort = 'default', limit = '60', offset = '0' } = req.query;
  const now = Date.now();
  const memRows = db.prepare('SELECT * FROM word_memory WHERE user_id=?').all(req.uid);
  const memMap = new Map(memRows.map((r) => [r.word_id, r]));
  const coreIds = new Set(CORE_WORDS.map((w) => w.id));
  const priorityIndex = new Map(PRIORITY_IDS.map((id, i) => [id, i]));
  let list = [];
  if (scope !== 'core') {
    for (const id of PRIORITY_IDS) { const w = WORD_MAP.get(id); if (w) list.push(wordDetailFor(w)); }
    const bank = [...WORD_MAP.values()].filter((w) => !coreIds.has(w.id) && !priorityIndex.has(w.id)).sort((a, b) => a.w.localeCompare(b.w));
    for (const w of bank) list.push(wordDetailFor(w));
  }
  // 精讲词始终排在最前（与“全部”筛选时也保持精讲优先）
  if (scope !== 'bank') list = [...CORE_WORDS.map((w) => ({ ...w, isCore: true })), ...list];
  const decorate = (w) => {
    const row = memMap.get(w.id);
    const state = row ? (row.state || 'learning') : 'new';
    const due = row?.due_at ? new Date(row.due_at).getTime() <= now : false;
    return { id: w.id, w: w.w, phonetic: w.phonetic, pos: w.pos, zh: w.zh, core: w.core || '', tags: w.tags || [], scene: w.scene || '', palette: w.palette || [], caption: w.caption || '', isCore: !!w.isCore || coreIds.has(w.id), memory: row ? serializeMemory(row, now) : null, state, due, retrievability: row ? serializeMemory(row, now).retrievability : null };
  };
  let items = list.map(decorate);
  const counts = { all: items.length, core: items.filter((i) => i.isCore).length, new: items.filter((i) => i.state === 'new').length, due: items.filter((i) => i.due).length, learning: items.filter((i) => i.state === 'learning').length, review: items.filter((i) => i.state === 'review').length, mastered: items.filter((i) => i.state === 'mastered').length };
  const ql = String(q).trim().toLowerCase();
  if (ql) items = items.filter((i) => i.w.toLowerCase().includes(ql) || i.zh.toLowerCase().includes(ql));
  if (scope === 'core') items = items.filter((i) => i.isCore);
  if (tag) items = items.filter((i) => i.tags.includes(String(tag)));
  if (status === 'new') items = items.filter((i) => i.state === 'new');
  else if (status === 'due') items = items.filter((i) => i.due);
  else if (status === 'learning') items = items.filter((i) => i.state === 'learning');
  else if (status === 'review') items = items.filter((i) => i.state === 'review');
  else if (status === 'mastered') items = items.filter((i) => i.state === 'mastered');
  if (sort === 'alpha') items.sort((a, b) => a.w.localeCompare(b.w));
  else if (sort === 'weak') items.sort((a, b) => (a.retrievability ?? 9) - (b.retrievability ?? 9));
  const total = items.length;
  const off = Math.max(0, Number(offset) || 0); const lim = Math.min(200, Math.max(1, Number(limit) || 60));
  const tags = [...new Set(CORE_WORDS.flatMap((w) => w.tags || []))];
  res.json({ total, items: items.slice(off, off + lim), counts, tags, bankTotal: WORD_MAP.size });
}));

app.get('/api/words/:id', wrap(async (req, res) => {
  const id = String(req.params.id || '').toLowerCase();
  const word = CORE_MAP.get(id) || WORD_MAP.get(id);
  if (!word) return res.status(404).json({ error: '单词不存在' });
  const row = getMemoryRow(req.uid, id);
  res.json({
    word: wordDetailFor(word), isCore: CORE_MAP.has(id), memory: row ? serializeMemory(row) : null,
    preview: previewRatings(row), coreTotal: CORE_WORDS.length,
  });
}));

/* ---------------- 背词 / 今日 / 统计 ---------------- */
app.get('/api/study/queue', wrap(async (req, res) => {
  const prefs = getUserPrefs(req.uid);
  const mode = String(req.query.mode || 'mixed'); const limit = Number(req.query.limit) || 20;
  res.json(buildQueue(req.uid, prefs, { mode, limit }));
}));
app.post('/api/words/:id/review', wrap(async (req, res) => {
  const { rating, responseMs = 0 } = req.body || {};
  if (![1, 2, 3, 4].includes(Number(rating))) return res.status(400).json({ error: '评分应为 1–4' });
  res.json(studyWord(req.uid, String(req.params.id || '').toLowerCase(), { rating: Number(rating), responseMs: Number(responseMs) || 0 }));
}));
app.get('/api/today', wrap(async (req, res) => { res.json(getToday(req.uid)); }));
app.get('/api/stats', wrap(async (req, res) => { res.json(getStats(req.uid)); }));
app.get('/api/memory', wrap(async (req, res) => { res.json(getMemoryLab(req.uid)); }));
app.get('/api/campaign', wrap(async (req, res) => { res.json(getCampaign(req.uid)); }));

/* ---------------- 学习计划 ---------------- */
app.get('/api/plan', wrap(async (req, res) => { res.json(getPlan(req.uid)); }));
app.post('/api/plan/regenerate', wrap(async (req, res) => {
  ensurePlan(req.uid, getUserPrefs(req.uid), true);
  res.json(getPlan(req.uid));
}));
app.put('/api/plan/tasks/:id', wrap(async (req, res) => {
  const id = Number(req.params.id); if (!Number.isFinite(id)) return res.status(400).json({ error: '任务 ID 不合法' });
  res.json(togglePlanTask(req.uid, id, !!req.body?.done));
}));

/* ---------------- 精读 ---------------- */
app.get('/api/readings', wrap(async (req, res) => { res.json({ readings: getReadingList(req.uid), total: READINGS.length }); }));
app.get('/api/readings/:id', wrap(async (req, res) => { res.json(getReading(req.uid, req.params.id)); }));
app.post('/api/readings/:id/submit', wrap(async (req, res) => {
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  res.json(submitReading(req.uid, req.params.id, { answers, durationMs: Number(req.body?.durationMs) || 0 }));
}));

/* ---------------- 句子工坊 ---------------- */
app.get('/api/sentences', wrap(async (req, res) => { res.json(getSentenceList(req.uid)); }));
app.post('/api/sentences/:id/attempt', wrap(async (req, res) => {
  const b = req.body || {};
  res.json(submitSentence(req.uid, req.params.id, { mode: b.mode, accuracy: b.accuracy, wpm: b.wpm, durationMs: b.durationMs }));
}));

/* ---------------- 语法图谱与题型攻略 ---------------- */
app.get('/api/grammar', wrap(async (req, res) => { res.json({ modules: getGrammarList(req.uid), skills: GRAMMAR.skills || [] }); }));
app.get('/api/grammar/:id', wrap(async (req, res) => { res.json(getGrammarDetail(req.uid, req.params.id)); }));
app.post('/api/grammar/:id/submit', wrap(async (req, res) => {
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  res.json(submitGrammar(req.uid, req.params.id, { answers, durationMs: Number(req.body?.durationMs) || 0 }));
}));

/* ---------------- 微模考 ---------------- */
app.get('/api/exams', wrap(async (req, res) => { res.json({ exams: getExamList(req.uid) }); }));
app.get('/api/exams/:id', wrap(async (req, res) => {
  const exam = EXAM_MAP.get(req.params.id);
  if (!exam) return res.status(404).json({ error: '试卷不存在' });
  res.json(publicExam(exam));
}));
app.post('/api/exams/:id/submit', wrap(async (req, res) => {
  const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  res.json(submitExam(req.uid, req.params.id, { answers, durationMs: Number(req.body?.durationMs) || 0 }));
}));

/* ---------------- 系统注册码授权（全局，单机生效） ---------------- */
app.get('/api/license', wrap(async (req, res) => {
  res.json({ license: publicLicenseStatus(getLicenseStatus()), contact: LICENSE_CONTACT, message: LICENSE_REQUIRED_MESSAGE });
}));
app.post('/api/license/activate', wrap(async (req, res) => {
  const clean = String(req.body?.code || '').replace(/\s+/g, '');
  if (!clean) return res.status(400).json({ error: '请输入注册码' });
  const dec = decryptLicense(clean);
  if (!dec.ok) return res.status(400).json({ error: dec.error });
  const p = dec.payload;
  const ev = evaluateLicensePayload(p);
  if (!ev.valid) {
    const msg = ev.reason === 'expired'
      ? `该注册码已过期（有效期至${formatCnDate(p.e)}），请联系项目作者（乐呵，13520011319、17611186113）获取新的注册码`
      : '注册码内容无效';
    return res.status(400).json({ error: msg });
  }
  // 先测试 DeepSeek 连接，成功后才落库授权（失败不改变原有授权状态）
  let test;
  try {
    test = await testConnectionWithKey(p.k);
  } catch (e) {
    console.error('[license test failed]', e.message);
    return res.status(502).json({ error: `注册码有效（有效期至${formatCnDate(p.e)}），但 DeepSeek 连接验证未通过，请检查网络或 API Key 后重试` });
  }
  setSetting('license_code', clean);
  setSetting('license_exp', p.e);
  setSetting('license_plan', LICENSE_PLAN);
  setSetting('license_activated_at', new Date().toISOString());
  setSetting('llm_provider', 'deepseek');
  setSetting('llm_base_url', 'https://api.deepseek.com');
  setSetting('llm_model', 'deepseek-chat');
  res.json({ ok: true, message: activationMessage(p.e), license: publicLicenseStatus(getLicenseStatus()), test: { ok: true, reply: test.reply, latencyMs: test.latencyMs, model: test.model } });
}));

/* ---------------- AI 助学 ---------------- */
function cleanMessages(input, max = 16, maxChars = 3000) {
  return (Array.isArray(input) ? input : [])
    .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string' && m.content.trim())
    .slice(-max)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, maxChars) }));
}
const cap = (x, n) => String(x ?? '').slice(0, n);

app.post('/api/ai/chat', wrap(async (req, res) => {
  const mode = req.body?.mode === 'conversation' ? 'conversation' : 'assistant';
  const messages = cleanMessages(req.body?.messages, 16);
  if (!messages.length) return res.status(400).json({ error: '消息不能为空' });
  logActivity(req.uid, { kind: 'ai', ref: mode });
  if (mode === 'conversation') {
    const scenario = CONVERSATION_SCENARIOS[req.body?.scenario] ? req.body.scenario : 'free';
    await llmStream(res, promptConversation(messages, scenario), { maxTokens: 520, temperature: 0.75 });
  } else {
    await llmStream(res, [systemAssistant(), ...messages], { maxTokens: 1800, temperature: 0.5 });
  }
}));

app.post('/api/ai/explain', wrap(async (req, res) => {
  const b = req.body || {};
  const kind = String(b.kind || 'question');
  let messages;
  if (kind === 'question') {
    if (!b.question) return res.status(400).json({ error: '缺少题目内容' });
    messages = promptExplainQuestion({
      kind: cap(b.questionKind, 20), kindLabel: cap(b.kindLabel, 30), skill: cap(b.skill, 40), grammar: cap(b.grammar, 60),
      passage: cap(b.passage, 3500), question: cap(b.question, 1500), options: Array.isArray(b.options) ? b.options.slice(0, 7).map((o) => cap(o, 500)) : [],
      answer: typeof b.answer === 'number' ? b.answer : cap(b.answer, 500), userAnswer: typeof b.userAnswer === 'number' ? b.userAnswer : cap(b.userAnswer, 500), explain: cap(b.explain, 1200),
    });
    logActivity(req.uid, { kind: 'ai', ref: 'explain:question' });
    await llmStream(res, messages, { maxTokens: 1900, temperature: 0.4 });
  } else if (kind === 'sentence') {
    if (!b.target && !b.user) return res.status(400).json({ error: '缺少句子内容' });
    messages = promptExplainSentence({ mode: cap(b.mode, 20), modeLabel: cap(b.modeLabel, 30), zh: cap(b.zh, 500), target: cap(b.target, 600), user: cap(b.user, 800), accuracy: Number(b.accuracy) || 0, grammar: cap(b.grammar, 60), tip: cap(b.tip, 300) });
    logActivity(req.uid, { kind: 'ai', ref: 'explain:sentence' });
    await llmStream(res, messages, { maxTokens: 1600, temperature: 0.4 });
  } else if (kind === 'word') {
    const word = String(b.word || '').trim().toLowerCase();
    if (!word) return res.status(400).json({ error: '缺少单词' });
    const data = CORE_MAP.get(word) || WORD_MAP.get(word) || {};
    const m = data.memory || data.fallback || {};
    messages = promptExplainWord({ word: data.w || word, phonetic: data.phonetic || b.phonetic || '', pos: data.pos || b.pos || '', zh: data.zh || b.zh || '', homophone: m.homophone || '', root: m.root || '', core: data.core || '' });
    logActivity(req.uid, { kind: 'ai', ref: 'explain:word' });
    await llmStream(res, messages, { maxTokens: 1500, temperature: 0.55 });
  } else if (kind === 'speaking') {
    if (!b.target) return res.status(400).json({ error: '缺少跟读目标句' });
    messages = promptSpeakCoach({
      target: cap(b.target, 600), zh: cap(b.zh, 400), recognized: cap(b.recognized, 1200), accuracy: Number(b.accuracy) || 0,
      missed: Array.isArray(b.missed) ? b.missed.slice(0, 20).map((w) => cap(w, 40)) : [],
      focus: cap(b.focus, 200), tips: Array.isArray(b.tips) ? b.tips.slice(0, 4).map((t) => cap(t, 200)) : [],
      engine: b.engine === 'self' ? 'self' : 'speech',
    });
    logActivity(req.uid, { kind: 'ai', ref: 'explain:speaking' });
    await llmStream(res, messages, { maxTokens: 1500, temperature: 0.4 });
  } else if (kind === 'report') {
    const stats = getStats(req.uid);
    messages = promptReportAdvice(stats, getUserPrefs(req.uid));
    logActivity(req.uid, { kind: 'ai', ref: 'explain:report' });
    await llmStream(res, messages, { maxTokens: 1700, temperature: 0.5 });
  } else {
    return res.status(400).json({ error: '不支持的讲解类型' });
  }
}));

app.post('/api/ai/feedback', wrap(async (req, res) => {
  const messages = cleanMessages(req.body?.messages, 10);
  if (!messages.length) return res.status(400).json({ error: '还没有可点评的对话' });
  const scenario = CONVERSATION_SCENARIOS[req.body?.scenario] ? req.body.scenario : 'free';
  const obj = await llmJson(promptConversationFeedback(messages, scenario), { maxTokens: 800, temperature: 0.2 });
  logActivity(req.uid, { kind: 'ai', ref: 'conversation:feedback' });
  res.json({
    overall: cap(obj.overall, 300),
    corrections: (Array.isArray(obj.corrections) ? obj.corrections : []).slice(0, 3).map((c) => ({ original: cap(c?.original, 300), corrected: cap(c?.corrected, 300), reason: cap(c?.reason, 160) })),
    upgrades: (Array.isArray(obj.upgrades) ? obj.upgrades : []).slice(0, 2).map((u) => ({ basic: cap(u?.basic, 300), better: cap(u?.better, 300), tip: cap(u?.tip, 160) })),
    suggestedReply: cap(obj.suggestedReply, 500), nextTip: cap(obj.nextTip, 220),
  });
}));

app.post('/api/ai/test', wrap(async (req, res) => res.json(await testConnection())));

/* ---------------- 听说训练：听力 + 跟读 + AI 陪练 ---------------- */
app.get('/api/listening/items', wrap(async (req, res) => res.json(getListeningList(req.uid))));
app.get('/api/listening/items/:id', wrap(async (req, res) => res.json(getListeningDetail(req.uid, req.params.id))));
app.post('/api/listening/items/:id/submit', wrap(async (req, res) => {
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  res.json(submitListening(req.uid, req.params.id, { answers, durationMs: Number(req.body?.durationMs) || 0 }));
}));
app.get('/api/speaking/items', wrap(async (req, res) => res.json(getSpeakingList(req.uid))));
app.post('/api/speaking/read', wrap(async (req, res) => res.json(submitSpeakingRead(req.uid, req.body || {}))));
app.post('/api/speaking/roleplay/complete', wrap(async (req, res) => res.json(completeRoleplay(req.uid, { scenario: req.body?.scenario, durationMs: Number(req.body?.durationMs) || 0 }))));

/* ---------------- 放松一下：单词益智游戏 ---------------- */
app.get('/api/games/meta', (req, res) => res.json({ games: GAME_META }));
app.get('/api/games/wordpack', wrap(async (req, res) => { res.json(getGameWordPack(req.uid, Number(req.query.count) || 12)); }));
app.get('/api/games', wrap(async (req, res) => { res.json(getGamesOverview(req.uid)); }));
app.post('/api/games/result', wrap(async (req, res) => { res.json(recordGame(req.uid, req.body || {})); }));
app.get('/api/games/farm', wrap(async (req, res) => { res.json(getFarmState(req.uid)); }));
app.put('/api/games/farm', wrap(async (req, res) => { res.json(putFarmState(req.uid, req.body?.state)); }));

/* ---------------- 静态资源与 SPA 回退 ---------------- */
const DIST = path.join(ROOT, 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
}
app.use((req, res) => res.status(404).json({ error: '接口不存在' }));

const PORT = Number(process.env.PORT) || 8789;
const HOST = process.env.HOST || '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`[english] 百日逆袭 · 高考英语 已启动: http://${HOST}:${PORT}`);
  console.log(`[english] 词库 ${WORD_MAP.size} 词 / 精讲 ${CORE_WORDS.length} / 精读 ${READINGS.length} / 句子 ${SENTENCES.length} / 语法 ${GRAMMAR.modules?.length || 0} / 微模考 ${EXAMS.length}`);
});
