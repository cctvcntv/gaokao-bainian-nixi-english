// DeepSeek（OpenAI 兼容）接入：授权读取、流式对话、JSON 生成、英语学习提示词
import { getLicenseStatus } from './licenseService.js';
import { LICENSE_REQUIRED_MESSAGE } from './license.js';

// 默认直连 DeepSeek；DEEPSEEK_BASE_URL 仅用于本地代理或自动化测试，不改变业务逻辑
export function llmBaseUrl() { return (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, ''); }
export function getLlmConfig() {
  const st = getLicenseStatus();
  return { provider: 'deepseek', baseUrl: llmBaseUrl(), model: 'deepseek-chat', apiKey: st.active ? st.apiKey : '' };
}
function endpoint(baseUrl) { return baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`; }

async function chatWithConfig(cfg, messages, { json = false, maxTokens = 3000, temperature = 0.4, timeoutMs = 120000 } = {}) {
  if (!cfg.apiKey) throw new Error(`尚未授权：${LICENSE_REQUIRED_MESSAGE}`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const body = { model: cfg.model, messages, temperature, max_tokens: maxTokens, stream: false };
    if (json) body.response_format = { type: 'json_object' };
    const r = await fetch(endpoint(cfg.baseUrl), { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` }, body: JSON.stringify(body), signal: ctrl.signal });
    if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error(`大模型接口返回 ${r.status}：${t.slice(0, 200)}`); }
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? '';
  } finally { clearTimeout(timer); }
}
export async function llmChat(messages, opts = {}) { return chatWithConfig(getLlmConfig(), messages, opts); }

