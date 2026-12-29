import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Volume2, Eye, Sparkles, Brain, RotateCcw, CheckCircle2, XCircle, HelpCircle, Zap, Layers, ArrowRight, Keyboard, RefreshCw,
} from 'lucide-react';
import { apiGet, apiPost, speakText, stopSpeak, refreshShell } from '../api';
import { Loading, Badge, Ring, Empty, useToast } from '../components/ui';
import WordArt from '../components/WordArt';
import { artFor } from '../art';

const MODES = [
  { id: 'mixed', label: '混合模式', desc: '先清到期，再学新词' },
  { id: 'review', label: '到期复习', desc: '只复习到期的词' },
  { id: 'new', label: '图景新词', desc: '只学没见过的词' },
];
const METHOD_LABEL: Record<string, string> = { homophone: '谐音', root: '词根', story: '故事', image: '画面' };
const RATINGS = [
  { r: 1, label: '忘记', hint: '完全想不起来', tone: 'again', icon: XCircle },
  { r: 2, label: '模糊', hint: '有印象但不确定', tone: 'hard', icon: HelpCircle },
  { r: 3, label: '认识', hint: '想了一下能想起', tone: 'good', icon: CheckCircle2 },
  { r: 4, label: '秒懂', hint: '脱口而出', tone: 'easy', icon: Zap },
];

