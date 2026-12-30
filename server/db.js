// 数据层：SQLite 建表与迁移、本地多用户与鉴权、用户偏好、内容资产加载
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = process.env.APP_DB_PATH || path.join(DATA_DIR, 'app.db');
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

const readJson = (name, fallback) => {
  try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8')); } catch { return fallback; }
};

export const CORE_WORDS = readJson('words-core.json', []);
export const WORDBANK = readJson('wordbank.json', []);
export const READINGS = readJson('readings.json', []);
export const SENTENCES = readJson('sentences.json', []);
export const GRAMMAR = readJson('grammar.json', { modules: [], skills: [] });
export const EXAMS = readJson('exams.json', []);
export const LISTENING = readJson('listening.json', []);
export const SPEAKING = readJson('speaking.json', []);

export const CORE_MAP = new Map(CORE_WORDS.map((w, i) => [w.id, { ...w, priority: i, isCore: true }]));
export const READING_MAP = new Map(READINGS.map((r) => [r.id, r]));
export const SENTENCE_MAP = new Map(SENTENCES.map((s) => [s.id, s]));
export const GRAMMAR_MAP = new Map((GRAMMAR.modules || []).map((m) => [m.id, m]));
export const EXAM_MAP = new Map(EXAMS.map((e) => [e.id, e]));
export const LISTENING_MAP = new Map(LISTENING.map((x) => [x.id, x]));
export const SPEAKING_MAP = new Map(SPEAKING.map((x) => [x.id, x]));

// 词库索引：精讲词覆盖词库同名条目
export const WORD_MAP = new Map();
for (const w of WORDBANK) {
  if (!w?.w) continue;
  WORD_MAP.set(String(w.w).toLowerCase(), {
    id: String(w.w).toLowerCase(), w: String(w.w).toLowerCase(), phonetic: w.phonetic || '', pos: w.pos || '', zh: w.zh || '', isCore: false,
  });
}
for (const [id, w] of CORE_MAP) {
  const base = WORD_MAP.get(id) || {};
  WORD_MAP.set(id, {
    ...base, ...w, id, w: w.w, phonetic: w.phonetic, pos: w.pos, zh: w.zh, isCore: true,
  });
}

// 常用词优先顺序（精讲词学完后，按此顺序进入“词库速刷”）
export const PRIORITY_WORDS = `accept achieve admire admit affect afford agree allow apply argue arrange attend avoid balance believe belong borrow breathe celebrate choose communicate compare complete consider continue contribute control create decide develop discover encourage enjoy explain explore express fail focus forget forgive gather guess handle happen imagine improve include increase influence introduce invite involve manage mention notice offer organize prefer prepare prevent produce protect provide realize receive recognize recommend reduce refuse regret remind repeat reply report require respect respond review reward satisfy share solve spend support suppose survive treat trust understand waste worry achieve adapt ability accident active actual advice afraid alive amazing ancient angry announce appear appreciate approve arrive attract average aware basic battle behave benefit brave bright calm careful cause certain challenge chance change character charge cheap check choice clear clever climate collect comfortable common community complete confident connect consider culture curious damage danger deal debate develop difference direction discover discuss disease doubt effort either energy environment equal escape especially event evidence example excellent excuse exercise expect experience explain express familiar famous fault favourite fear focus force foreign freedom future general gentle govern habit handle health honest hope humour imagine important improve include increase independent influence information interest international introduce invite judge knowledge language laugh leader learn level local lonely lucky manage material measure memory mention message modern moment nation natural necessary neighbour nervous normal notice offer opinion opportunity orange order ordinary organize patient perfect perhaps personal physical popular possible practice prepare present pretend prevent private problem produce progress promise protect proud provide public purpose quality quantity quiet raise reach realize reason receive recent recognize recommend record reduce refuse regret regular relax remember remind remove repeat reply report request require research respect responsible result return review reward safe satisfy science search secret sense serious serve similar simple situation society solve special spirit spread standard strange strength struggle succeed suffer suggest support suppose surface surprise survive suspect symbol talent teach technology temperature terrible test thought threaten tradition training travel treat trouble trust truth understand useful usual valuable variety victory volunteer warn waste weather weight welcome whisper wonder worry`
  .split(/\s+/).filter(Boolean);

