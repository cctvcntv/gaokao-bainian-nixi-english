import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Volume2, RotateCcw, Check, X, Delete, Keyboard, Eye, EyeOff, Sparkles, Clock3, Flame, Target, Trophy, Info, Loader2, RefreshCw,
} from 'lucide-react';
import { apiGet, apiPost, speakText, stopSpeak, fmtClock } from '../api';
import { Badge, Ring, useToast } from '../components/ui';
import WordArt from '../components/WordArt';
import type { GameWord } from '../games/shared';

type Mode = 'spell' | 'dictation' | 'recognize';

const PALETTES: string[][] = [
  ['#101b3d', '#ff7a59', '#ffd166'], ['#0f2a43', '#2dd4bf', '#fde68a'], ['#2a1240', '#c084fc', '#f9a8d4'],
  ['#132a1c', '#4ade80', '#fef08a'], ['#3a1a10', '#fb923c', '#fde68a'], ['#1b1b46', '#818cf8', '#fda4af'],
];
function paletteOf(w: GameWord): string[] {
  if (Array.isArray(w.palette) && w.palette.length >= 3) return w.palette;
  let h = 0; for (const ch of w.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTES[h % PALETTES.length];
}
function lettersOf(word: string): string[] {
  return String(word || '').toLowerCase().replace(/[^a-z]/g, '').split('');
}
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function tone(freq: number, dur = 0.09, type: OscillatorType = 'sine', gain = 0.08) {
  try {
    const AC: any = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = gain;
    o.connect(g); g.connect(ctx.destination);
    const t = ctx.currentTime; o.start(t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.stop(t + dur + 0.02);
    setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 400);
  } catch { /* 静音降级 */ }
}

interface RoundResult { score: number; correct: number; total: number; accuracy: number; seconds: number; maxCombo: number; words: string[] }

export default function SpellingPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [words, setWords] = useState<GameWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState<Mode>('spell');
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [rightKeys, setRightKeys] = useState(0);
  const [wrongKeys, setWrongKeys] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [shake, setShake] = useState(false);
  const [cheer, setCheer] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [showZh, setShowZh] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [correctWords, setCorrectWords] = useState(0);
  const [answeredWords, setAnsweredWords] = useState(0);
  const [done, setDone] = useState<RoundResult | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [softKb, setSoftKb] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ accuracy: number } | null>(null);

  const answeredRef = useRef(0);
  const correctRef = useRef(0);
  const rightKeysRef = useRef(0);
  const wrongKeysRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const indexRef = useRef(0);
  const doneRef = useRef(false);
  const busyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const advanceRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);
  const wordsRef = useRef<GameWord[]>([]);
  const modeRef = useRef<Mode>('spell');
  const typedRef = useRef('');
  const revealedRef = useRef(false);
  const startRef = useRef(0);
  const finishedRef = useRef<RoundResult | null>(null);

  wordsRef.current = words; modeRef.current = mode; typedRef.current = typed; revealedRef.current = revealed;

  const current = words[index] || null;
  const target = useMemo(() => lettersOf(current?.w || ''), [current?.w]);
  const total = words.length;

  const clearTimers = () => {
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
    if (advanceRef.current) { window.clearTimeout(advanceRef.current); advanceRef.current = null; }
    if (wrongTimerRef.current) { window.clearTimeout(wrongTimerRef.current); wrongTimerRef.current = null; }
  };

  useEffect(() => () => { clearTimers(); stopSpeak(); }, []);

  const loadWords = useCallback(async (keepMode = false) => {
    setLoading(true); setErr('');
    try {
      const d = await apiGet('/api/games/wordpack?count=20');
      const list: GameWord[] = (d.words || []).filter((w: GameWord) => lettersOf(w.w).length >= 2);
      if (!list.length) { setErr('暂时没有可练习的单词'); return; }
      if (!keepMode) setMode('spell');
      resetSession(list, keepMode ? modeRef.current : 'spell');
    } catch (e: any) { setErr(e?.message || '词包加载失败'); } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadWords(); }, [loadWords]);

  const resetSession = (list: GameWord[], m: Mode) => {
    clearTimers(); stopSpeak();
    answeredRef.current = 0; correctRef.current = 0; rightKeysRef.current = 0; wrongKeysRef.current = 0;
    comboRef.current = 0; maxComboRef.current = 0; indexRef.current = 0; doneRef.current = false; busyRef.current = false;
    finishedRef.current = null;
    setWords(list); setMode(m); setIndex(0); setTyped(''); setCombo(0); setMaxCombo(0); setRightKeys(0); setWrongKeys(0);
    setCursor(0); setShake(false); setCheer(false); setRevealed(false); setSeconds(0); setRunning(false);
    setShowZh(m !== 'dictation');
    setCorrectWords(0); setAnsweredWords(0); setDone(null); setShowResult(false); setSaved(null);
    startRef.current = 0;
    if (m !== 'recognize') window.setTimeout(() => speakText(list[0]?.w || ''), 320);
  };

  const restartTimer = () => {
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
    startRef.current = Date.now(); setSeconds(0); setRunning(true);
    timerRef.current = window.setInterval(() => {
      setSeconds(Math.max(0, Math.floor((Date.now() - startRef.current) / 1000)));
    }, 250);
  };

  const finish = useCallback(async () => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearTimers(); stopSpeak();
    const totalWords = answeredRef.current;
    const right = correctRef.current;
    const rk = rightKeysRef.current; const wk = wrongKeysRef.current;
    const acc = totalWords > 0 ? Math.round((right / totalWords) * 100) : 0;
    const secs = startRef.current ? Math.max(1, Math.round((Date.now() - startRef.current) / 1000)) : 0;
    const result: RoundResult = {
      score: right * 100 + maxComboRef.current * 10, correct: right, total: totalWords, accuracy: acc, seconds: secs,
      maxCombo: maxComboRef.current, words: wordsRef.current.map((w) => w.id),
    };
    finishedRef.current = result;
    setRunning(false); setDone(result); setShowResult(true);
    if (rightKeysRef.current + wrongKeysRef.current > 0 && acc >= 80) window.dispatchEvent(new CustomEvent('pet:cheer'));
    try {
      setSaving(true);
      const res = await apiPost('/api/spelling/result', { correct: right, total: totalWords, durationMs: secs * 1000, words: result.words, letterCorrect: rk, letterWrong: wk });
      setSaved({ accuracy: res?.accuracy ?? acc });
    } catch { /* 记录失败不影响练习 */ } finally { setSaving(false); }
    void toast;
  }, [toast]);

  const goNext = useCallback(() => {
    if (advanceRef.current) { window.clearTimeout(advanceRef.current); advanceRef.current = null; }
    const list = wordsRef.current;
    const next = indexRef.current + 1;
    if (next >= list.length) { finish(); return; }
    indexRef.current = next;
    setIndex(next); setTyped(''); setRevealed(false); setCursor(0); setShake(false); setCheer(false); busyRef.current = false;
    if (modeRef.current !== 'recognize') window.setTimeout(() => speakText(list[next]?.w || ''), 220);
  }, [finish]);

  const commitWord = (wasRevealed: boolean) => {
    if (busyRef.current) return;
    busyRef.current = true;
    answeredRef.current += 1; setAnsweredWords(answeredRef.current);
    if (wasRevealed) {
      comboRef.current = 0; setCombo(0);
    } else {
      correctRef.current += 1; setCorrectWords(correctRef.current);
      comboRef.current += 1; setCombo(comboRef.current);
      if (comboRef.current > maxComboRef.current) { maxComboRef.current = comboRef.current; setMaxCombo(maxComboRef.current); }
    }
    setCheer(true); tone(880, 0.09, 'sine', 0.07); window.setTimeout(() => tone(1320, 0.12, 'sine', 0.06), 80);
    advanceRef.current = window.setTimeout(() => { advanceRef.current = null; goNext(); }, 620);
  };

  const onKey = useCallback((ch: string) => {
    const w = wordsRef.current[indexRef.current];
    if (!w || doneRef.current || busyRef.current || modeRef.current === 'recognize') return;
    const m = modeRef.current;
    const ch2 = ch.toLowerCase();
    if (!/^[a-z'-]$/.test(ch2)) return;
    if (!startRef.current) restartTimer();
    const expect = lettersOf(w.w);
    const t = typedRef.current;
    if (t.length >= expect.length) return;
    if (ch2 === expect[t.length]) {
      const next = t + ch2;
      rightKeysRef.current += 1; setRightKeys(rightKeysRef.current);
      typedRef.current = next; setTyped(next);
      setCursor(next.length);
      tone(620 + Math.min(300, next.length * 28), 0.05, 'triangle', 0.045);
      if (next.length === expect.length) {
        const wasRevealed = revealedRef.current;
        commitWord(wasRevealed);
      }
      void m;
    } else {
      wrongKeysRef.current += 1; setWrongKeys(wrongKeysRef.current);
      comboRef.current = 0; setCombo(0);
      setShake(true);
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = window.setTimeout(() => { setShake(false); wrongTimerRef.current = null; }, 320);
      tone(190, 0.11, 'square', 0.05);
    }
  }, [commitWord]);

  const backspace = useCallback(() => {
    if (doneRef.current || busyRef.current) return;
    setTyped((t) => { const n = t.slice(0, -1); typedRef.current = n; return n; });
    setCursor((c) => Math.max(0, c - 1));
  }, []);

  const reveal = useCallback(() => {
    if (!current || doneRef.current || busyRef.current || modeRef.current === 'recognize') return;
    if (revealedRef.current) return;
    revealedRef.current = true; setRevealed(true);
    speakText(current.w, 0.85);
  }, [current]);

  const selfRate = useCallback((known: boolean) => {
    const w = wordsRef.current[indexRef.current];
    if (!w || doneRef.current || busyRef.current || modeRef.current !== 'recognize') return;
    if (!startRef.current) restartTimer();
    if (known) { rightKeysRef.current += 1; setRightKeys(rightKeysRef.current); }
    commitWord(!known);
  }, [commitWord]);

  const switchMode = (m: Mode) => {
    if (m === mode || loading) return;
    resetSession(wordsRef.current, m);
  };

  const quit = () => {
    clearTimers(); stopSpeak();
    if (answeredRef.current > 0 && !doneRef.current && !window.confirm('退出本次拼写练习？本轮进度不会记录。')) return;
    nav('/study');
  };

  /* 全局键盘：字母输入 + Ctrl 快捷键 */
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (showResult) return;
      if (e.ctrlKey && !e.altKey && !e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === 'q') { e.preventDefault(); quit(); }
        else if (k === 'a') { e.preventDefault(); reveal(); }
        else if (k === 'd') { e.preventDefault(); if (current) speakText(current.w, 0.85); }
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const active = document.activeElement as HTMLElement | null;
      if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
      if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }
      if (modeRef.current === 'recognize') {
        if (e.key === '1' || e.key === 'ArrowLeft') { e.preventDefault(); selfRate(true); }
        if (e.key === '2' || e.key === 'ArrowRight') { e.preventDefault(); selfRate(false); }
        if (e.key === ' ') { e.preventDefault(); if (current) speakText(current.w, 0.85); }
        return;
      }
      if (e.key.length === 1) { onKey(e.key); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onKey, backspace, reveal, selfRate, showResult, current]);

  const played = rightKeys + wrongKeys;
  const accuracy = played > 0 ? Math.round((rightKeys / played) * 100) : 100;
  const accuracyShown = answeredWords > 0 ? Math.round((correctWords / answeredWords) * 100) : accuracy;
  const progress = total > 0 ? (index + (doneRef.current ? 1 : 0)) / total : 0;
  const palette = current ? paletteOf(current) : PALETTES[0];
  const zhParts = String(current?.zh || '').split(/[；;]/).map((s) => s.trim()).filter(Boolean);
  const pos = String(current?.pos || '').trim();
  const wordDone = typed.length === target.length && busyRef.current;

  if (loading) {
    return <div className="card"><div className="row" style={{ gap: 8 }}><Loader2 size={16} className="spin" /> 正在准备拼写词卡…</div></div>;
  }
  if (err || !current) {
    return (
      <div className="card">
        <div className="row between wrap">
          <span>加载失败：{err || '没有可练习的单词'}</span>
          <button className="btn btn-soft btn-sm" onClick={() => loadWords()}>重新加载</button>
        </div>
      </div>
    );
  }

  const handleSoftKey = (k: string) => {
    if (k === 'back') backspace();
    else onKey(k);
  };

  return (
    <div className="spell-page">
      <div className="spell-top">
        <div className="spell-top-left">
          <button className="spell-back" onClick={quit} title="退出（Ctrl+Q）"><ArrowLeft size={18} /></button>
          <div>
            <div className="spell-unit">高考核心词 · 拼写训练</div>
            <div className="spell-unit-sub">共 {total} 词 <i /> 已练 {Math.min(index + (doneRef.current ? 1 : 0), total)} 词</div>
          </div>
        </div>

        <div className="spell-stats">
          <div className="spell-stat"><span>耗时</span><b>{fmtClock(seconds)}</b></div>
          <div className="spell-stat"><span>连击</span><b className={combo > 0 ? 'hot' : ''}>x{combo}</b></div>
          <div className="spell-stat"><span>正确率</span><b>{accuracyShown}%</b></div>
        </div>

        <div className="spell-top-right">
          <div className="spell-modes" role="tablist" aria-label="拼写模式">
            <button role="tab" aria-selected={mode === 'dictation'} className={mode === 'dictation' ? 'active' : ''} onClick={() => switchMode('dictation')} title="只听发音，不看释义">
              <span className="bolt">⚡</span> 听写模式
            </button>
            <button role="tab" aria-selected={mode === 'spell'} className={mode === 'spell' ? 'active' : ''} onClick={() => switchMode('spell')} title="看图看释义，按顺序拼写">
              <Keyboard size={13} /> 拼写
            </button>
            <button role="tab" aria-selected={mode === 'recognize'} className={mode === 'recognize' ? 'active' : ''} onClick={() => switchMode('recognize')} title="看词自评认识或不认识">
              <Check size={13} /> 认识 <small>{correctWords}/{total}</small>
            </button>
          </div>
          <button className="spell-tool" onClick={() => loadWords(true)} title="换一批词"><RefreshCw size={15} /></button>
          <button className={`spell-tool ${softKb ? 'active' : ''}`} onClick={() => setSoftKb((v) => !v)} title="屏幕键盘">
            <Keyboard size={16} />
          </button>
        </div>
      </div>

      <div className="spell-progress" aria-hidden="true"><i style={{ width: `${Math.round(Math.min(1, progress) * 100)}%` }} /></div>

      <div className="spell-body">
        <div className="spell-center">
          <div className={`spell-art-card ${shake ? 'shake' : ''} ${cheer ? 'cheer' : ''}`}>
            <div className="spell-art">
              <WordArt word={current.w} scene={current.scene || 'spark'} palette={palette} caption={current.caption || ''} rounded={false} showLabel={false} />
              {mode === 'dictation' && (
                <div className="spell-dictation-veil">
                  <div className="sdv-mic"><Volume2 size={26} /></div>
                  <div className="sdv-title">听发音，拼出这个单词</div>
                  <div className="sdv-sub">共 {target.length} 个字母 · 按 Ctrl+D 可重听</div>
                </div>
              )}
            </div>
            <div className="spell-art-foot">
              <span className="spell-ipa">{current.phonetic || '—'}</span>
              <button className="spell-sound" onClick={() => speakText(current.w, 0.85)} title="朗读（Ctrl+D）" aria-label="朗读单词">
                <Volume2 size={18} />
              </button>
            </div>
          </div>

          {mode === 'recognize' ? (
            <div className="spell-recognize">
              <div className="spell-word-full">{current.w}</div>
              <div className="spell-zh">
                {pos && <span className="spell-pos">{/\.$/.test(pos) ? pos : `${pos}.`}</span>}
                <span>{zhParts.join('，')}</span>
              </div>
              <div className="spell-recognize-btns">
                <button className="btn btn-soft spell-rec-btn know" onClick={() => selfRate(true)}><Check size={16} /> 认识 <small>1</small></button>
                <button className="btn btn-soft spell-rec-btn unknown" onClick={() => selfRate(false)}><X size={16} /> 不认识 <small>2</small></button>
              </div>
              <div className="spell-rec-tip">看英文想起中文意思？点“认识”；想不起来点“不认识”，下一轮会再出现。</div>
            </div>
          ) : (
            <>
              <div className={`spell-word ${shake ? 'shake' : ''} ${cheer ? 'cheer' : ''}`} aria-live="polite">
                <div className="spell-slots">
                  {target.map((ch, i) => {
                    const filled = i < typed.length;
                    const isCursor = i === typed.length && !busyRef.current;
                    return (
                      <span key={i} className={`spell-slot ${filled ? 'filled' : ''} ${isCursor ? 'current' : ''} ${revealed && !filled ? 'ghost' : ''}`}>
                        {filled ? typed[i] : revealed ? ch : ''}
                      </span>
                    );
                  })}
                </div>
                <div className="spell-underline">
                  {target.map((_, i) => <i key={i} className={i < typed.length ? 'on' : i === typed.length ? 'cur' : ''} />)}
                </div>
              </div>
              <div className="spell-dots" aria-hidden="true">
                {target.map((_, i) => <span key={i} className={i < typed.length ? 'on' : i === typed.length ? 'cur' : ''} />)}
              </div>
              {mode === 'spell' || showZh ? (
                <div className="spell-zh">
                  {pos && <span className="spell-pos">{/\.$/.test(pos) ? pos : `${pos}.`}</span>}
                  <span>{zhParts.join('，')}</span>
                </div>
              ) : (
                <div className="spell-zh muted-line">
                  <button className="spell-show-zh" onClick={() => setShowZh(true)}><Eye size={14} /> 听写中 · 完成后查看释义</button>
                </div>
              )}
              {mode === 'spell' && revealed && <div className="spell-revealed-tip">已查看答案，本词不计入正确率</div>}
            </>
          )}
        </div>

        {softKb && (
          <div className="spell-kb" aria-label="屏幕键盘">
            {KEY_ROWS.map((row, ri) => (
              <div key={ri} className="spell-kb-row">
                {ri === 1 && <span className="spell-kb-pad" />}
                {row.split('').map((k) => (
                  <button key={k} className="spell-key" onClick={() => handleSoftKey(k)} disabled={mode === 'recognize' || !!done}>
                    {k}
                  </button>
                ))}
                {ri === 1 && <span className="spell-kb-pad" />}
                {ri === 2 && <button className="spell-key wide" onClick={() => handleSoftKey('back')} aria-label="退格"><Delete size={16} /></button>}
              </div>
            ))}
            <div className="spell-kb-row">
              <button className="spell-key space" onClick={() => { if (mode === 'spell' && !revealed) { setRevealed(true); } }} disabled={mode !== 'spell'}>
                {revealed ? '已显示提示' : '看提示（Ctrl+A）'}
              </button>
            </div>
          </div>
        )}

        <div className="spell-hints">
          <span><kbd>Ctrl</kbd><kbd>Q</kbd> 退出</span>
          <span><kbd>Ctrl</kbd><kbd>A</kbd> {revealed ? '已查看答案' : '查看答案'}</span>
          <span><kbd>Ctrl</kbd><kbd>D</kbd> 朗读</span>
          {mode === 'recognize' && <span><kbd>1</kbd> 认识 <kbd>2</kbd> 不认识</span>}
          {mode === 'dictation' && (
            <button className="spell-hint-btn" onClick={() => setShowZh((v) => !v)}>
              {showZh ? <EyeOff size={13} /> : <Eye size={13} />} {showZh ? '隐藏释义' : '显示释义'}
            </button>
          )}
        </div>
      </div>

      {showResult && done && (
        <div className="spell-result-mask">
          <div className="spell-result-card">
            <Badge tone="coral"><Sparkles size={12} /> 本轮拼写完成</Badge>
            <div className="spell-result-score">{done.score}<small>分</small></div>
            <div className="spell-result-sub">本轮 {done.total} 词 · 正确 {done.correct} 词 · 最高连击 x{done.maxCombo}</div>
            <div className="spell-result-grid">
              <div className="sr-cell"><Ring value={done.accuracy / 100} size={92} stroke={9} color="#ffb703" track="rgba(255,255,255,.14)"><div><div className="ring-num" style={{ fontSize: 22, color: '#fff' }}>{done.accuracy}%</div></div></Ring><span>正确率</span></div>
              <div className="sr-cell"><div className="sr-num"><Clock3 size={16} /> {fmtClock(done.seconds)}</div><span>用时</span></div>
              <div className="sr-cell"><div className="sr-num"><Flame size={16} /> x{done.maxCombo}</div><span>最高连击</span></div>
              <div className="sr-cell"><div className="sr-num"><Target size={16} /> {saved ? `${saved.accuracy}%` : saving ? '…' : '—'}</div><span>已记录</span></div>
            </div>
            <div className="spell-result-words">
              {words.map((w) => <span key={w.id} className="gr-word-chip"><b>{w.w}</b><i>{w.zhShort || w.zh}</i></span>)}
            </div>
            <div className="spell-result-actions">
              <button className="btn btn-primary" onClick={() => resetSession(words, mode)}><RotateCcw size={15} /> 再练一轮</button>
              <button className="btn btn-ghost" onClick={() => loadWords(true)}><RefreshCw size={15} /> 换一批词</button>
              <button className="btn btn-ghost" onClick={() => nav('/study')}>返回背词</button>
            </div>
            <div className="spell-result-note"><Info size={12} /> 拼写训练只记录练习结果，不改写遗忘曲线；记忆曲线仍由「开始背词」的四档评分更新。</div>
          </div>
        </div>
      )}

      {wordDone && <div className="spell-complete-flash" aria-hidden="true"><Trophy size={18} /> +100</div>}
    </div>
  );
}
