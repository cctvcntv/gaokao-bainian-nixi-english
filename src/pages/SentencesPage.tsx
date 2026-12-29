import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Keyboard, Languages, Headphones, Puzzle as PuzzleIcon, Layers, Volume2, Play, RotateCcw, ArrowRight, Lightbulb, CheckCircle2, XCircle, Shuffle, ArrowLeft, Sparkles, Gauge,
} from 'lucide-react';
import { apiGet, apiPost, speakText, stopSpeak, shuffle, sentenceAccuracy, tokenize, refreshShell, fmtClock } from '../api';
import { Loading, PageHead, Badge, Bar, Ring, useToast } from '../components/ui';
import AiExplainModal from '../components/AiExplainModal';

const MODES = [
  { id: 'type', name: '看句跟打', short: '整句跟打', sub: '看着英文原句逐词敲出，练拼写与肌肉记忆', icon: Keyboard },
  { id: 'translate', name: '中译英', short: '中译英', sub: '只看中文，凭理解写出完整英文句子', icon: Languages },
  { id: 'dictation', name: '听写模式', short: '听写', sub: '听一句打一句，训练听音辨词', icon: Headphones },
  { id: 'puzzle', name: '拼图模式', short: '拼图', sub: '点击打乱的单词，按正确语序拼出句子', icon: PuzzleIcon },
  { id: 'chunk', name: '拆句重组', short: '拆句', sub: '按意群和语法角色拼回句子，看懂结构', icon: Layers },
];