export default function StudyPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [sp] = useSearchParams();
  const initialMode = ['mixed', 'review', 'new'].includes(String(sp.get('mode'))) ? String(sp.get('mode')) : 'mixed';
  const [mode, setMode] = useState(initialMode);
  const [queue, setQueue] = useState<any[]>([]);
  const [counts, setCounts] = useState<any>(null);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [method, setMethod] = useState('homophone');
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const [session, setSession] = useState({ done: 0, newCount: 0, reviewCount: 0, xp: 0, ratings: [0, 0, 0, 0], requeued: 0 });
  const cardStartRef = useRef(Date.now());
  const requeuedRef = useRef<Set<string>>(new Set());

  const load = useCallback(async (m: string) => {
    setLoading(true); setErr(''); setFinished(false);
    try {
      const d = await apiGet(`/api/study/queue?mode=${m}&limit=20`);
      setQueue(d.items || []); setCounts(d.counts || null); setIdx(0);
      setSession({ done: 0, newCount: 0, reviewCount: 0, xp: 0, ratings: [0, 0, 0, 0], requeued: 0 });
      requeuedRef.current = new Set();
    } catch (e: any) { setErr(e.message); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(mode); return () => stopSpeak(); }, [mode, load]);

  const current = queue[idx] || null;

  useEffect(() => {
    if (!current) return;
    setRevealed(false);
    cardStartRef.current = Date.now();
    const m = current.word?.memory || current.word?.fallback || {};
    setMethod(m.homophone ? 'homophone' : 'root');
    stopSpeak();
  }, [idx, queue]); // eslint-disable-line react-hooks/exhaustive-deps

  const rate = useCallback(async (rating: number) => {
    if (busy || !revealed || !current) return;
    setBusy(true);
    const wordId = current.word.id;
    const responseMs = Date.now() - cardStartRef.current;
    try {
      const res = await apiPost(`/api/words/${encodeURIComponent(wordId)}/review`, { rating, responseMs });
      if (rating >= 3) window.dispatchEvent(new CustomEvent('pet:cheer'));
      const isNew = !!current.isNew;
      setSession((s) => ({
        ...s, done: s.done + 1, newCount: s.newCount + (isNew ? 1 : 0), reviewCount: s.reviewCount + (isNew ? 0 : 1),
        xp: s.xp + (res.xpEarned || 0), ratings: s.ratings.map((v, i) => (i === rating - 1 ? v + 1 : v)),
        requeued: s.requeued + (res.requeue ? 1 : 0),
      }));
      let nextQueue = queue;
      if (res.requeue && !requeuedRef.current.has(wordId)) {
        requeuedRef.current.add(wordId);
        nextQueue = [...queue, { ...current, isNew: false, memory: res.memory, preview: res.preview }];
        toast('没关系，这个词会在本轮最后再出现一次', 'info');
      } else if (rating >= 3) {
        toast(`处理好了，下次复习在 ${res.memory?.intervalLabel || '稍后'}`, 'success');
      }
      if (idx + 1 < nextQueue.length) {
        setQueue(nextQueue); setIdx(idx + 1);
      } else {
        setQueue(nextQueue); setFinished(true);
      }
      refreshShell();
    } catch (e: any) { toast(e.message || '提交失败'); }
    setBusy(false);
  }, [busy, revealed, current, queue, idx, toast]);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (finished || !current) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); if (!revealed) setRevealed(true); return; }
      if (e.key === 's' || e.key === 'S') { speakText(current.word.w); return; }
      if (revealed && ['1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); rate(Number(e.key)); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [current, revealed, rate, finished]);

  const switchMode = (m: string) => { if (m === mode) return; setMode(m); nav(`/study?mode=${m}`, { replace: true }); };
  const againReset = () => { load(mode); refreshShell(); };

  if (loading) return <div className="card"><Loading text="正在按遗忘曲线挑出这一轮该背的词…" /></div>;
  if (err) return <div className="card">加载失败：{err} <button className="btn btn-soft btn-sm" onClick={() => load(mode)}>重试</button></div>;

  const wc = counts || {};
  const totalInQueue = queue.length;
  const progress = totalInQueue ? Math.min(1, idx / totalInQueue) : 0;

  return (
    <div className="study-page">
      <div className="study-top">
        <button className="link-btn" onClick={() => nav('/words')}><ArrowLeft size={16} /> 词库</button>
        <div className="study-modes">
          {MODES.map((m) => (
            <button key={m.id} className={`study-mode ${mode === m.id ? 'active' : ''}`} onClick={() => switchMode(m.id)} title={m.desc}>{m.label}</button>
          ))}
        </div>
        <div className="study-top-stats">
          <span><b>{session.xp}</b> XP</span>
          <span>本轮 <b>{session.done}</b></span>
          <span className="hide-mobile">今日新词 <b>{Math.min((wc.wordsNewToday || 0) + session.newCount, wc.newTarget || 0)}</b>/{wc.newTarget || 10}</span>
        </div>
      </div>

      {finished ? (
        <div className="study-finish">
          <div className="finish-art"><Ring value={1} size={150} stroke={12} color="#ffb703" track="rgba(255,255,255,.14)"><div><div className="ring-num" style={{ fontSize: 40 }}>{session.done}</div><div className="ring-cap">本轮完成</div></div></Ring></div>
          <div className="finish-body">
            <div className="finish-title">这一轮，记忆又长深了一点。</div>
            <div className="finish-sub">新词 {session.newCount} 个 · 复习 {session.reviewCount} 次 · 获得 {session.xp} XP{session.requeued > 0 ? ` · ${session.requeued} 个词已重排到本轮末尾` : ''}</div>
            <div className="finish-ratings">
              {RATINGS.map((r) => <div key={r.r} className={`finish-rating tone-${r.tone}`}><b>{session.ratings[r.r - 1]}</b><span>{r.label}</span></div>)}
            </div>
            <div className="finish-actions">
              <button className="btn btn-light btn-lg" onClick={againReset}><RefreshCw size={16} /> 再学一组</button>
              <button className="btn btn-outline-light" onClick={() => nav('/memory')}><Brain size={16} /> 记忆实验室</button>
              <button className="btn btn-outline-light" onClick={() => nav('/')}>回到今日 <ArrowRight size={15} /></button>
            </div>
            <div className="finish-tip">下一轮到期词会按刚刚的评分自动排好；睡觉也是复习的一部分，今晚别再熬夜硬背。</div>
          </div>
        </div>
      ) : !current ? (
        <div className="card">
          <Empty
            title={mode === 'review' ? '今日到期词已清空' : mode === 'new' && wc.newRemaining === 0 ? '今日新词目标已完成' : '暂时没有可学的词'}
            desc={mode === 'review' ? '没有需要立刻复习的词。可以切到“图景新词”继续，或去记忆实验室看看未来几天的复习负载。' : '可以切换模式，或去记忆实验室查看记忆状态。'}
          >
            <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => switchMode('new')}><Sparkles size={15} /> 学图景新词</button>
              <button className="btn btn-ghost" onClick={() => switchMode('mixed')}>混合模式</button>
              <button className="btn btn-ghost" onClick={() => nav('/memory')}><Brain size={15} /> 记忆实验室</button>
            </div>
          </Empty>
        </div>
      ) : (() => {
        const word = current.word;
        const art = artFor(word);
        const prog = current.memory;
        const isNew = current.isNew;
        const mnemonic = word.memory || word.fallback || {};
        const methods = ['homophone', 'root', 'story', 'image'].filter((k) => mnemonic[k]);
        const preview = current.preview || {};
        return (
          <>
            <div className="study-progress-row">
              <div className="study-progress"><div style={{ width: `${Math.round(progress * 100)}%` }} /></div>
              <div className="study-count">本轮 {Math.min(idx + 1, totalInQueue)} / {totalInQueue} · 到期 {wc.due || 0} · 新词剩余 {wc.newRemaining ?? 0}</div>
            </div>

            <div className="study-card">
              <div className="study-art-col">
                <WordArt word={word.w} scene={art.scene} palette={art.palette} caption={art.caption} className="study-art" />
                <div className="study-art-badges">
                  {isNew ? <Badge tone="amber">新词 · 第一次见</Badge> : <Badge tone={prog?.retrievability < 0.8 ? 'red' : 'violet'}>到期复习 · 保持率 {Math.round((prog?.retrievability || 0) * 100)}%</Badge>}
                  {current.isCore ? <Badge tone="coral">图景精讲</Badge> : <Badge>词库速刷</Badge>}
                </div>
                <div className="study-art-tip"><Eye size={13} /> 先把画面看进去，再记单词：画面越怪，越不容易忘。</div>
              </div>

              <div className="study-info-col">
                <div className="study-word-head">
                  <div>
                    <div className="study-word">{word.w}</div>
                    <div className="row" style={{ gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                      <span className="study-ph">{word.phonetic || '—'}</span>
                      <button className="btn btn-soft btn-sm" onClick={() => speakText(word.w)}><Volume2 size={14} /> 朗读 <span className="kbd">S</span></button>
                      {(word.tags || []).slice(0, 2).map((t: string) => <Badge key={t} tone="violet">{t}</Badge>)}
                    </div>
                  </div>
                  {prog && (
                    <div className="study-mem-chip">
                      <span>稳定性 <b>{prog.stability}</b> 天</span>
                      <span>难度 <b>{prog.difficulty}</b></span>
                      <span>复习 <b>{prog.reps}</b> 次</span>
                    </div>
                  )}
                </div>

                {!revealed ? (
                  <div className="recall-box">
                    <div className="recall-icon"><Brain size={26} /></div>
                    <div className="recall-title">先在脑中回忆：它是什么意思？</div>
                    <div className="recall-sub">想不起来也没关系——正是“想一下”的努力，让下一次记得更牢。{!isNew && `上次复习后已过 ${prog?.intervalLabel || '一段时间'}。`}</div>
                    <button className="btn btn-primary btn-lg" onClick={() => setRevealed(true)}><Eye size={17} /> 显示释义与记忆法 <span className="kbd kbd-light">Space</span></button>
                  </div>
                ) : (
                  <div className="study-reveal">
                    <div className="study-meaning"><span className="pos">{word.pos}</span>{word.zh}</div>
                    {word.core && <div className="study-core">核心画面：{word.core}</div>}

                    <div className="method-tabs mt-3">
                      {methods.map((k) => <button key={k} className={`method-tab ${method === k ? 'active' : ''}`} onClick={() => setMethod(k)}>{METHOD_LABEL[k] || k}</button>)}
                    </div>
                    {methods.includes(method) && (
                      <div className={`method-panel method-${method}`}>
                        {method === 'homophone' ? <div className="method-big">{mnemonic.homophone}</div> : <div className="method-text">{mnemonic[method]}</div>}
                      </div>
                    )}

                    {(word.collocations || []).length > 0 && (
                      <div className="study-colloc">
                        {(word.collocations || []).slice(0, 3).map((c: any) => (
                          <span key={c.en} className="colloc-pill" onClick={() => speakText(c.en)}><b>{c.en}</b><i>{c.zh}</i></span>
                        ))}
                      </div>
                    )}
                    {(word.examples || []).length > 0 && (
                      <div className="study-example">
                        <div className="study-example-en">{word.examples[0].en}</div>
                        <div className="study-example-zh">{word.examples[0].zh}</div>
                      </div>
                    )}
                    {word.compare && <div className="study-compare"><b>易混：</b>{word.compare}</div>}
                    {word.examTip && <div className="study-compare"><b>考点：</b>{word.examTip}</div>}
                  </div>
                )}

                <div className={`rating-zone ${!revealed ? 'is-locked' : ''}`}>
                  <div className="rating-head">
                    <span>{revealed ? '你刚才回忆得怎么样？按真实感受选，系统才知道下次什么时候找你' : '先看释义，再诚实评分'}</span>
                    {revealed && <span className="tiny muted"><Keyboard size={12} style={{ verticalAlign: -2 }} /> 键盘 1–4 也可以</span>}
                  </div>
                  <div className="rating-grid">
                    {RATINGS.map((r) => {
                      const Icon = r.icon;
                      return (
                        <button key={r.r} className={`rating-btn tone-${r.tone}`} disabled={!revealed || busy} onClick={() => rate(r.r)} title={r.hint}>
                          <span className="rating-kbd">{r.r}</span>
                          <span className="rating-main"><Icon size={18} /><b>{r.label}</b></span>
                          <span className="rating-next">{preview?.[r.r]?.label ? `${preview[r.r].label}后` : r.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
            <div className="study-foot">
              <Layers size={14} /> 评分会立刻更新难度 D、稳定性 S 与下次到期时间；1 = 10 分钟后本轮再见，2–4 按 90% 保持率拉长间隔。当前模型：R(t) = (1 + 19/81 · t/S)^(-0.5)。
            </div>
          </>
        );
      })()}
    </div>
  );
}
