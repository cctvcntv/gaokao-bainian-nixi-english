import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { shuffle, speakText } from '../api';
import { audio } from '../audio';
import type { GameWord } from './shared';

/** 轻量 WebAudio 音效（浏览器禁止自动播放或用户静音时静默降级） */
export function playTone(freq: number, dur = 0.09, type: OscillatorType = 'sine', gain = 0.06) {
  if (!audio.getState().sfx) return;
  try {
    const AC: any = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = gain;
    o.connect(g); g.connect(ctx.destination);
    const t = ctx.currentTime; o.start(t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.stop(t + dur + 0.02);
    setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 500);
  } catch { /* silent */ }
}

export function lettersOf(word: string): string[] {
  return String(word || '').toLowerCase().replace(/[^a-z]/g, '').split('');
}

/** 从词包中为 target 生成 n 个不重复的英文单词选项（含正确答案） */
export function wordOptions(pack: GameWord[], target: GameWord, n = 3): { text: string; correct: boolean }[] {
  const seen = new Set([target.w.toLowerCase()]);
  const distract: string[] = [];
  for (const w of shuffle(pack)) {
    const key = w.w.toLowerCase();
    if (key.length > 14) continue;
    if (seen.has(key)) continue;
    seen.add(key); distract.push(w.w);
    if (distract.length >= n - 1) break;
  }
  for (const f of ['abandon', 'adapt', 'benefit', 'challenge', 'confident', 'effort']) {
    if (distract.length >= n - 1) break;
    if (!seen.has(f)) { seen.add(f); distract.push(f); }
  }
  return shuffle([{ text: target.w, correct: true }, ...distract.slice(0, n - 1).map((text) => ({ text, correct: false }))]);
}

/** 为单词第 pos 个字母生成 n 个字母选项（含正确字母） */
export function letterOptions(word: string, pos: number, n = 3): { text: string; correct: boolean }[] {
  const ls = lettersOf(word);
  const need = ls[pos] || 'a';
  const pool = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const distract: string[] = [];
  // 优先用单词里其他位置的字母做干扰项，增加辨析
  for (const ch of shuffle(ls)) { if (ch !== need && !distract.includes(ch)) distract.push(ch); if (distract.length >= n - 1) break; }
  for (const ch of shuffle(pool)) { if (ch !== need && !distract.includes(ch)) distract.push(ch); if (distract.length >= n - 1) break; }
  return shuffle([{ text: need.toUpperCase(), correct: true }, ...distract.slice(0, n - 1).map((c) => ({ text: c.toUpperCase(), correct: false }))]);
}

export function speakWord(w: string, rate = 0.82) { speakText(w, rate); }

export interface ModeDef { id: string; title: string; sub: string; badge?: string; icon: 'listen' | 'spell' | 'challenge' | 'practice' | 'defend' | 'idle'; tone: string }

const MODE_ICON: Record<string, string> = { listen: '🎧', spell: '⌨️', challenge: '🔥', practice: '🌿', defend: '🛡️', idle: '✨' };

/** 游戏模式选择屏（参考游戏大厅的双玩法卡片） */
export function ModePicker({ title, emoji, tagline, modes, onPick }: { title: string; emoji: string; tagline: string; modes: ModeDef[]; onPick: (id: string) => void }) {
  return (
    <div className="wg-pick">
      <div className="wg-pick-head">
        <span className="wg-pick-emoji">{emoji}</span>
        <div>
          <div className="wg-pick-title">{title}</div>
          <div className="wg-pick-sub">{tagline}</div>
        </div>
      </div>
      <div className="wg-pick-grid">
        {modes.map((m) => (
          <button key={m.id} className={`wg-mode-card tone-${m.tone}`} onClick={() => onPick(m.id)}>
            <div className="wg-mode-art"><span>{MODE_ICON[m.icon] || '🎮'}</span>{m.badge && <em>{m.badge}</em>}</div>
            <div className="wg-mode-body">
              <div className="wg-mode-title">{m.title}</div>
              <div className="wg-mode-sub">{m.sub}</div>
              <span className="wg-mode-play">开始 <i>▶</i></span>
            </div>
          </button>
        ))}
      </div>
      <div className="wg-pick-tip">词包已自动取自你最该复习 / 最该学的词；每局都会触发词义或拼写检测，答对越快连击越高。</div>
    </div>
  );
}

/** 游戏内通用 HUD 顶栏 */
export function WgHud({ left, stats, right, onQuit }: { left?: React.ReactNode; stats: { label: string; value: React.ReactNode; hot?: boolean }[]; right?: React.ReactNode; onQuit: () => void }) {
  return (
    <div className="wg-hud">
      <div className="wg-hud-left">{left || <span className="wg-hud-brand">🎮 单词游乐场</span>}</div>
      <div className="wg-hud-stats">
        {stats.map((s) => <div key={s.label} className="wg-stat"><span>{s.label}</span><b className={s.hot ? 'hot' : ''}>{s.value}</b></div>)}
      </div>
      <div className="wg-hud-right">
        {right}
        <button className="wg-quit" onClick={onQuit} title="退出本局"><X size={15} /></button>
      </div>
    </div>
  );
}