export function parseJsonLoose(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* continue */ }
  const s = t.indexOf('{'); const e = t.lastIndexOf('}');
  const body = s >= 0 && e > s ? t.slice(s, e + 1) : t;
  try { return JSON.parse(body); } catch { /* continue */ }
  try { return JSON.parse(body.replace(/\\(?!["\\/bfnrtu])/g, '\\\\')); } catch { /* continue */ }
  throw new Error('大模型返回的不是合法 JSON');
}
export async function llmJson(messages, opts = {}) { return parseJsonLoose(await llmChat(messages, { ...opts, json: true })); }

export async function llmStream(res, messages, { maxTokens = 2048, temperature = 0.5 } = {}) {
  const cfg = getLlmConfig();
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  if (!cfg.apiKey) { send({ error: LICENSE_REQUIRED_MESSAGE, code: 'LICENSE_REQUIRED' }); res.write('data: [DONE]\n\n'); res.end(); return; }
  const ctrl = new AbortController();
  res.on('close', () => ctrl.abort());
  try {
    const r = await fetch(endpoint(cfg.baseUrl), { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` }, body: JSON.stringify({ model: cfg.model, messages, temperature, max_tokens: maxTokens, stream: true }), signal: ctrl.signal });
    if (!r.ok || !r.body) { const t = await r.text().catch(() => ''); send({ error: `大模型接口返回 ${r.status}：${t.slice(0, 200)}` }); res.write('data: [DONE]\n\n'); res.end(); return; }
    const reader = r.body.getReader(); const decoder = new TextDecoder('utf-8'); let buf = '';
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop() || '';
      for (const line of lines) {
        const s = line.trim(); if (!s.startsWith('data:')) continue;
        const payload = s.slice(5).trim(); if (payload === '[DONE]') continue;
        try { const j = JSON.parse(payload); const delta = j.choices?.[0]?.delta?.content; if (delta) send({ delta }); } catch { /* 忽略心跳 */ }
      }
    }
    res.write('data: [DONE]\n\n'); res.end();
  } catch (e) {
    if (!ctrl.signal.aborted) send({ error: e.message || '流式请求失败' });
    res.write('data: [DONE]\n\n'); res.end();
  }
}

export async function testConnectionWithKey(apiKey) {
  const cfg = { provider: 'deepseek', baseUrl: llmBaseUrl(), model: 'deepseek-chat', apiKey: String(apiKey || '').trim() };
  const started = Date.now();
  const text = await chatWithConfig(cfg, [{ role: 'user', content: '只回复四个字：连接成功' }], { maxTokens: 16, temperature: 0, timeoutMs: 30000 });
  return { ok: true, reply: text.trim(), latencyMs: Date.now() - started, model: cfg.model };
}
export async function testConnection() {
  const cfg = getLlmConfig(); const started = Date.now();
  const text = await chatWithConfig(cfg, [{ role: 'user', content: '只回复四个字：连接成功' }], { maxTokens: 16, temperature: 0, timeoutMs: 30000 });
  return { ok: true, reply: text.trim(), latencyMs: Date.now() - started, model: cfg.model };
}

/* ============================== 提示词 ============================== */
export function systemAssistant() {
  return {
    role: 'system',
    content: `你是「百日逆袭·高考英语」的 AI 助教，精通高考英语命题规律、高中英语课标、词汇记忆法（词根词缀/谐音/图景/语境）、语法与读后续写。学生多为中国高三学生。回答要求：
1. 中文讲解，英文例句；准确、具体、分步，避免空话；用 Markdown 小标题与列表。
2. 学生只问答案时，先用 1–2 个问题引导，再给完整解释；不要编造高考真题年份或出处。
3. 讲单词时优先给：核心义 → 记忆钩子 → 高频搭配 → 一个高考语境例句；讲题时回到原文找证据，解释错项为什么错。
4. 结尾给一句具体、真诚的下一步建议，不超过 25 字。
当前日期：${new Date().toLocaleDateString('zh-CN')}。`,
  };
}

export const CONVERSATION_SCENARIOS = {
  campus: { title: '校园生活', level: 'B1', desc: 'You are a friendly exchange student at a Chinese high school. Talk with the user about school clubs, subjects, lunch, and after-school plans.' },
  cafe: { title: '点餐购物', level: 'A2–B1', desc: 'You are a patient cafe waiter. Help the user order food and drinks, ask about sizes, and make small talk about the menu.' },
  travel: { title: '旅行问路', level: 'B1', desc: 'You are a local guide in London. Help the user find the way to a museum, explain simple directions, and talk about the city.' },
  future: { title: '面试与未来规划', level: 'B1–B2', desc: 'You are a friendly interviewer for a student summer programme. Ask the user about hobbies, strengths, and future plans.' },
  free: { title: '自由聊天', level: 'B1', desc: 'You are a warm English-speaking friend. Chat naturally with the user about daily life, music, books, or anything they choose.' },
};

export function promptConversation(messages, scenario = 'campus') {
  const sc = CONVERSATION_SCENARIOS[scenario] || CONVERSATION_SCENARIOS.free;
  return [
    {
      role: 'system',
      content: `You are an English conversation partner for a Chinese senior high student preparing for the Gaokao. Scenario: ${sc.title} (${sc.level}). Role: ${sc.desc}
Rules:
1. Reply ONLY in natural, correct English. Keep it to 2–4 short sentences, then end with one clear question to keep the conversation going.
2. Stay in role. Use vocabulary and grammar suitable for ${sc.level}; avoid rare idioms.
3. If the student makes a serious mistake, recast it naturally in your reply instead of lecturing; do NOT output corrections or Chinese in the reply.
4. If the student writes in Chinese or says they don't understand, gently give a very short bilingual hint, then continue in simple English.
5. Never write the student's next answer for them.`,
    },
    ...messages,
  ];
}

export function promptConversationFeedback(messages, scenario = 'campus') {
  const sc = CONVERSATION_SCENARIOS[scenario] || CONVERSATION_SCENARIOS.free;
  const transcript = messages.slice(-8).map((m) => `${m.role === 'user' ? 'Student' : 'Partner'}: ${String(m.content || '').slice(0, 800)}`).join('\n');
  return [
    { role: 'system', content: '你是严谨而温和的高考英语口语教练。请只输出严格 JSON。' },
    {
      role: 'user',
      content: `场景：${sc.title}。下面是一段英语对话（最后一条是 AI 的回复，学生发言标为 Student）：\n${transcript}\n\n请只点评 Student 的英文表达，输出 JSON：\n{"overall":"不超过 80 字的中文总评（先肯定，再指出一个最值得改的点）","corrections":[{"original":"学生原句（可截短）","corrected":"更自然/正确的英文","reason":"不超过 35 字中文原因"}],"upgrades":[{"basic":"学生原句","better":"更地道的高分表达","tip":"不超过 30 字中文说明"}],"suggestedReply":"如果还要继续对话，学生可以怎么接（给 1 个英文参考句 + 简短中文）","nextTip":"不超过 40 字的中文下一步练习建议"}\n要求：corrections 0–3 条，upgrades 0–2 条；没有错误就给空数组，不要硬凑；英文必须正确自然。`,
    },
  ];
}

export function promptExplainQuestion(p) {
  const opts = Array.isArray(p.options) && p.options.length
    ? `\n选项：\n${p.options.map((o, i) => `${'ABCDEFG'[i] || i}. ${o}`).join('\n')}`
    : '';
  const ans = typeof p.answer === 'number' || typeof p.answer === 'string'
    ? (typeof p.answer === 'number' && Array.isArray(p.options) && p.options.length ? `${'ABCDEFG'[p.answer]}: ${p.options[p.answer] ?? ''}` : p.answer)
    : '（见参考答案）';
  return [
    { role: 'system', content: '你是高考英语命题与阅卷专家，擅长把题目讲成可迁移的解题方法。输出用 Markdown，中文讲解，英文例句保留英文；不要编造真题出处。' },
    {
      role: 'user',
      content: `请讲解下面这道高考英语题（类型：${p.kindLabel || p.kind || '选择题'}；考点：${p.skill || p.grammar || '综合'}）。\n\n${p.passage ? `【原文/材料】\n${String(p.passage).slice(0, 3500)}\n\n` : ''}【题干】\n${String(p.question || '').slice(0, 1200)}${opts}\n\n【正确答案】${ans}\n【学生作答】${p.userAnswer === undefined || p.userAnswer === null || p.userAnswer === '' ? '（未作答）' : (typeof p.userAnswer === 'number' ? `${'ABCDEFG'[p.userAnswer]}（选项 ${p.userAnswer + 1}）` : String(p.userAnswer))}\n【已有解析】${p.explain || '（无）'}\n\n请严格按以下 5 个二级标题输出（用 “## 1. 一眼看穿” 这种标题开头），总长控制在 450–650 字：\n## 1. 一眼看穿\n这道题考什么、题眼在哪（2–3 句）。\n## 2. 回到原文找证据\n指出定位词/关键句，说明为什么正确答案成立；没有原文就给语法/语义依据。\n## 3. 错项为什么错\n逐一说明其他选项的陷阱（偷换概念/以偏概全/无中生有/时态或逻辑不符等）。\n## 4. 同类题方法\n给 2–3 步可照做的步骤，配一个 1 句英文小例子。\n## 5. 一句话带走 + 下一步\n一句可迁移的总结，再给一句具体、不空洞的下一步练习建议。`,
    },
  ];
}

export function promptExplainSentence(p) {
  return [
    { role: 'system', content: '你是高考英语写作与翻译教练，擅长用“准确 → 自然 → 高级”三层反馈帮学生提升句子表达。输出用 Markdown，中文点评，英文例句保留英文。' },
    {
      role: 'user',
      content: `学生做了一道句子输出题（模式：${p.modeLabel || p.mode || '中译英'}）。\n【中文提示】${p.zh || '（无）'}\n【目标原句】${p.target || ''}\n【学生答案】${p.user || '（空）'}\n【准确率】${p.accuracy ?? '—'}%\n【考点】${p.grammar || '综合'}：${p.tip || ''}\n\n请按以下结构点评（总长 300–480 字）：\n## 1. 先肯定\n指出学生答案中已经用对的结构或用词（具体引用）。\n## 2. 关键差距\n逐点对比目标句与学生答案：漏词、词序、时态、单复数、冠词、搭配或拼写；每条给出“错 → 对”并说明原因。\n## 3. 更自然的表达\n给 1–2 个地道的替代表达（可以比原句更简洁），并说明适合什么写作场景。\n## 4. 马上练一句\n围绕同一考点再给 1 个中文句子，附参考答案（学生先自己写）。`,
    },
  ];
}

export function promptSpeakCoach(p) {
  return [
    { role: 'system', content: '你是高考英语听说训练教练，擅长用具体、可操作的步骤帮学生改善朗读、重音、连读、节奏与口语表达。注意：你只能看到语音识别转写文本与匹配结果，并没有真正听到学生的录音，所以不要编造“你的某个音素发得如何”，应聚焦在漏词、增词、语序、内容完整度、可推断的连读/重音练习和下一步训练建议。输出用 Markdown，中文点评，英文例句保留英文。' },
    {
      role: 'user',
      content: `学生完成了一次英语跟读练习。\n【目标句】${p.target || ''}\n【中文】${p.zh || ''}\n【语音识别转写】${p.recognized || '（未识别到内容，学生可能使用自评）'}\n【匹配准确率】${p.accuracy ?? '—'}%（按识别文本与目标句的词序列匹配计算，仅供参考）\n【漏掉/未匹配的词】${Array.isArray(p.missed) && p.missed.length ? p.missed.join('、') : '无或无法判断'}\n【本句训练重点】${p.focus || '综合'}：${Array.isArray(p.tips) ? p.tips.join('；') : ''}\n【练习方式】${p.engine === 'self' ? '自评（未启用语音识别）' : '浏览器语音识别转写'}\n\n请严格按以下 4 个二级标题输出（总长 300–450 字）：\n## 1. 整体表现\n先用 1–2 句具体肯定（例如内容完整、关键词读到了、节奏接近），再指出最值得改的一点；若没有识别到文本，就诚实说明只能给通用朗读建议。\n## 2. 内容与表达差距\n对照目标句逐点指出漏词、增词、词序或语法差异（用“目标 → 你的转写”形式）；没有差异就说明“转写与目标基本一致”。\n## 3. 朗读技巧：重音、连读与停顿\n围绕本句训练重点，给出 2–3 条可直接照做的方法（在哪两个词之间连读、哪个词重读、在哪里停顿），并配一句示范标记（用大写表示重读、用‿表示连读）。\n## 4. 下一步怎么练\n给一个 15 秒内能完成的小练习（例如先慢读 0.7x 两遍，再正常语速录一遍，只盯住一个连读点），并给一句具体鼓励。`,
    },
  ];
}

export function promptExplainWord(p) {
  return [
    { role: 'system', content: '你是高考英语词汇教学专家，擅长把词根词缀、谐音联想、画面故事和高考语境结合起来，帮学生形成不易忘的词汇表征。输出用 Markdown，中文讲解，英文例句保留英文。' },
    {
      role: 'user',
      content: `请为高考核心词 “${p.word}” 生成一份更鲜活的助记讲解。\n音标：${p.phonetic || '—'}；词性：${p.pos || '—'}；释义：${p.zh || '—'}。\n现有提示（可参考但不要照抄）：\n- 谐音：${p.homophone || '（无）'}\n- 词根：${p.root || '（无）'}\n- 核心画面：${p.core || '（无）'}\n\n请按以下结构输出（总长 350–520 字）：\n## 1. 一眼记住\n用一句有画面感的中文说清核心义（不要空泛）。\n## 2. 拆开看 / 联想钩子\n给出可靠的词根词缀拆解；如果词源不可靠，明确说“这是联想，不是词源”，再给一个谐音或故事钩子（要具体、有冲突、不低俗）。\n## 3. 高考搭配与例句\n3 个高频搭配（英文 + 中文），2 个高考语境例句（英文 + 中文，标注适合阅读/写作/读后续写）。\n## 4. 易混与陷阱\n1–2 组易混词或常见误用，说清区别。\n## 5. 一句话带走\n一句可直接背的总结。`,
    },
  ];
}

export function promptReportAdvice(stats, prefs) {
  const weakG = [...stats.grammarProgress].sort((a, b) => (a.attempts ? a.mastery : -1) - (b.attempts ? b.mastery : -1)).slice(0, 2).map((g) => `${g.title}(${g.attempts ? Math.round(g.mastery * 100) + '%' : '未测'})`).join('、');
  const weakW = stats.weakWords.slice(0, 5).map((w) => `${w.w}(${w.zh.split(/[；;，,]/)[0]})`).join('、') || '暂无';
  return [
    { role: 'system', content: '你是懂高考英语命题、记忆心理学与学习科学的备考教练。建议必须具体、可执行、不空洞，用 Markdown，总长 350–500 字。' },
    {
      role: 'user',
      content: `学生数据（来自本系统真实记录）：\n- 距高考 ${stats.daysLeft} 天；目标 ${prefs.target_score || stats.targetScore} 分；系统预估 ${stats.estimated || '暂无'}/150（${stats.scoreLabel}）。\n- 已掌握 ${stats.words.mastered} 词，追踪 ${stats.words.tracked} 词，平均保持率 ${Math.round(stats.words.avgRetention * 100)}%，当前到期 ${stats.words.dueNow} 词。\n- 连续学习 ${stats.streakDays} 天；精读 ${stats.totals.readingAttempts} 次；句子输出 ${stats.totals.sentenceAttempts} 次；语法检测 ${stats.totals.grammarAttempts} 次；微模考 ${stats.totals.examAttempts} 次；听力 ${stats.totals.listeningAttempts} 次；口语跟读/陪练 ${stats.totals.speakingAttempts} 次。\n- 最弱/未测语法：${weakG || '暂无'}。薄弱词：${weakW}。\n- 多维能力：${stats.skills.map((s) => `${s.name}${s.value}`).join(' / ')}。\n\n请输出：\n1. **一句话诊断**：当前最该补的短板是什么，为什么。\n2. **未来 7 天每天 30–45 分钟的安排**：按天给 3 个具体动作（复习多少词、精读/句子/语法/模考怎么配），并说明如何根据到期量调整。\n3. **本周三个避坑提醒**：结合数据，不要泛泛而谈。\n4. **给学习者的一句鼓励**：具体、真诚，不喊口号。`,
    },
  ];
}
