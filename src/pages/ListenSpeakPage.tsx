import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Headphones, Mic, MicOff, Play, Pause, Square, RotateCcw, Volume2, Eye, EyeOff, CheckCircle2, XCircle, ArrowRight, Sparkles,
  Clock3, Target, MessageCircle, Send, Loader2, AlertCircle, KeyRound, Gauge, Lightbulb, CheckCheck, Languages, Trophy, AudioLines,
} from 'lucide-react';
import { apiGet, apiPost, apiStream, speakText, stopSpeak, tokenize, refreshShell } from '../api';
import { useAuth } from '../auth';
import { Loading, PageHead, Badge, Ring, Bar, useToast } from '../components/ui';
import AiExplainModal from '../components/AiExplainModal';
import { useSpeechRecognition, speakSequence, pauseSpeech, resumeSpeech, evaluateReadAloud } from '../speech';
import { SCENARIOS } from '../scenarios';

type Tab = 'listening' | 'read' | 'roleplay';
const TABS: { id: Tab; label: string; sub: string; icon: any }[] = [
  { id: 'listening', label: '听力训练', sub: '8 篇 · 24 题', icon: Headphones },
  { id: 'read', label: '跟读训练', sub: '12 句 · 语音评分', icon: Mic },
  { id: 'roleplay', label: 'AI 陪练', sub: '5 个场景 · 语音对话', icon: MessageCircle },
];
const SPEAKER_LABEL: Record<string, string> = { M: '男', W: '女', A: 'A', B: 'B' };