/** 拼写输入框：逐字母校验，支持物理键盘与屏幕键盘 */
export function SpellBox({ word, zh, pos, disabled, shakeKey, onWrong, onDone }: {
  word: string; zh?: string; pos?: string; disabled?: boolean; shakeKey?: number;
  onWrong?: () => void; onDone: () => void;
}) {
  const target = useMemo(() => lettersOf(word), [word]);
  const [typed, setTyped] = useState('');
  const [shake, setShake] = useState(false);
  const [showKb, setShowKb] = useState(false);
  const typedRef = useRef(''); const doneRef = useRef(false);
  const cbRef = useRef({ onWrong, onDone }); cbRef.current = { onWrong, onDone };
  const shakeTimer = useRef<number | null>(null);

  useEffect(() => {
    setTyped(''); typedRef.current = ''; doneRef.current = false; setShake(false);
    const el = document.getElementById('wg-spell-input') as HTMLInputElement | null;
    if (el && !disabled) setTimeout(() => el.focus(), 60);
  }, [word, shakeKey, disabled]);

  useEffect(() => () => { if (shakeTimer.current) window.clearTimeout(shakeTimer.current); }, []);

  const enter = (raw: string) => {
    if (disabled || doneRef.current) return;
    const ch = raw.toLowerCase();
    if (!/^[a-z]$/.test(ch)) return;
    if (typedRef.current.length >= target.length) return;
    if (ch === target[typedRef.current.length]) {
      const next = typedRef.current + ch;
      typedRef.current = next; setTyped(next);
      playTone(560 + next.length * 30, 0.05, 'triangle', 0.04);
      if (next.length === target.length) {
        doneRef.current = true;
        playTone(920, 0.12, 'sine', 0.06);
        cbRef.current.onDone();
      }
    } else {
      setShake(true);
      if (shakeTimer.current) window.clearTimeout(shakeTimer.current);
      shakeTimer.current = window.setTimeout(() => setShake(false), 300);
      playTone(180, 0.1, 'square', 0.045);
      cbRef.current.onWrong?.();
    }
  };

  const back = () => { if (doneRef.current || disabled) return; const n = typedRef.current.slice(0, -1); typedRef.current = n; setTyped(n); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled || doneRef.current) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Backspace') { back(); return; }
      if (/^[a-zA-Z]$/.test(e.key)) enter(e.key); // 无论焦点在哪都能直接拼写
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, word]);

  return (
    <div className={`wg-spell ${shake ? 'shake' : ''}`}>
      {(zh || pos) && <div className="wg-spell-zh">{pos && <b>{/\.$/.test(pos) ? pos : `${pos}.`}</b>} {zh}</div>}
      <div className="wg-spell-slots">
        {target.map((ch, i) => (
          <span key={i} className={`wg-slot ${i < typed.length ? 'on' : ''} ${i === typed.length && !doneRef.current ? 'cur' : ''}`}>{i < typed.length ? typed[i] : ''}</span>
        ))}
      </div>
      <input
        id="wg-spell-input" className="wg-spell-native" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        aria-label="拼写输入" value={typed} disabled={disabled}
        onChange={(e) => { const v = e.target.value; if (v.length > typedRef.current.length) enter(v.slice(-1)); else back(); }}
        onKeyDown={(e) => { if (e.key === 'Backspace') { e.preventDefault(); back(); } }}
      />
      <button type="button" className="wg-kb-toggle" onClick={() => setShowKb((v) => !v)}>{showKb ? '收起键盘' : '屏幕键盘'}</button>
      {showKb && (
        <div className="wg-kb">
          {['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row, ri) => (
            <div key={ri} className="wg-kb-row">
              {ri === 1 && <span className="wg-kb-pad" />}
              {row.split('').map((k) => <button key={k} type="button" className="wg-key" onClick={() => enter(k)} disabled={disabled}>{k}</button>)}
              {ri === 1 && <span className="wg-kb-pad" />}
              {ri === 2 && <button type="button" className="wg-key wide" onClick={back} disabled={disabled}>⌫</button>}
            </div>
          ))}
        </div>
      )}
      <div className="wg-spell-tip">按顺序拼出单词，也可点“屏幕键盘”；拼错会晃动并清零连击。</div>
    </div>
  );
}

/** 无道具卡顿的 rAF 循环 Hook */
export function useRaf(cb: (dt: number, now: number) => void, active: boolean) {
  const ref = useRef(cb); ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let last = performance.now(); let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ref.current(dt, now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

/** 计时器（从开始计时到结束，返回秒数） */
export function useElapsed(active: boolean, resetKey: number) {
  const [sec, setSec] = useState(0);
  const startRef = useRef(Date.now());
  useEffect(() => { startRef.current = Date.now(); setSec(0); }, [resetKey]);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setSec(Math.floor((Date.now() - startRef.current) / 1000)), 250);
    return () => window.clearInterval(id);
  }, [active]);
  const elapsedMs = () => Date.now() - startRef.current;
  return { sec, elapsedMs };
}