export default function SentencesPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState('type');
  const [currentId, setCurrentId] = useState('');
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const [hidePrompt, setHidePrompt] = useState(false);
  const [playCount, setPlayCount] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [aiBody, setAiBody] = useState<any>(null);
  const startRef = useRef(Date.now());
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const reload = useCallback(async (keep = true) => {
    const d = await apiGet('/api/sentences');
    setData(d);
    setCurrentId((id) => {
      if (keep && id && d.sentences.some((s: any) => s.id === id)) return id;
      const fresh = d.sentences.find((s: any) => !Object.keys(s.progress || {}).length) || d.sentences[0];
      return fresh?.id || '';
    });
    return d;
  }, []);

  useEffect(() => { reload(false).catch((e) => setErr(e.message)); return () => stopSpeak(); }, [reload]);

  const current = data?.sentences?.find((s: any) => s.id === currentId) || null;

  useEffect(() => {
    const c = data?.sentences?.find((s: any) => s.id === currentId);
    if (!c) return;
    setTyped(''); setPicked([]); setResult(null); setBusy(false); setShowTip(false); setHidePrompt(false); setPlayCount(0); setElapsed(0);
    startRef.current = Date.now();
    stopSpeak();
    if (mode === 'puzzle' || mode === 'chunk') {
      const n = mode === 'puzzle' ? c.en.replace(/[.!?]+$/, '').split(/\s+/).length : c.chunks.length;
      setOrder(shuffle(Array.from({ length: n }, (_, i) => i)));
    } else setOrder([]);
    setTimeout(() => inputRef.current?.focus(), 60);
  }, [currentId, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (result) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startRef.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [result, currentId, mode]);

  const selectSentence = (sid: string) => { setCurrentId(sid); };
  const nextSentence = () => {
    if (!data?.sentences?.length) return;
    const i = data.sentences.findIndex((s: any) => s.id === currentId);
    setCurrentId(data.sentences[(i + 1) % data.sentences.length].id);
  };

  const resetRound = () => {
    setTyped(''); setPicked([]); setResult(null); setBusy(false); setShowTip(false); setPlayCount(0); setElapsed(0); startRef.current = Date.now(); stopSpeak();
    const c = data?.sentences?.find((s: any) => s.id === currentId);
    if (c && (mode === 'puzzle' || mode === 'chunk')) {
      const n = mode === 'puzzle' ? c.en.replace(/[.!?]+$/, '').split(/\s+/).length : c.chunks.length;
      setOrder(shuffle(Array.from({ length: n }, (_, i) => i)));
    }
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在准备句子工坊…" /></div>;

  const modeInfo = MODES.find((m) => m.id === mode)!;
  const displayTokens = current ? current.en.replace(/[.!?]+$/, '').split(/\s+/) : [];
  const endPunct = current ? (current.en.match(/[.!?]+$/)?.[0] || '') : '';
  const targetWords = current ? tokenize(current.en) : [];
  const typedWords = tokenize(typed);
  const pickedText = current ? (mode === 'puzzle' ? `${picked.map((i) => displayTokens[i]).join(' ')}${endPunct}` : picked.map((i) => current.chunks[i].t).join(' ')) : '';
  const remainingOrders = order.filter((i) => !picked.includes(i));

  const submit = async () => {
    if (!current || result || busy) return;
    const durationMs = Math.max(1000, Date.now() - startRef.current);
    let acc = 0; let userText = ''; let textForWpm = '';
    if (mode === 'puzzle') {
      userText = pickedText; textForWpm = userText; acc = sentenceAccuracy(current.en, userText);
      if (!picked.length) { toast('先点单词拼出句子'); return; }
    } else if (mode === 'chunk') {
      userText = picked.map((i) => current.chunks[i].t).join(' '); textForWpm = userText;
      if (!picked.length) { toast('先点意群拼出句子'); return; }
      const matches = current.chunks.reduce((a: number, _: any, i: number) => a + (picked[i] === i ? 1 : 0), 0);
      acc = Math.round((matches / current.chunks.length) * 100);
    } else {
      userText = typed.trim(); textForWpm = userText;
      if (!userText) { toast('先写下你的答案'); return; }
      acc = sentenceAccuracy(current.en, userText);
    }
    const minutes = Math.max(durationMs / 60000, 0.05);
    const wpm = Math.min(300, Math.round((tokenize(current.en).length / minutes) * 10) / 10);
    setBusy(true);
    try {
      const res = await apiPost(`/api/sentences/${current.id}/attempt`, { mode, accuracy: acc, wpm, durationMs });
      if (res.accuracy >= 85) window.dispatchEvent(new CustomEvent('pet:cheer'));
      setResult({ ...res, target: current.en, userText, durationMs, mode });
      if (res.accuracy >= 90) toast('几乎完美，表达很稳！', 'success');
      refreshShell();
      const d = await reload(true);
      setData(d);
    } catch (e: any) { toast(e.message || '提交失败'); } finally { setBusy(false); }
  };

  const playAudio = (rate = 0.9) => {
    if (!current) return;
    speakText(current.en, rate); setPlayCount((c) => c + 1);
  };

  const currentIdx = data.sentences.findIndex((s: any) => s.id === currentId);
  const byMode: any = data.byMode || {};

  return (
    <div>
      <PageHead
        title="句子工坊"
        sub="从“看得懂”到“写得出”：五种模式练同一批高考高分句型，把词块变成肌肉记忆"
        actions={(
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="sentence-stat"><b>{data.totalAttempts || 0}</b> 次输出</span>
            <span className="sentence-stat"><b>{data.avgAccuracy || 0}%</b> 平均准确率</span>
          </div>
        )}
      />

      <div className="mode-cards">
        {MODES.map((m) => {
          const Icon = m.icon;
          const st = byMode[m.id];
          return (
            <button key={m.id} className={`mode-card ${mode === m.id ? 'active' : ''}`} onClick={() => setMode(m.id)}>
              <span className="mode-icon"><Icon size={20} /></span>
              <span className="mode-body">
                <span className="mode-name">{m.name}</span>
                <span className="mode-sub">{m.sub}</span>
                {st && <span className="mode-best">练过 {st.count} 次 · 均准 {st.avg}%</span>}
              </span>
            </button>
          );
        })}
      </div>

      <div className="sentence-layout mt-4">
        <div className="sentence-stage card">
          {!current ? <div className="empty"><div className="empty-title">暂无句子</div></div> : (
            <>
              <div className="stage-head">
                <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                  <Badge tone="coral">{modeInfo.short}</Badge>
                  <Badge tone="violet">{current.grammar}</Badge>
                  <Badge>{current.level === 1 ? '基础' : current.level === 2 ? '进阶' : '挑战'}</Badge>
                  {(current.tags || []).map((t: string) => <Badge key={t}>{t}</Badge>)}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <span className="tiny muted"><Gauge size={12} style={{ verticalAlign: -2 }} /> {fmtClock(elapsed)}</span>
                  <button className="btn btn-ghost btn-sm" onClick={nextSentence}><Shuffle size={14} /> 换一句</button>
                  <button className="btn btn-ghost btn-sm" onClick={resetRound}><RotateCcw size={14} /> 重来</button>
                </div>
              </div>

              <div className="stage-prompt">
                <div className="prompt-label"><Languages size={14} /> 中文提示</div>
                <div className="prompt-zh">{current.zh}</div>
              </div>

              {/* 跟打模式：英文原句 + 逐词进度 */}
              {mode === 'type' && (
                <div className="typing-block">
                  <div className="row between wrap" style={{ gap: 8 }}>
                    <div className="prompt-label" style={{ marginBottom: 0 }}><Keyboard size={14} /> 英文原句 · 逐词跟打</div>
                    <div className="row" style={{ gap: 6 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => setHidePrompt((v) => !v)}>{hidePrompt ? '显示原句' : '隐藏原句（挑战）'}</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => playAudio(0.9)}><Volume2 size={14} /> 朗读</button>
                    </div>
                  </div>
                  <div className={`type-target ${hidePrompt ? 'is-hidden' : ''}`}>
                    {displayTokens.map((tok: string, i: number) => {
                      const tw = typedWords[i];
                      const state = tw === undefined ? (i === typedWords.length ? 'current' : 'pending') : tw === tokenize(tok)[0] ? 'ok' : 'bad';
                      return <span key={i} className={`tt-word ${hidePrompt ? '' : state}`}>{hidePrompt ? '••••' : tok}</span>;
                    })}
                  </div>
                  <textarea ref={inputRef} className="input sentence-input" rows={3} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="在这里逐词敲出上面的英文句子…（Enter 提交，Shift+Enter 换行）" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} disabled={!!result} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
                </div>
              )}

              {/* 中译英 */}
              {mode === 'translate' && (
                <div className="typing-block">
                  <div className="row between wrap" style={{ gap: 8 }}>
                    <div className="prompt-label" style={{ marginBottom: 0 }}><Languages size={14} /> 凭理解写出英文</div>
                    <button className="btn btn-ghost btn-sm" onClick={() => setShowTip((v) => !v)}><Lightbulb size={14} /> {showTip ? '收起提示' : '看句型提示'}</button>
                  </div>
                  {showTip && <div className="stage-tip"><b>{current.grammar}：</b>{current.tip}</div>}
                  <textarea ref={inputRef} className="input sentence-input" rows={3} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="用英文写出上面的句子…（Enter 提交，Shift+Enter 换行）" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} disabled={!!result} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
                </div>
              )}

              {/* 听写 */}
              {mode === 'dictation' && (
                <div className="typing-block">
                  <div className="dictation-panel">
                    <button className="dictation-play" onClick={() => playAudio(0.9)}><Play size={26} /></button>
                    <div className="dictation-info">
                      <div className="dictation-title">听一句，打一句{playCount > 0 ? ` · 已播放 ${playCount} 次` : ''}</div>
                      <div className="dictation-sub">建议先完整听 1–2 遍再动笔；听不清时别急着看答案，抓主语和谓语。</div>
                      <div className="row mt-2" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <button className="btn btn-soft btn-sm" onClick={() => playAudio(0.9)}><Volume2 size={14} /> 播放</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => playAudio(0.68)}><Headphones size={14} /> 慢速 0.7x</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => setShowTip((v) => !v)}><Lightbulb size={14} /> 提示</button>
                      </div>
                      {showTip && <div className="stage-tip" style={{ marginTop: 10 }}><b>{current.grammar}：</b>{current.tip}</div>}
                    </div>
                  </div>
                  <textarea ref={inputRef} className="input sentence-input" rows={3} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="听写结果写在这里…（Enter 提交，Shift+Enter 换行；不会的单词可先用空格代替）" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} disabled={!!result} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
                </div>
              )}

              {/* 拼图 / 拆句 */}
              {(mode === 'puzzle' || mode === 'chunk') && (
                <div className="puzzle-block">
                  <div className="prompt-label"><PuzzleIcon size={14} /> {mode === 'puzzle' ? '点击单词，按正确语序拼出句子' : '点击意群，按正确顺序拼回句子（看语法角色提示）'}</div>
                  <div className={`puzzle-answer ${picked.length === 0 ? 'is-empty' : ''}`}>
                    {picked.length === 0 ? <span className="puzzle-placeholder">{mode === 'puzzle' ? '从下方选词，句子会出现在这里…' : '从下方选意群，按顺序拼成完整句子…'}</span> : (
                      <>
                        {picked.map((pi, pos) => (
                          <button key={`${pi}-${pos}`} className="puzzle-chip picked" onClick={() => setPicked((p) => p.filter((_, k) => k !== pos))} disabled={!!result}>
                            {mode === 'puzzle' ? displayTokens[pi] : current.chunks[pi].t}
                            <span className="chip-x">×</span>
                          </button>
                        ))}
                        <span className="puzzle-punct">{mode === 'puzzle' ? endPunct : '.'}</span>
                      </>
                    )}
                  </div>
                  <div className="puzzle-pool">
                    {remainingOrders.map((oi) => (
                      <button key={oi} className="puzzle-chip" disabled={!!result} onClick={() => setPicked((p) => [...p, oi])}>
                        {mode === 'puzzle' ? displayTokens[oi] : (
                          <><span className="chunk-role">{current.chunks[oi].r}</span><span>{current.chunks[oi].t}</span></>
                        )}
                      </button>
                    ))}
                    {remainingOrders.length === 0 && !result && <span className="tiny muted">已全部选完，点击“检查并提交”。</span>}
                  </div>
                </div>
              )}

              {!result ? (
                <div className="stage-actions">
                  <span className="small muted">{mode === 'puzzle' || mode === 'chunk' ? `已选 ${picked.length} / ${mode === 'puzzle' ? displayTokens.length : current.chunks.length}` : '按自己的理解写，不需要和原句一模一样，意思和结构对就能得分'}</span>
                  <button className="btn btn-primary btn-lg" disabled={busy} onClick={submit}>{busy ? '正在判分…' : '检查并提交'} <ArrowRight size={16} /></button>
                </div>
              ) : (
                <div className={`sentence-result ${result.accuracy >= 80 ? 'good' : result.accuracy >= 60 ? 'ok' : 'weak'}`}>
                  <div className="sr-head">
                    <Ring value={result.accuracy / 100} size={98} stroke={9} color={result.accuracy >= 80 ? '#1e9e77' : result.accuracy >= 60 ? '#e0a12e' : '#e05a3a'} track="#ede7db">
                      <div><div className="ring-num" style={{ fontSize: 27 }}>{result.accuracy}<small style={{ fontSize: 13 }}>%</small></div><div className="ring-cap">准确率</div></div>
                    </Ring>
                    <div className="grow">
                      <div className="sr-title">{result.accuracy >= 90 ? '漂亮，几乎和原句一样稳！' : result.accuracy >= 80 ? '很好，结构已经立住了' : result.accuracy >= 60 ? '意思到了，细节还要再抠一下' : '别急，先看差距，再练一遍'}</div>
                      <div className="sr-meta"><span>+{result.xpEarned} XP</span><span>速度 {result.wpm} WPM</span><span>用时 {fmtClock(Math.round(result.durationMs / 1000))}</span><span>模式：{modeInfo.short}</span></div>
                      <div className="sr-actions">
                        <button className="btn btn-soft btn-sm" onClick={() => setAiBody({ kind: 'sentence', mode: result.mode, modeLabel: modeInfo.short, zh: current.zh, target: current.en, user: result.userText, accuracy: result.accuracy, grammar: current.grammar, tip: current.tip })}><Sparkles size={14} /> AI 点评我的句子</button>
                        <button className="btn btn-ghost btn-sm" onClick={resetRound}><RotateCcw size={14} /> 再练一次</button>
                        <button className="btn btn-primary btn-sm" onClick={nextSentence}>下一句 <ArrowRight size={14} /></button>
                      </div>
                    </div>
                  </div>
                  <div className="sr-compare">
                    <div className="sr-line"><span className="sr-label"><CheckCircle2 size={14} /> 原句</span><div className="sr-text">{current.en}</div></div>
                    <div className={`sr-line ${result.accuracy < 100 ? 'diff' : ''}`}><span className="sr-label"><XCircle size={14} /> 你的答案</span><div className="sr-text">{result.userText || '（空）'}</div></div>
                  </div>
                  <div className="sr-tip"><Lightbulb size={15} /><span><b>{current.grammar}：</b>{current.tip}</span></div>
                </div>
              )}
            </>
          )}
        </div>

        <aside className="sentence-side card">
          <div className="row between">
            <div className="card-title"><Layers size={17} /> 句型库 <span className="small muted" style={{ fontWeight: 400 }}>· {data.sentences.length} 句</span></div>
            <span className="badge badge-coral">{currentIdx + 1}/{data.sentences.length}</span>
          </div>
          <div className="card-sub">按高考高频句型挑选：定语从句、倒装、强调、非谓语、虚拟语气、读后续写金句</div>
          <div className="sentence-list mt-2">
            {data.sentences.map((s: any, i: number) => {
              const p = s.progress?.[mode];
              const active = s.id === currentId;
              return (
                <button key={s.id} className={`sentence-item ${active ? 'active' : ''}`} onClick={() => selectSentence(s.id)}>
                  <span className="si-no">{String(i + 1).padStart(2, '0')}</span>
                  <span className="si-body">
                    <span className="si-en">{s.en}</span>
                    <span className="si-meta"><i>{s.grammar}</i>{p ? <b className={p.best >= 85 ? 'best' : ''}>最佳 {Math.round(p.best)}%</b> : <em>未练</em>}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="sentence-side-foot">
            <Sparkles size={14} /> 每天 3 句就够：同一句先“看句跟打”，再“中译英”，最后“听写”，三遍之后它才会在写作时自己跳出来。
          </div>
        </aside>
      </div>
      <AiExplainModal open={!!aiBody} onClose={() => setAiBody(null)} title="AI 点评 · 句子输出" intro="AI 会按“准确 → 自然 → 高级”三层点评你的句子，并给一句同考点巩固练习。" body={aiBody} />
    </div>
  );
}