export const PRIORITY_IDS = [...new Set(PRIORITY_WORDS)].filter((w) => !CORE_MAP.has(w) && WORD_MAP.has(w));

// 常见不规则变化，用于阅读点词查询
const IRREGULAR = { was: 'be', were: 'be', been: 'be', am: 'be', is: 'be', are: 'be', had: 'have', has: 'have', did: 'do', does: 'do', done: 'do', went: 'go', gone: 'go', said: 'say', made: 'make', took: 'take', taken: 'take', came: 'come', saw: 'see', seen: 'see', knew: 'know', known: 'know', thought: 'think', found: 'find', gave: 'give', given: 'give', told: 'tell', became: 'become', left: 'leave', felt: 'feel', brought: 'bring', began: 'begin', begun: 'begin', kept: 'keep', held: 'hold', wrote: 'write', written: 'write', stood: 'stand', heard: 'hear', let: 'let', meant: 'mean', met: 'meet', ran: 'run', paid: 'pay', sat: 'sit', spoke: 'speak', spoken: 'speak', lay: 'lie', led: 'lead', grew: 'grow', grown: 'grow', lost: 'lose', fell: 'fall', fallen: 'fall', sent: 'send', built: 'build', understood: 'understand', drew: 'draw', drew: 'draw', broke: 'break', broken: 'break', spent: 'spend', cut: 'cut', rose: 'rise', risen: 'rise', driven: 'drive', drove: 'drive', bought: 'buy', wore: 'wear', worn: 'wear', chose: 'choose', chosen: 'choose', ate: 'eat', eaten: 'eat', threw: 'throw', thrown: 'throw', caught: 'catch', taught: 'teach', flew: 'fly', flown: 'fly', forgot: 'forget', forgotten: 'forget', hid: 'hide', hidden: 'hide', rode: 'ride', ridden: 'ride', sang: 'sing', sung: 'sing', sank: 'sink', shook: 'shake', shook: 'shake', slept: 'sleep', spread: 'spread', stole: 'steal', stolen: 'steal', swam: 'swim', swum: 'swim', woke: 'wake', woken: 'wake', won: 'win', children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse', lives: 'life', wives: 'wife', knives: 'knife', leaves: 'leaf', wolves: 'wolf', halves: 'half', shelves: 'shelf', thieves: 'thief', better: 'good', best: 'good', worse: 'bad', worst: 'bad', more: 'many', most: 'many', less: 'little', least: 'little', farther: 'far', further: 'far', furthest: 'far' };

export function normalizeToken(raw) {
  return String(raw || '').toLowerCase().replace(/[’]/g, "'").replace(/^[^a-z]+|[^a-z']+$/g, '');
}

export function lookupWord(raw) {
  const t = normalizeToken(raw);
  if (!t) return null;
  const tryKeys = [t];
  if (t.endsWith("'s")) tryKeys.push(t.slice(0, -2));
  if (t.endsWith("s'")) tryKeys.push(t.slice(0, -1));
  if (IRREGULAR[t]) tryKeys.push(IRREGULAR[t]);
  if (t.endsWith('ies')) tryKeys.push(t.slice(0, -3) + 'y');
  if (t.endsWith('ied')) tryKeys.push(t.slice(0, -3) + 'y');
  if (t.endsWith('es')) tryKeys.push(t.slice(0, -2));
  if (t.endsWith('s')) tryKeys.push(t.slice(0, -1));
  if (t.endsWith('ed')) { tryKeys.push(t.slice(0, -2)); tryKeys.push(t.slice(0, -1)); tryKeys.push(t.slice(0, -3)); }
  if (t.endsWith('ing')) { tryKeys.push(t.slice(0, -3)); tryKeys.push(t.slice(0, -3) + 'e'); tryKeys.push(t.slice(0, -4)); }
  if (t.endsWith('ly')) tryKeys.push(t.slice(0, -2));
  if (t.endsWith('er')) { tryKeys.push(t.slice(0, -2)); tryKeys.push(t.slice(0, -1)); }
  if (t.endsWith('est')) { tryKeys.push(t.slice(0, -3)); tryKeys.push(t.slice(0, -2)); }
  // 双写辅音：stopped -> stop
  if (/([bdgmnprt])\1(ed|ing)$/.test(t)) tryKeys.push(t.replace(/([bdgmnpt])\1(ed|ing)$/, '$1'));
  for (const k of tryKeys) {
    if (WORD_MAP.has(k)) {
      const hit = WORD_MAP.get(k);
      return { ...hit, query: t, matched: k, exact: k === t, coreId: CORE_MAP.has(k) ? k : null };
    }
  }
  return null;
}

// ---------- 用户偏好 ----------
export const USER_DEFAULTS = {
  user_name: '同学',
  exam_date: '2027-06-07',
  daily_minutes: '35',
  target_score: '120',
  new_per_day: '10',
};
export const DEFAULT_USER = { username: 'student', password: '123456', displayName: '同学' };

export function getUserPrefs(userId) {
  const out = { ...USER_DEFAULTS };
  for (const row of db.prepare('SELECT key,value FROM user_prefs WHERE user_id=?').all(userId)) {
    if (row.key in out) out[row.key] = row.value;
  }
  return out;
}
export function setUserPref(userId, key, value) {
  db.prepare('INSERT INTO user_prefs(user_id,key,value) VALUES(?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value').run(userId, key, String(value));
}

// ---------- 密码与令牌 ----------
function hashPassword(password, salt) { return crypto.scryptSync(String(password), salt, 32).toString('hex'); }

export function createUser({ username, password, displayName = '' }) {
  const uname = String(username || '').trim().toLowerCase();
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(uname)) throw new Error('用户名需为 2–20 位字母、数字、下划线或中文');
  if (String(password || '').length < 6) throw new Error('密码至少 6 位');
  if (db.prepare('SELECT id FROM users WHERE username=?').get(uname)) throw new Error('用户名已存在，换一个试试');
  const salt = crypto.randomBytes(12).toString('hex');
  const now = new Date().toISOString();
  const info = db.prepare('INSERT INTO users(username,display_name,password_hash,created_at) VALUES(?,?,?,?)')
    .run(uname, String(displayName || uname).slice(0, 20), `${salt}:${hashPassword(password, salt)}`, now);
  const id = Number(info.lastInsertRowid);
  for (const [k, v] of Object.entries({ ...USER_DEFAULTS, user_name: String(displayName || username).slice(0, 20) })) setUserPref(id, k, v);
  return getUserById(id);
}

export function verifyUser(username, password) {
  const uname = String(username || '').trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE username=?').get(uname);
  if (!row) return null;
  const [salt, hash] = String(row.password_hash || '').split(':');
  if (!salt || !hash) return null;
  const test = hashPassword(password, salt);
  const a = Buffer.from(test, 'hex'); const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  db.prepare('UPDATE users SET last_login_at=? WHERE id=?').run(new Date().toISOString(), row.id);
  return row;
}

export function getUserById(id) {
  const row = db.prepare('SELECT id, username, display_name, created_at, last_login_at FROM users WHERE id=?').get(Number(id));
  if (!row) return null;
  return { id: row.id, username: row.username, displayName: row.display_name || row.username, createdAt: row.created_at, lastLoginAt: row.last_login_at, prefs: getUserPrefs(row.id) };
}
export function publicUser(user) {
  if (!user) return null;
  return { id: user.id, username: user.username, displayName: user.displayName, prefs: user.prefs };
}
export function createToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare('INSERT INTO auth_tokens(token,user_id,created_at,expires_at) VALUES(?,?,?,?)').run(token, userId, new Date(now).toISOString(), new Date(now + 30 * 86400000).toISOString());
  return token;
}
export function getUserIdByToken(token) {
  if (!token) return null;
  const row = db.prepare('SELECT user_id, expires_at FROM auth_tokens WHERE token=?').get(token);
  if (!row) return null;
  if (row.expires_at && row.expires_at < new Date().toISOString()) { db.prepare('DELETE FROM auth_tokens WHERE token=?').run(token); return null; }
  return row.user_id;
}
export function deleteToken(token) { if (token) db.prepare('DELETE FROM auth_tokens WHERE token=?').run(token); }
export function changePassword(userId, oldPassword, newPassword) {
  const row = db.prepare('SELECT * FROM users WHERE id=?').get(userId);
  if (!row) throw new Error('用户不存在');
  const [salt, hash] = String(row.password_hash || '').split(':');
  const a = Buffer.from(hashPassword(oldPassword, salt), 'hex'); const b = Buffer.from(hash || '', 'hex');
  if (!a.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('原密码不正确');
  if (String(newPassword || '').length < 6) throw new Error('新密码至少 6 位');
  const ns = crypto.randomBytes(12).toString('hex');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(`${ns}:${hashPassword(newPassword, ns)}`, userId);
  db.prepare('DELETE FROM auth_tokens WHERE user_id=?').run(userId);
}

// ---------- 建表 ----------
const DDL = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, display_name TEXT DEFAULT '', password_hash TEXT NOT NULL, created_at TEXT, last_login_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS user_prefs (user_id INTEGER NOT NULL, key TEXT NOT NULL, value TEXT, PRIMARY KEY(user_id, key))`,
  `CREATE TABLE IF NOT EXISTS auth_tokens (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT, expires_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS daily (user_id INTEGER NOT NULL, date TEXT NOT NULL, xp INTEGER DEFAULT 0, words_new INTEGER DEFAULT 0, words_review INTEGER DEFAULT 0, sentences INTEGER DEFAULT 0, readings INTEGER DEFAULT 0, exams INTEGER DEFAULT 0, grammar INTEGER DEFAULT 0, listening INTEGER DEFAULT 0, speaking INTEGER DEFAULT 0, minutes INTEGER DEFAULT 0, correct INTEGER DEFAULT 0, total INTEGER DEFAULT 0, PRIMARY KEY(user_id, date))`,
  `CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, date TEXT NOT NULL, kind TEXT, ref TEXT, correct INTEGER DEFAULT 0, duration_ms INTEGER DEFAULT 0, hour INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS word_memory (user_id INTEGER NOT NULL, word_id TEXT NOT NULL, state TEXT DEFAULT 'new', stability REAL DEFAULT 0, difficulty REAL DEFAULT 5, reps INTEGER DEFAULT 0, lapses INTEGER DEFAULT 0, interval_days REAL DEFAULT 0, due_at TEXT, last_review_at TEXT, last_rating INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT, PRIMARY KEY(user_id, word_id))`,
  `CREATE TABLE IF NOT EXISTS reading_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, reading_id TEXT NOT NULL, score INTEGER DEFAULT 0, total INTEGER DEFAULT 0, duration_ms INTEGER DEFAULT 0, answers_json TEXT, finished_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS sentence_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, sentence_id TEXT NOT NULL, mode TEXT, accuracy REAL DEFAULT 0, wpm REAL DEFAULT 0, duration_ms INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS grammar_progress (user_id INTEGER NOT NULL, module_id TEXT NOT NULL, quiz_score INTEGER DEFAULT 0, quiz_total INTEGER DEFAULT 0, mastery REAL DEFAULT 0, attempts INTEGER DEFAULT 0, last_at TEXT, PRIMARY KEY(user_id, module_id))`,
  `CREATE TABLE IF NOT EXISTS exam_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, exam_id TEXT NOT NULL, score REAL DEFAULT 0, total REAL DEFAULT 0, duration_ms INTEGER DEFAULT 0, answers_json TEXT, detail_json TEXT, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS plan_tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, date TEXT NOT NULL, kind TEXT, title TEXT, subtitle TEXT DEFAULT '', minutes INTEGER DEFAULT 10, target_count INTEGER DEFAULT 1, href TEXT DEFAULT '/', priority INTEGER DEFAULT 2, done INTEGER DEFAULT 0, source TEXT DEFAULT 'adaptive', created_at TEXT, completed_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS game_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, game_id TEXT NOT NULL, score INTEGER DEFAULT 0, correct INTEGER DEFAULT 0, total INTEGER DEFAULT 0, words_json TEXT, duration_ms INTEGER DEFAULT 0, xp INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS game_saves (user_id INTEGER NOT NULL, game_id TEXT NOT NULL, state_json TEXT, updated_at TEXT, PRIMARY KEY(user_id, game_id))`,
  `CREATE TABLE IF NOT EXISTS game_mistakes (user_id INTEGER NOT NULL, word_id TEXT NOT NULL, count INTEGER DEFAULT 0, last_at TEXT, PRIMARY KEY(user_id, word_id))`,
  `CREATE TABLE IF NOT EXISTS listening_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, item_id TEXT NOT NULL, score INTEGER DEFAULT 0, total INTEGER DEFAULT 0, duration_ms INTEGER DEFAULT 0, answers_json TEXT, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS speaking_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'read', ref_id TEXT, accuracy REAL DEFAULT 0, wpm REAL DEFAULT 0, recognized TEXT DEFAULT '', engine TEXT DEFAULT '', duration_ms INTEGER DEFAULT 0, correct INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS pet (user_id INTEGER PRIMARY KEY, name TEXT DEFAULT '小E', xp INTEGER DEFAULT 0, total_sessions INTEGER DEFAULT 0, total_minutes INTEGER DEFAULT 0, last_focus_date TEXT, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS focus_sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, minutes INTEGER NOT NULL, mode TEXT DEFAULT 'focus', tag TEXT DEFAULT '', date TEXT, created_at TEXT)`,
];
for (const sql of DDL) db.exec(sql);
// 轻量迁移：旧库在迭代中创建时可能缺少 priority 列
try {
  const cols = db.prepare('PRAGMA table_info(plan_tasks)').all().map((c) => c.name);
  if (!cols.includes('priority')) db.exec('ALTER TABLE plan_tasks ADD COLUMN priority INTEGER DEFAULT 2');
} catch { /* ignore */ }
// 轻量迁移：旧库 daily 表补充听说训练计数字段
try {
  const dcols = db.prepare('PRAGMA table_info(daily)').all().map((c) => c.name);
  if (!dcols.includes('listening')) db.exec('ALTER TABLE daily ADD COLUMN listening INTEGER DEFAULT 0');
  if (!dcols.includes('speaking')) db.exec('ALTER TABLE daily ADD COLUMN speaking INTEGER DEFAULT 0');
} catch { /* ignore */ }
db.exec('CREATE INDEX IF NOT EXISTS idx_activity_user_date ON activity(user_id, date)');
db.exec('CREATE INDEX IF NOT EXISTS idx_wordmem_user_due ON word_memory(user_id, due_at)');
db.exec('CREATE INDEX IF NOT EXISTS idx_games_user_date ON game_sessions(user_id, created_at)');
db.exec('CREATE INDEX IF NOT EXISTS idx_game_mistakes_user ON game_mistakes(user_id, count DESC)');
db.exec('CREATE INDEX IF NOT EXISTS idx_focus_user_date ON focus_sessions(user_id, date)');

// 全局设置（注册码授权等，机器级生效）
export function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(String(key));
  return row ? row.value : '';
}
export function setSetting(key, value) {
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(String(key), String(value));
}

export function initDefaultUser() {
  const exists = db.prepare('SELECT id FROM users WHERE username=?').get(DEFAULT_USER.username);
  if (!exists) {
    try { createUser(DEFAULT_USER); } catch { /* ignore */ }
  }
}

export function resetUserData(uid) {
  for (const t of ['word_memory', 'daily', 'activity', 'reading_attempts', 'sentence_attempts', 'grammar_progress', 'exam_attempts', 'plan_tasks', 'game_sessions', 'game_saves', 'game_mistakes', 'listening_attempts', 'speaking_attempts', 'focus_sessions']) {
    db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(uid);
  }
  // 保留宠物名字，清零成长值与专注统计
  db.prepare('UPDATE pet SET xp=0, total_sessions=0, total_minutes=0, last_focus_date=NULL, updated_at=NULL WHERE user_id=?').run(uid);
}

export { readJson };
