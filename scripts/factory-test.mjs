// 出厂验收：安全响应头、统一错误格式、登录防爆破、静态缓存策略与基础健壮性
const BASE = (process.argv[2] || process.env.BASE || 'http://127.0.0.1:8789').replace(/\/$/, '');
let pass = 0; let fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass += 1; else fail += 1; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };

async function raw(method, p, { body, headers = {}, cookie = '' } = {}) {
  const res = await fetch(`${BASE}${p}`, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: typeof body === 'string' ? body : body !== undefined ? JSON.stringify(body) : undefined });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json().catch(() => null) : await res.text();
  return { status: res.status, data, headers: res.headers, setCookie: res.headers.getSetCookie?.() || [] };
}

// 1. 安全响应头
const health = await raw('GET', '/api/health');
ok('健康检查可用', health.status === 200 && health.data?.ok === true);
ok('安全响应头齐全（nosniff / DENY / no-referrer / CSP / 隐藏 x-powered-by）',
  health.headers.get('x-content-type-options') === 'nosniff'
  && health.headers.get('x-frame-options') === 'DENY'
  && health.headers.get('referrer-policy') === 'no-referrer'
  && (health.headers.get('content-security-policy') || '').includes("default-src 'self'")
  && !health.headers.get('x-powered-by') && !health.headers.get('x-xss-protection'));

// 2. 统一 JSON 错误出口
const unauth = await raw('GET', '/api/games');
ok('未登录访问业务接口返回 JSON 401', unauth.status === 401 && typeof unauth.data?.error === 'string');
const badJson = await raw('POST', '/api/auth/login', { body: '{bad json' });
ok('畸形 JSON 请求返回 JSON 400', badJson.status === 400 && badJson.data?.error === '请求 JSON 格式不正确');
const bigBody = await raw('POST', '/api/auth/login', { body: JSON.stringify({ username: 'x', password: 'y', pad: 'a'.repeat(2 * 1024 * 1024 + 1024) }) });
ok('超大请求体返回 JSON 413', bigBody.status === 413 && bigBody.data?.error === '请求内容过大');

// 3. 登录 Cookie 与防爆破
const login = await raw('POST', '/api/auth/login', { body: { username: 'student', password: '123456' } });
const setCookie = (login.setCookie || []).find((s) => s.startsWith('eng_token=')) || '';
const cookie = setCookie.split(';')[0];
ok('登录成功并下发 HttpOnly + SameSite=Lax Cookie', login.status === 200 && /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && cookie.startsWith('eng_token='));
const me = await raw('GET', '/api/auth/me', { cookie });
ok('登录态 /api/auth/me 返回用户且不泄露密码哈希', me.status === 200 && me.data?.user?.username === 'student' && !JSON.stringify(me.data).includes('password_hash'));
const notFound = await raw('GET', '/api/no-such-endpoint', { cookie });
ok('未知 API 返回 JSON 404', notFound.status === 404 && notFound.data?.error === '接口不存在');
const unknownUnauth = await raw('GET', '/api/another-missing');
ok('未登录访问未知 API 同样被鉴权拦截返回 JSON 401', unknownUnauth.status === 401 && typeof unknownUnauth.data?.error === 'string');

const probeUser = `ratelimit_probe_${Date.now()}`;
let failCount = 0; let limited = false;
for (let i = 0; i < 9; i += 1) {
  const r = await raw('POST', '/api/auth/login', { body: { username: probeUser, password: 'wrong-pass' } });
  if (r.status === 400) failCount += 1;
  if (i === 8) limited = r.status === 429 && typeof r.data?.error === 'string';
}
ok('登录连续失败 8 次后触发 429 限流', failCount === 8 && limited, `fail=${failCount} limited=${limited}`);
const stillAllowed = await raw('POST', '/api/auth/login', { body: { username: 'student', password: '123456' } });
ok('限流按 IP + 用户名隔离，不影响其他账号登录', stillAllowed.status === 200);
const logout = await raw('POST', '/api/auth/logout', { cookie });
ok('退出登录清理令牌', logout.status === 200 && logout.data?.ok === true);

// 4. 静态资源与缓存策略
const home = await raw('GET', '/');
const html = typeof home.data === 'string' ? home.data : '';
const asset = html.match(/\/assets\/[^"']+\.js/)?.[0];
ok('首页 HTML 返回且带 CSP 与 no-cache', home.status === 200 && html.includes('<div id="root">') && /no-cache/i.test(home.headers.get('cache-control') || '') && (home.headers.get('content-security-policy') || '').includes("default-src 'self'"));
let assetRes = null;
if (asset) assetRes = await raw('GET', asset);
ok('带哈希静态资源长期不可变缓存', !!assetRes && assetRes.status === 200 && /immutable/i.test(assetRes.headers.get('cache-control') || ''), asset || 'no asset found');
const spaFallback = await raw('GET', '/some/deep/route');
ok('SPA 深链回退到首页 HTML', spaFallback.status === 200 && typeof spaFallback.data === 'string' && spaFallback.data.includes('<div id="root">'));

// 5. 数据一致性：导出接口结构完整且不泄露敏感字段
const expLogin = await raw('POST', '/api/auth/login', { body: { username: 'student', password: '123456' } });
const expCookie = (expLogin.setCookie || []).find((s) => s.startsWith('eng_token='))?.split(';')[0] || '';
const exp = await raw('GET', '/api/export', { cookie: expCookie });
await raw('POST', '/api/auth/logout', { cookie: expCookie });
ok('数据导出包含核心表且不含密码/令牌', exp.status === 200 && Array.isArray(exp.data?.wordMemory) && Array.isArray(exp.data?.daily) && Array.isArray(exp.data?.gameMistakes) && !JSON.stringify(exp.data).includes('password_hash') && !JSON.stringify(exp.data).includes('eng_token'));

console.log(`\n=== 出厂验收测试：${pass} 通过 / ${fail} 失败 ===`);
if (fail) process.exit(1);