export default function ListenSpeakPage() {
  const nav = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [sp, setSp] = useSearchParams();
  const initialTab = (['listening', 'read', 'roleplay'].includes(String(sp.get('tab'))) ? String(sp.get('tab')) : 'listening') as Tab;
  const [tab, setTab] = useState<Tab>(initialTab);
  const [license, setLicense] = useState<any>(null);
  const [listData, setListData] = useState<any>(null);
  const [speakData, setSpeakData] = useState<any>(null);
  const sr = useSpeechRecognition();
  const cancelAudioRef = useRef<(() => void) | null>(null);
  const [aiBody, setAiBody] = useState<any>(null);
  const [aiTitle, setAiTitle] = useState('AI 点评');

  const refreshListening = useCallback(async () => { const d = await apiGet('/api/listening/items'); setListData(d); return d; }, []);
  const refreshSpeaking = useCallback(async () => { const d = await apiGet('/api/speaking/items'); setSpeakData(d); return d; }, []);

  const stopAllAudio = useCallback(() => { cancelAudioRef.current?.(); cancelAudioRef.current = null; stopSpeak(); sr.abort(); sr.clearError(); }, [sr]);

  useEffect(() => {
    refreshListening().catch((e) => toast(e.message));
    refreshSpeaking().catch((e) => toast(e.message));
    apiGet('/api/settings').then((s) => setLicense(s.license)).catch(() => {});
    return () => { cancelAudioRef.current?.(); stopSpeak(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => { try { sr.abort(); } catch { /* ignore */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const switchTab = (t: Tab) => {
    if (t === tab) return;
    stopAllAudio(); stopSpeak();
    setTab(t);
    const next = new URLSearchParams(sp); next.set('tab', t); setSp(next, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ============================== 听力训练 ============================== */
  const [itemId, setItemId] = useState('');
  const [detail, setDetail] = useState<any>(null);
  const [detailErr, setDetailErr] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [listRes, setListRes] = useState<any>(null);
  const [listBusy, setListBusy] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [rate, setRate] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [activeLine, setActiveLine] = useState(-1);
  const questionRef = useRef<HTMLDivElement>(null);

  const openItem = useCallback(async (id: string) => {
    cancelAudioRef.current?.(); cancelAudioRef.current = null; stopSpeak();
    setItemId(id); setDetail(null); setDetailErr(''); setDetailLoading(true);
    setAnswers({}); setListRes(null); setShowScript(false); setPlaying(false); setPaused(false); setActiveLine(-1);
    try { const d = await apiGet(`/api/listening/items/${id}`); setDetail(d); }
    catch (e: any) { setDetailErr(e.message); }
    finally { setDetailLoading(false); }
  }, []);

  useEffect(() => {
    if (tab !== 'listening' || !listData || itemId) return;
    const rec = listData.items.find((i: any) => i.recommended) || listData.items[0];
    if (rec) openItem(rec.id);
  }, [tab, listData, itemId, openItem]);

  const playListAudio = () => {
    if (!detail) return;
    if (playing) {
      if (paused) { resumeSpeech(); setPaused(false); } else { pauseSpeech(); setPaused(true); }
      return;
    }
    cancelAudioRef.current?.(); stopSpeak();
    const lines = detail.lines.map((l: any, i: number) => ({ text: l.en, pitch: l.speaker === 'W' || l.speaker === 'B' ? 0.92 : 1.04, voice: l.speaker === 'W' || l.speaker === 'B' ? 1 : 0, rate: i === 0 ? 0.96 : 1 }));
    setPaused(false); setPlaying(true);
    cancelAudioRef.current = speakSequence(lines, {
      rate,
      onLine: (i) => setActiveLine(i),
      onEnd: () => { setPlaying(false); setPaused(false); setActiveLine(-1); cancelAudioRef.current = null; },
    });
  };
  const stopListAudio = () => { cancelAudioRef.current?.(); cancelAudioRef.current = null; stopSpeak(); setPlaying(false); setPaused(false); setActiveLine(-1); };

  const submitList = async () => {
    if (!detail || listRes) return;
    const total = detail.questions.length;
    if (Object.keys(answers).length < total) { toast(`还有 ${total - Object.keys(answers).length} 题没选`); return; }
    setListBusy(true);
    try {
      const res = await apiPost(`/api/listening/items/${detail.id}/submit`, { answers: detail.questions.map((_: any, i: number) => answers[i] ?? -1), durationMs: 0 });
      if (res.total && res.score / res.total >= 0.6) window.dispatchEvent(new CustomEvent('pet:cheer'));
      setListRes(res); setShowScript(true); stopListAudio();
      try { await refreshListening(); } catch { /* ignore */ }
      toast(`听力得分 ${res.score}/${res.total}，+${res.xpEarned} XP`, res.score === res.total ? 'success' : 'info');
      refreshShell();
      setTimeout(() => questionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (e: any) { toast(e.message || '提交失败'); } finally { setListBusy(false); }
  };
  const retakeList = () => { setAnswers({}); setListRes(null); setShowScript(false); setActiveLine(-1); };

  const openListAi = (qi: number) => {
    if (!detail || !listRes) return;
    const q = detail.questions[qi]; const d = listRes.details[qi];
    setAiBody({
      kind: 'question', kindLabel: `听力 · ${detail.type}`, skill: detail.scene,
      passage: detail.lines.map((l: any) => `${l.speaker}: ${l.en}`).join('\n'),
      question: q.q, options: q.options, answer: d.answer, userAnswer: d.chosen >= 0 ? d.chosen : '', explain: d.explain,
    });
    setAiTitle(`AI 讲解 · 听力 ${detail.title}`);
  };

  /* ============================== 跟读训练 ============================== */
  const [readId, setReadId] = useState('');
  const [readResult, setReadResult] = useState<any>(null);
  const [readBusy, setReadBusy] = useState(false);
  const [readError, setReadError] = useState('');
  const readStartRef = useRef(0);
  const readItems: any[] = speakData?.items || [];
  const readItem = readItems.find((x) => x.id === readId) || null;
  useEffect(() => { if (tab === 'read' && speakData && !readId && readItems.length) setReadId(readItems[0].id); }, [tab, speakData, readId, readItems.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectRead = (id: string) => {
    if (id === readId) return;
    stopAllAudio(); stopSpeak(); setReadId(id); setReadResult(null); setReadError('');
  };

  const finishRead = async (text: string, durationMs: number, engine: 'speech' | 'self', selfAcc?: number) => {
    if (!readItem) return;
    let ev: any; let acc: number; let wpm = 0;
    if (engine === 'speech') {
      ev = evaluateReadAloud(readItem.en, text);
      acc = ev.accuracy;
      const words = tokenize(readItem.en).length;
      wpm = Math.round(Math.min(220, words / Math.max(durationMs / 60000, 0.08)) * 10) / 10;
    } else {
      acc = selfAcc || 70; ev = evaluateReadAloud(readItem.en, '');
      ev = { ...ev, accuracy: acc, matched: ev.targetWords.map(() => true), missed: [] };
    }
    const result = { ...ev, accuracy: acc, wpm, recognized: text, engine, durationMs, targetWpm: readItem.targetWpm };
    if (acc >= 85) window.dispatchEvent(new CustomEvent('pet:cheer'));
    setReadResult(result); setReadError(''); setReadBusy(true);
    try {
      const res = await apiPost('/api/speaking/read', { sentenceId: readItem.id, accuracy: acc, wpm, recognized: text, engine, durationMs });
      setReadResult((r: any) => ({ ...r, xpEarned: res.xpEarned }));
      if (acc >= 85) toast('跟读很稳！继续保持这个节奏', 'success');
      refreshSpeaking().catch(() => {}); refreshShell();
    } catch (e: any) { toast(e.message || '记录跟读成绩失败'); }
    finally { setReadBusy(false); }
  };

  const startRead = () => {
    if (!readItem || !sr.supported) return;
    stopSpeak(); setReadError(''); readStartRef.current = Date.now();
    const ok = sr.start({ onFinal: (text) => finishRead(text, Date.now() - readStartRef.current, 'speech') });
    if (!ok) setReadError('无法启动语音识别，请检查浏览器权限或使用下方“跟读自评”。');
  };
  const selfRead = (acc: number) => { if (!readItem) return; stopSpeak(); finishRead('', 0, 'self', acc); };
  const openReadAi = () => {
    if (!readItem || !readResult) return;
    setAiBody({ kind: 'speaking', target: readItem.en, zh: readItem.zh, recognized: readResult.recognized, accuracy: readResult.accuracy, missed: readResult.missed, focus: readItem.focus, tips: readItem.tips, engine: readResult.engine });
    setAiTitle(`AI 点评 · ${readItem.tag}`);
  };

  /* ============================== AI 陪练 ============================== */
  const [scenarioId, setScenarioId] = useState('campus');
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
  const rpKey = (sc: string) => `eng_rp_v1_${user?.username || 'guest'}_${sc}`;
  const loadRp = (sc: string) => { try { const raw = localStorage.getItem(rpKey(sc)); if (raw) { const arr = JSON.parse(raw); if (Array.isArray(arr) && arr.length) return arr; } } catch { /* ignore */ } const s = SCENARIOS.find((x) => x.id === sc) || SCENARIOS[0]; return [{ role: 'assistant', content: s.opening }]; };
  const [rpMsgs, setRpMsgs] = useState<any[]>(() => loadRp('campus'));
  const [rpInput, setRpInput] = useState('');
  const [rpBusy, setRpBusy] = useState(false);
  const [feedback, setFeedback] = useState<any>(null);
  const [fbBusy, setFbBusy] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const rpAbort = useRef<AbortController | null>(null);
  const rpScroll = useRef<HTMLDivElement>(null);
  const rpStartRef = useRef(Date.now());
  const autoSpeakRef = useRef(autoSpeak); autoSpeakRef.current = autoSpeak;

  useEffect(() => { const el = rpScroll.current; if (el) el.scrollTop = el.scrollHeight; }, [rpMsgs, feedback]);
  useEffect(() => () => { rpAbort.current?.abort(); stopSpeak(); }, []);
  const saveRp = (sc: string, list: any[]) => { try { localStorage.setItem(rpKey(sc), JSON.stringify(list.slice(-30))); } catch { /* ignore */ } };

  const switchScenario = (id: string) => {
    if (id === scenarioId || rpBusy) return;
    sr.abort(); stopSpeak(); rpAbort.current?.abort(); saveRp(scenarioId, rpMsgs);
    setScenarioId(id); setRpMsgs(loadRp(id)); setFeedback(null); setRpInput('');
  };
  const resetRp = () => {
    if (rpBusy) return;
    if (rpMsgs.length > 1 && !window.confirm('重新开始这个场景的口语陪练？')) return;
    sr.abort(); stopSpeak(); rpAbort.current?.abort();
    const fresh = [{ role: 'assistant', content: scenario.opening }];
    setRpMsgs(fresh); saveRp(scenarioId, fresh); setFeedback(null); setRpInput('');
  };
  const sendRp = async (text?: string) => {
    const content = (text ?? rpInput).trim();
    if (!content || rpBusy) return;
    const base = [...rpMsgs, { role: 'user', content }];
    setRpMsgs([...base, { role: 'assistant', content: '' }]); setRpInput(''); setFeedback(null); setRpBusy(true); sr.abort(); stopSpeak();
    const ctrl = new AbortController(); rpAbort.current = ctrl; let acc = '';
    await apiStream('/api/ai/chat', { mode: 'conversation', scenario: scenarioId, messages: base }, {
      onDelta: (delta) => { acc += delta; setRpMsgs((list) => { const copy = [...list]; copy[copy.length - 1] = { role: 'assistant', content: acc }; return copy; }); },
      onError: (msg) => { toast(msg); setRpMsgs((list) => { const copy = [...list]; if (!copy[copy.length - 1].content) copy[copy.length - 1] = { role: 'assistant', content: `（${msg}）` }; return copy; }); },
    }, ctrl.signal);
    if (acc.trim()) { saveRp(scenarioId, [...base, { role: 'assistant', content: acc }]); if (autoSpeakRef.current) speakText(acc); }
    setRpBusy(false); rpAbort.current = null;
  };
  const startRpMic = () => {
    if (rpBusy) return;
    if (sr.listening) { sr.stop(); return; }
    stopSpeak();
    const ok = sr.start({ onFinal: (text) => { if (text.trim()) sendRp(text); } });
    if (!ok) toast('当前浏览器无法使用语音识别，请直接打字继续对话');
  };
  const askFeedback = async () => {
    if (fbBusy || rpBusy) return;
    if (rpMsgs.length < 2) { toast('先说一句，再请 AI 教练点评'); return; }
    setFbBusy(true);
    try {
      const r = await apiPost('/api/ai/feedback', { scenario: scenarioId, messages: rpMsgs });
      setFeedback(r);
      try {
        const done = await apiPost('/api/speaking/roleplay/complete', { scenario: scenarioId, durationMs: Date.now() - rpStartRef.current });
        if (done.xpEarned > 0) toast(`陪练记录成功，+${done.xpEarned} XP`, 'success'); else toast('已经完成本轮点评，今日陪练 XP 已达 3 次上限');
        refreshSpeaking().catch(() => {}); refreshShell();
      } catch { /* ignore record error */ }
    } catch (e: any) { toast(e.message || '点评失败'); } finally { setFbBusy(false); }
  };

  const licActive = !!license?.active;
  const stopSpeakAll = () => { stopSpeak(); sr.abort(); };

  return (
    <div className="listen-page">
      <PageHead
        title="听说训练"
        sub="先听再跟读，敢开口：8 篇高考风格听力（24 题）+ 12 句跟读（语音评分与漏词标注）+ 5 个场景 AI 语音陪练。听力与跟读的基础功能无需授权，AI 陪练与 AI 点评需系统注册码。"
        actions={<div className="listen-top-badge"><Badge tone="violet"><Headphones size={12} /> {listData?.items?.length || 8} 篇听力</Badge><Badge tone="coral"><Mic size={12} /> {speakData?.items?.length || 12} 句跟读</Badge></div>}
      />

      <div className="tutor-tabs listen-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => switchTab(t.id)}>
            <t.icon size={16} /> {t.label} <small>{t.sub}</small>
          </button>
        ))}
      </div>

      {/* ============================== 听力训练 ============================== */}
      {tab === 'listening' && (
        <div className="listen-layout mt-3">
          <aside className="listen-side card">
            <div className="row between">
              <div className="card-title"><Headphones size={17} /> 听力材料</div>
              {listData?.stats && <span className="badge badge-green">完成 {listData.stats.itemsDone}/{listData.stats.totalItems}</span>}
            </div>
            <div className="card-sub">短对话 / 长对话 / 独白，全部按高考听力常见场景编写；先听再作答，提交后可逐句精听。</div>
            {listData?.stats && (
              <div className="listen-mini-stats">
                <div><b>{listData.stats.attempts}</b><span>练习次数</span></div>
                <div><b>{listData.stats.avgBestAccuracy === null ? '—' : `${Math.round(listData.stats.avgBestAccuracy * 100)}%`}</b><span>最佳平均正确率</span></div>
              </div>
            )}
            <div className="listen-list">
              {(listData?.items || []).map((it: any) => (
                <button key={it.id} className={`listen-item ${itemId === it.id ? 'active' : ''}`} onClick={() => openItem(it.id)}>
                  <span className="li-type">{it.type}</span>
                  <span className="li-body">
                    <span className="li-title">{it.titleZh} <i>{it.title}</i></span>
                    <span className="li-meta">{it.scene} · {it.level} · {it.questionCount} 题 · {it.minutes} 分钟</span>
                  </span>
                  <span className="li-right">
                    {it.recommended && <em>推荐</em>}
                    {it.bestScore !== null ? <b>{it.bestScore}/{it.questionCount}</b> : <small>未练</small>}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <div className="grid" style={{ gap: 14 }}>
            {detailLoading && <div className="card"><Loading text="正在准备听力材料…" /></div>}
            {detailErr && <div className="card">加载失败：{detailErr}</div>}
            {!detailLoading && !detailErr && !detail && <div className="card"><Loading text="请选择左侧一篇听力" /></div>}
            {detail && (
              <>
                <div className="card listen-stage">
                  <div className="row between wrap" style={{ gap: 8 }}>
                    <div>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <Badge tone="coral">{detail.type}</Badge><Badge tone="violet">{detail.scene}</Badge><Badge>{detail.level}</Badge><Badge>{detail.accent}</Badge>
                      </div>
                      <div className="listen-title">{detail.titleZh} <span>{detail.title}</span></div>
                      <div className="small muted" style={{ marginTop: 4 }}>约 {detail.words} 词 · {detail.questions.length} 题 · 建议先完整听 1–2 遍再作答</div>
                    </div>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <select className="input listen-rate" value={rate} onChange={(e) => setRate(Number(e.target.value))} disabled={playing} title="语速">
                        <option value={0.75}>语速 0.75x</option><option value={0.9}>语速 0.9x</option><option value={1}>语速 1.0x</option><option value={1.15}>语速 1.15x</option>
                      </select>
                      <button className={`btn btn-primary ${playing && !paused ? 'is-playing' : ''}`} onClick={playListAudio}>
                        {playing ? (paused ? <Play size={15} /> : <Pause size={15} />) : <Volume2 size={15} />} {playing ? (paused ? '继续' : '暂停') : '播放全文'}
                      </button>
                      {playing && <button className="btn btn-ghost" onClick={stopListAudio}><Square size={14} /> 停止</button>}
                      <button className="btn btn-ghost" onClick={() => setShowScript((v) => !v)}>{showScript ? <EyeOff size={14} /> : <Eye size={14} />} {showScript ? '隐藏原文' : '显示原文'}</button>
                    </div>
                  </div>

                  <div className="listen-warmup">
                    <div className="lw-head"><Lightbulb size={15} /> 听前预测</div>
                    <div className="small">{detail.warmup}</div>
                    <div className="lw-keys">
                      {detail.keywords.map((k: string) => <button key={k} className="chip chip-btn" onClick={() => speakText(k, 0.85)}><Volume2 size={11} /> {k}</button>)}
                    </div>
                  </div>

                  {showScript ? (
                    <div className="listen-lines">
                      {detail.lines.map((l: any, i: number) => (
                        <div key={i} className={`listen-line ${activeLine === i && playing ? 'speaking' : ''}`}>
                          <button className="icon-btn" onClick={() => speakText(l.en, 0.9)} title="朗读本句"><Volume2 size={14} /></button>
                          <span className={`line-spk spk-${l.speaker}`}>{SPEAKER_LABEL[l.speaker] || l.speaker}</span>
                          <div className="grow"><div className="line-en">{l.en}</div><div className="line-zh">{l.zh}</div></div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="listen-hidden">
                      <AudioLines size={22} />
                      <div><b>原文已隐藏</b><span>先靠耳朵抓关键词；提交答案后会自动显示原文，也可以点右上角“显示原文”对照精听。</span></div>
                    </div>
                  )}
                </div>

                <div className="card listen-quiz" ref={questionRef}>
                  <div className="row between wrap">
                    <div>
                      <div className="card-title"><Target size={17} /> 听力检测 <span className="small muted" style={{ fontWeight: 400 }}>· {detail.questions.length} 题</span></div>
                      <div className="card-sub">先听完整音频，再选答案；每题都给出原文依据与错项分析。</div>
                    </div>
                    {listRes ? (
                      <div className="quiz-result-head">
                        <Ring value={listRes.total ? listRes.score / listRes.total : 0} size={78} stroke={8} color={listRes.score === listRes.total ? 'var(--green)' : listRes.score / listRes.total >= 0.6 ? 'var(--amber)' : 'var(--red)'}>
                          <div><div className="ring-num" style={{ fontSize: 23 }}>{listRes.score}/{listRes.total}</div><div className="ring-cap">得分</div></div>
                        </Ring>
                        <div><div className="strong" style={{ fontSize: 16 }}>{listRes.score === listRes.total ? '全对，耳朵很稳！' : listRes.score / listRes.total >= 0.6 ? '大意抓住了，细节再抠一下' : '建议先看原文精听，再重听一遍'}</div><div className="small muted">+{listRes.xpEarned} XP</div></div>
                      </div>
                    ) : <span className="small muted">{Object.keys(answers).length}/{detail.questions.length} 已作答</span>}
                  </div>

                  <div className="quiz-list">
                    {detail.questions.map((q: any, qi: number) => {
                      const d = listRes?.details?.[qi];
                      const chosen = answers[qi];
                      return (
                        <div key={qi} className={`quiz-item ${d ? (d.correct ? 'is-right' : 'is-wrong') : ''}`}>
                          <div className="quiz-q"><span className="quiz-qno">{qi + 1}</span><span>{q.q}</span></div>
                          <div className="quiz-options">
                            {q.options.map((opt: string, oi: number) => {
                              const selected = chosen === oi; const isAnswer = d && d.answer === oi; const wrongPick = d && selected && !d.correct;
                              return (
                                <button key={oi} className={`quiz-opt ${selected ? 'selected' : ''} ${isAnswer ? 'correct' : ''} ${wrongPick ? 'wrong' : ''}`} disabled={!!listRes} onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}>
                                  <span className="opt-letter">{String.fromCharCode(65 + oi)}</span><span className="opt-text">{opt}</span>
                                  {isAnswer && <CheckCircle2 size={17} />}{wrongPick && <XCircle size={17} />}
                                </button>
                              );
                            })}
                          </div>
                          {d && (
                            <div className={`quiz-explain ${d.correct ? 'right' : 'wrong'}`}>
                              <div><b>{d.correct ? '答对了。' : `正确答案：${String.fromCharCode(65 + d.answer)}。`}</b>{d.explain}</div>
                              <button className="ai-inline-btn" onClick={() => openListAi(qi)}><Sparkles size={13} /> AI 再讲一遍：原文依据与错项陷阱</button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="quiz-foot">
                    {listRes ? (
                      <>
                        <button className="btn btn-ghost" onClick={retakeList}><RotateCcw size={15} /> 再练一次</button>
                        <button className="btn btn-soft" onClick={() => { setShowScript(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Volume2 size={15} /> 看原文逐句精听</button>
                        <button className="btn btn-primary" onClick={() => switchTab('read')}>去跟读训练 <ArrowRight size={15} /></button>
                      </>
                    ) : (
                      <>
                        <span className="small muted">还有 {detail.questions.length - Object.keys(answers).length} 题未作答；交卷后可看原文与解析</span>
                        <button className="btn btn-primary btn-lg" disabled={listBusy || Object.keys(answers).length < detail.questions.length} onClick={submitList}>{listBusy ? '正在判分…' : '提交听力答案'} <ArrowRight size={16} /></button>
                      </>
                    )}
                  </div>
                </div>

                <div className="card card-soft">
                  <div className="card-title"><Lightbulb size={17} /> 这篇听力的抓分点</div>
                  <div className="listen-tips mt-2">{(detail.tips || []).map((t: string, i: number) => <div key={i}><span>{i + 1}</span><p>{t}</p></div>)}</div>
                  <div className="listen-vocab mt-2">
                    {(detail.vocabulary || []).map((v: any) => <button key={v.w} className="chip chip-btn" onClick={() => speakText(v.w, 0.85)}><Volume2 size={11} /> <b>{v.w}</b> {v.zh}</button>)}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================== 跟读训练 ============================== */}
      {tab === 'read' && (
        <div className="read-layout mt-3">
          <aside className="listen-side card">
            <div className="row between">
              <div className="card-title"><Mic size={17} /> 跟读句库</div>
              {speakData?.stats && <span className="badge badge-violet">已练 {speakData.stats.sentencesTried}/{speakData.stats.totalSentences}</span>}
            </div>
            <div className="card-sub">先听示范，再点麦克风朗读；系统按识别文本给出匹配度与漏词，AI 可基于转写给朗读建议。</div>
            {speakData?.stats && (
              <div className="listen-mini-stats">
                <div><b>{speakData.stats.readAttempts}</b><span>跟读次数</span></div>
                <div><b>{speakData.stats.avgAccuracy === null ? '—' : `${Math.round(speakData.stats.avgAccuracy)}%`}</b><span>平均匹配度</span></div>
                <div><b>{speakData.stats.bestAccuracy === null ? '—' : `${Math.round(speakData.stats.bestAccuracy)}%`}</b><span>最佳</span></div>
              </div>
            )}
            <div className="listen-list">
              {readItems.map((it: any) => (
                <button key={it.id} className={`listen-item ${readId === it.id ? 'active' : ''}`} onClick={() => selectRead(it.id)}>
                  <span className="li-type si-speak"><Mic size={13} /></span>
                  <span className="li-body">
                    <span className="li-title">{it.tag} <i>{it.level}</i></span>
                    <span className="li-meta">{it.en}</span>
                  </span>
                  <span className="li-right">{it.best !== null ? <b>{Math.round(it.best)}%</b> : <small>未练</small>}</span>
                </button>
              ))}
            </div>
          </aside>

          <div className="grid" style={{ gap: 14 }}>
            {!readItem ? <div className="card"><Loading text="正在准备跟读句库…" /></div> : (
              <>
                <div className="card read-card">
                  <div className="row between wrap" style={{ gap: 8 }}>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <Badge tone="coral">{readItem.tag}</Badge><Badge tone="violet">{readItem.level}</Badge><Badge><Gauge size={12} /> 目标 {readItem.targetWpm} WPM</Badge>{readItem.best !== null && <Badge tone="green">最佳 {Math.round(readItem.best)}%</Badge>}
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => speakText(readItem.en, 0.9)}><Volume2 size={14} /> 示范 0.9x</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => speakText(readItem.en, 0.68)}><Volume2 size={14} /> 慢速 0.7x</button>
                    </div>
                  </div>

                  <div className="read-sentence" lang="en">
                    {readResult && readResult.engine === 'speech'
                      ? (() => { let wi = 0; return readItem.en.split(/([A-Za-z][A-Za-z'’-]*)/g).map((p: string, idx: number) => { if (/^[A-Za-z]/.test(p)) { const k = wi; wi += 1; return <span key={idx} className={readResult.matched[k] ? 'rw-hit' : 'rw-miss'}>{p}</span>; } return <span key={idx}>{p}</span>; }); })()
                      : readItem.en}
                  </div>
                  <div className="read-zh">{readItem.zh}</div>
                  <div className="read-focus"><b>本句重点：</b>{readItem.focus}</div>

                  <div className="read-controls">
                    <button className={`mic-btn ${sr.listening ? 'is-listening' : ''}`} onClick={sr.listening ? sr.stop : startRead} disabled={!sr.supported || readBusy} title={sr.supported ? '点击开始朗读，读完会自动识别' : '当前浏览器不支持语音识别'}>
                      {sr.listening ? <MicOff size={26} /> : <Mic size={26} />}
                    </button>
                    <div className="grow">
                      <div className="read-cta-title">{sr.listening ? '正在听你朗读… 读完会自动停止' : '点击麦克风，朗读上面的句子'}</div>
                      <div className="small muted">第一次使用需要允许浏览器访问麦克风；推荐 Chrome / Edge。识别的是“说了什么词”，不等同于专业发音评分。</div>
                      {sr.listening && <div className="read-live">“{sr.transcript || sr.interim || '请开始朗读…'}”</div>}
                      {!sr.listening && sr.interim && <div className="read-live">“{sr.interim}”</div>}
                      {(readError || sr.error) && !sr.listening && <div className="speak-error"><AlertCircle size={15} /> {readError || sr.error}</div>}
                    </div>
                  </div>

                  <div className="read-self">
                    <span className="tiny muted">无法使用麦克风？跟读自评：</span>
                    <button className="chip chip-btn" onClick={() => selfRead(90)}>流利完成</button>
                    <button className="chip chip-btn" onClick={() => selfRead(70)}>有点卡顿</button>
                    <button className="chip chip-btn" onClick={() => selfRead(50)}>需要再练</button>
                  </div>
                </div>

                {readItem.tips?.length > 0 && (
                  <div className="card card-soft">
                    <div className="card-title"><Lightbulb size={17} /> 朗读技巧</div>
                    <div className="listen-tips mt-2">{readItem.tips.map((t: string, i: number) => <div key={i}><span>{i + 1}</span><p>{t}</p></div>)}</div>
                  </div>
                )}

                {readResult && (
                  <div className={`card read-result ${readResult.accuracy >= 85 ? 'good' : readResult.accuracy >= 65 ? 'ok' : 'weak'}`}>
                    <div className="sr-head">
                      <Ring value={readResult.accuracy / 100} size={104} stroke={9} color={readResult.accuracy >= 85 ? '#1e9e77' : readResult.accuracy >= 65 ? '#e0a12e' : '#e05a3a'} track="#ede7db">
                        <div><div className="ring-num" style={{ fontSize: 28 }}>{Math.round(readResult.accuracy)}<small style={{ fontSize: 13 }}>%</small></div><div className="ring-cap">文本匹配度</div></div>
                      </Ring>
                      <div className="grow">
                        <div className="sr-title">{readResult.engine === 'self' ? `自评记录：${readResult.accuracy}%` : readResult.accuracy >= 90 ? '几乎一字不差，朗读很稳！' : readResult.accuracy >= 75 ? '主要内容都读到了，再盯住漏词' : '先慢读两遍，把漏掉的词补上'}</div>
                        <div className="sr-meta">
                          <span>方式：{readResult.engine === 'self' ? '自评' : '语音识别转写'}</span>
                          {readResult.engine === 'speech' && <span>语速：{readResult.wpm} WPM（目标 {readResult.targetWpm}）</span>}
                          {readResult.xpEarned > 0 && <span>+{readResult.xpEarned} XP</span>}
                        </div>
                        {readResult.engine === 'speech' && (
                          <div className="read-recognized"><span className="tiny muted">识别到的内容：</span>“{readResult.recognized || '（空）'}”</div>
                        )}
                        {readResult.missed?.length > 0 && (
                          <div className="read-missed"><span className="tiny muted">漏掉 / 未匹配：</span>{readResult.missed.map((w: string, i: number) => <span key={i} className="miss-chip">{w}</span>)}</div>
                        )}
                        <div className="row mt-2" style={{ gap: 8, flexWrap: 'wrap' }}>
                          <button className="btn btn-soft btn-sm" onClick={openReadAi}><Sparkles size={14} /> AI 点评朗读与表达</button>
                          <button className="btn btn-ghost btn-sm" onClick={() => { setReadResult(null); setReadError(''); sr.clearError(); }}><RotateCcw size={14} /> 再读一次</button>
                        </div>
                        <div className="tiny muted" style={{ marginTop: 6 }}>AI 点评只能看到识别转写文本，不会评判真实音色；它会给内容完整度、重音、连读与下一步练习建议。</div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================== AI 语音陪练 ============================== */}
      {tab === 'roleplay' && (
        <div className="conv-layout mt-3">
          <div className="conv-scenarios">
            {SCENARIOS.map((s) => (
              <button key={s.id} className={`conv-scenario ${scenarioId === s.id ? 'active' : ''}`} onClick={() => switchScenario(s.id)}>
                <span className="cs-top"><b>{s.title}</b><Badge tone={scenarioId === s.id ? 'coral' : 'neutral'}>{s.level}</Badge></span>
                <span className="cs-desc">{s.desc}</span>
              </button>
            ))}
            <div className="card card-soft" style={{ padding: '11px 12px' }}>
              <div className="tiny strong"><Headphones size={12} style={{ verticalAlign: -2 }} /> 怎么用 AI 陪练</div>
              <div className="tiny muted" style={{ lineHeight: 1.7, marginTop: 4 }}>① 先听 AI 开场；② 点麦克风直接说英文，识别后会自动发送；③ 想打字也可以；④ 聊 3–5 轮点「AI 点评」看改错与升级表达。</div>
            </div>
          </div>

          <div className="card conv-card">
            <div className="row between wrap">
              <div>
                <div className="card-title"><MessageCircle size={17} /> {scenario.title} <Badge tone="violet">{scenario.level}</Badge> {licActive ? <Badge tone="green">AI 已授权</Badge> : <Badge tone="amber"><AlertCircle size={12} /> 需注册码</Badge>}</div>
                <div className="card-sub">点麦克风说英文（自动转写并发送）或直接打字；AI 用自然英文回复并追问，可开启自动朗读。</div>
              </div>
              <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                <button className={`btn btn-sm ${autoSpeak ? 'btn-soft' : 'btn-ghost'}`} onClick={() => setAutoSpeak((v) => !v)}><Volume2 size={14} /> {autoSpeak ? '自动朗读：开' : '自动朗读：关'}</button>
                {rpMsgs.length > 1 && <button className="btn btn-ghost btn-sm" onClick={askFeedback} disabled={fbBusy || rpBusy}>{fbBusy ? <Loader2 size={14} className="spin" /> : <CheckCheck size={14} />} {fbBusy ? '教练在看…' : 'AI 点评'}</button>}
                <button className="btn btn-ghost btn-sm" onClick={resetRp} disabled={rpBusy}><RotateCcw size={14} /> 重新开始</button>
              </div>
            </div>

            {!licActive && (
              <div className="rp-license-tip"><AlertCircle size={15} /><span>AI 陪练需要系统注册码：请到「设置 → 系统注册码」激活；「跟读训练」的示范朗读与语音评分无需授权。</span><button className="btn btn-primary btn-sm" onClick={() => nav('/settings')}><KeyRound size={13} /> 去设置</button></div>
            )}

            <div className="conv-scroll" ref={rpScroll}>
              {rpMsgs.map((m: any, i: number) => (
                <div key={i} className={`conv-msg ${m.role}`}>
                  <div className="conv-avatar">{m.role === 'user' ? '你' : 'AI'}</div>
                  <div className="conv-bubble">
                    <div className="conv-text">{m.content || (m.role === 'assistant' && rpBusy ? <span className="muted typing-dots">AI 正在想怎么接</span> : '')}</div>
                    {m.role === 'assistant' && m.content && <div className="conv-tools"><button className="link-btn" onClick={() => speakText(m.content)}><Volume2 size={13} /> 朗读</button></div>}
                  </div>
                </div>
              ))}
              {feedback && (
                <div className="feedback-panel">
                  <div className="row between"><div className="strong"><CheckCheck size={15} style={{ verticalAlign: -2 }} /> AI 教练点评</div><button className="link-btn" onClick={() => setFeedback(null)}>收起</button></div>
                  <div className="fb-overall">{feedback.overall}</div>
                  {feedback.corrections?.length > 0 && (
                    <div className="fb-block"><div className="fb-label">可以改得更准确</div>{feedback.corrections.map((c: any, i: number) => <div key={i} className="fb-item"><div className="fb-original">{c.original}</div><div className="fb-corrected">{c.corrected}</div><div className="fb-reason">{c.reason}</div></div>)}</div>
                  )}
                  {feedback.upgrades?.length > 0 && (
                    <div className="fb-block"><div className="fb-label">升级成更地道的表达</div>{feedback.upgrades.map((u: any, i: number) => <div key={i} className="fb-item"><div className="fb-original">{u.basic}</div><div className="fb-corrected">{u.better}</div><div className="fb-reason">{u.tip}</div></div>)}</div>
                  )}
                  {feedback.suggestedReply && <div className="fb-next"><b>可以这样接：</b>{feedback.suggestedReply}</div>}
                  {feedback.nextTip && <div className="fb-tip"><Lightbulb size={14} /> {feedback.nextTip}</div>}
                </div>
              )}
            </div>

            <div className="conv-hints">
              {scenario.hints.map((h) => <button key={h} className="chip chip-btn" onClick={() => setRpInput(h)} disabled={rpBusy}>{h}</button>)}
            </div>

            <div className="chat-input-row rp-input-row">
              <button className={`mic-btn mic-btn-sm ${sr.listening ? 'is-listening' : ''}`} onClick={startRpMic} disabled={rpBusy || !sr.supported} title={sr.supported ? '点击说英文，识别后自动发送' : '当前浏览器不支持语音识别，请直接打字'}>
                {sr.listening ? <MicOff size={20} /> : <Mic size={20} />}
              </button>
              <textarea className="input" rows={1} placeholder={sr.listening ? `正在听你说… ${sr.interim || ''}` : sr.supported ? '点左侧麦克风说英文，或在这里打字…（Enter 发送）' : '当前浏览器不支持语音识别，请在这里打字…（Enter 发送）'} value={rpInput} onChange={(e) => setRpInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendRp(); } }} disabled={rpBusy} spellCheck={false} />
              {rpBusy ? <button className="btn btn-ghost" onClick={() => { rpAbort.current?.abort(); setRpBusy(false); }}><Square size={14} /> 停止</button> : <button className="btn btn-primary" onClick={() => sendRp()} disabled={!rpInput.trim()}><Send size={15} /> 发送</button>}
            </div>
            {sr.listening && <div className="rp-voice-live"><span className="mic-dot" /> 正在听你说：{sr.interim || sr.transcript || '请开始说英文…'}</div>}
            {sr.error && !sr.listening && <div className="speak-error"><AlertCircle size={15} /> {sr.error}</div>}
            <div className="tiny muted" style={{ marginTop: 7 }}><Languages size={12} style={{ verticalAlign: -2 }} /> AI 语音陪练使用浏览器语音识别（Chrome / Edge）与朗读；识别有误时可直接修改文字再发送。{!sr.supported && ' 当前浏览器不支持语音识别，可打字继续。'}</div>
          </div>
        </div>
      )}

      <AiExplainModal open={!!aiBody} onClose={() => setAiBody(null)} title={aiTitle} intro={aiBody?.kind === 'speaking' ? 'AI 点评基于语音识别转写文本，不会评判真实音色；重点看漏词、表达与可操作的朗读技巧。' : 'AI 会带你回到原文依据与错项陷阱，给出可迁移的听力方法。'} body={aiBody} />
    </div>
  );
}
