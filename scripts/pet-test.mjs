// 番茄时钟与陪学宠物接口测试：命名、专注记录、成长/进化、每日统计、导出与重置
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

const noAuth = await req('GET', '/api/pet');
ok('未登录访问宠物接口返回 401', noAuth.status === 401);
const login = await req('POST', '/api/auth/login', { username: 'student', password: '123456' });
ok('默认账号登录', login.status === 200);
await req('POST', '/api/reset', {});

const p0 = await req('GET', '/api/pet');
ok('初始宠物：小E / 萌芽 / 0 成长值', p0.status === 200 && p0.data.name === '小E' && p0.data.xp === 0 && p0.data.level === 1 && p0.data.stage.id === 'sprout' && p0.data.stage.index === 0 && p0.data.mood === 'study' && !!p0.data.line, `stage=${p0.data.stage?.name}`);
ok('宠物元数据：4 个进化阶段 / 7 个专注关联模块', p0.data.stages.length === 4 && p0.data.stages[3].id === 'master' && p0.data.tags.length === 7 && p0.data.tags.some((t) => t.id === 'vocab' && t.name === '背单词') && p0.data.tags.some((t) => t.id === 'listening' && t.name === '听说训练'));
ok('初始今日专注与成长进度为空', p0.data.todaySessions === 0 && p0.data.todayMinutes === 0 && p0.data.todayTagFocus.length === 0 && p0.data.totalSessions === 0 && p0.data.progress === 0 && p0.data.nextXp === 100);

const rename = await req('PUT', '/api/pet', { name: '单词小E' });
ok('给宠物改名', rename.status === 200 && rename.data.name === '单词小E');
const emptyName = await req('PUT', '/api/pet', { name: '   ' });
ok('空名字被拒绝（400）', emptyName.status === 400 && !!emptyName.data.error);
const longName = await req('PUT', '/api/pet', { name: '一二三四五六七八九十十一' });
ok('超过 10 个字符的名字被拒绝（400）', longName.status === 400 && !!longName.data.error);

const f1 = await req('POST', '/api/pet/focus', { minutes: 25, mode: 'focus', tag: 'vocab' });
ok('专注 25 分钟（背单词）：成长 +25 并记录关联模块', f1.status === 200 && f1.data.gained === 25 && f1.data.tag === 'vocab' && f1.data.tagName === '背单词' && f1.data.pet.xp === 25 && f1.data.pet.todaySessions === 1 && f1.data.pet.todayMinutes === 25 && f1.data.pet.todayTagFocus.length === 1 && f1.data.pet.todayTagFocus[0].tag === 'vocab' && f1.data.pet.todayTagFocus[0].minutes === 25);
ok('专注后宠物心情变开心并返回鼓励语', f1.data.pet.mood === 'happy' && f1.data.message.includes('25') && f1.data.message.includes('背单词') && !f1.data.levelUp && !f1.data.stageUp, f1.data.message);

const f2 = await req('POST', '/api/pet/focus', { minutes: 999, mode: 'focus', tag: 'hack' });
ok('非法关联被忽略、单次时长上限 180 分钟', f2.status === 200 && f2.data.tag === '' && f2.data.tagName === '' && f2.data.gained === 180 && f2.data.pet.xp === 205 && f2.data.pet.todayMinutes === 205);
ok('成长值跨 100：升级并进化成「元气团子」', f2.data.stageUp === true && f2.data.levelUp === true && f2.data.pet.stage.id === 'bean' && f2.data.pet.stage.index === 1 && f2.data.pet.level === 4 && f2.data.message.includes('元气团子'), f2.data.message);

const f3 = await req('POST', '/api/pet/focus', { minutes: 55, mode: 'focus', tag: 'reading' });
ok('成长值跨 260：进化成「学霸小E」并累计两种关联模块', f3.data.stageUp === true && f3.data.pet.xp === 260 && f3.data.pet.stage.id === 'scholar' && f3.data.pet.todaySessions === 3 && f3.data.pet.todayTagFocus.length === 2 && f3.data.pet.todayTagFocus.reduce((a, t) => a + t.minutes, 0) === 80, `xp=${f3.data.pet.xp} tags=${f3.data.pet.todayTagFocus.map((t) => `${t.name}${t.minutes}`).join(',')}`);
ok('距离下一阶段还需 240 成长值，进度约 0', f3.data.pet.nextStage.id === 'master' && f3.data.pet.nextXp === 500 && f3.data.pet.xp + 240 === f3.data.pet.nextXp && f3.data.pet.progress === 0);

const br = await req('POST', '/api/pet/focus', { minutes: 5, mode: 'short', tag: 'vocab' });
ok('休息模式只记录不增加成长值、不计入今日专注', br.status === 200 && br.data.gained === 0 && br.data.tag === '' && br.data.pet.xp === 260 && br.data.pet.todaySessions === 3 && br.data.pet.todayMinutes === 260 && br.data.message.includes('休息'), br.data.message);

const badMode = await req('POST', '/api/pet/focus', { minutes: 1, mode: 'weird', tag: 'review' });
ok('未知模式按专注处理、关联合法模块生效', badMode.status === 200 && badMode.data.gained === 1 && badMode.data.tag === 'review' && badMode.data.pet.xp === 261 && badMode.data.pet.todaySessions === 4 && badMode.data.pet.todayMinutes === 261);

const p1 = await req('GET', '/api/pet');
ok('刷新后名称、成长值与今日统计保持', p1.data.name === '单词小E' && p1.data.xp === 261 && p1.data.todaySessions === 4 && p1.data.todayMinutes === 261 && p1.data.totalSessions === 4 && p1.data.totalMinutes === 261);

const exp = await req('GET', '/api/export');
ok('导出备份包含宠物与专注记录', exp.status === 200 && exp.data.pet?.name === '单词小E' && exp.data.pet?.xp === 261 && exp.data.focusSessions?.length === 5);

await req('POST', '/api/reset', {});
const p2 = await req('GET', '/api/pet');
const exp2 = await req('GET', '/api/export');
ok('重置学习数据清零成长与专注记录、保留宠物名字', p2.data.name === '单词小E' && p2.data.xp === 0 && p2.data.todaySessions === 0 && p2.data.todayMinutes === 0 && p2.data.todayTagFocus.length === 0 && p2.data.totalSessions === 0 && p2.data.totalMinutes === 0 && exp2.data.focusSessions.length === 0);

await req('PUT', '/api/pet', { name: '小E' });
await req('POST', '/api/reset', {});
const p3 = await req('GET', '/api/pet');
ok('测试结束恢复默认宠物名与干净数据', p3.data.name === '小E' && p3.data.xp === 0 && p3.data.todaySessions === 0);

console.log(`\n=== 番茄时钟与陪学宠物测试：${pass} 通过 / ${fail} 失败 ===`);
if (fail) process.exit(1);
