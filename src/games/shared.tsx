import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, CheckCircle2, XCircle, ArrowRight, Sparkles } from 'lucide-react';
import { speakText, shuffle } from '../api';
import { audio } from '../audio';

export interface GameWord {
  id: string; w: string; phonetic?: string; pos?: string; zh: string; zhShort: string;
  core?: string; scene?: string; palette?: string[]; caption?: string; isCore?: boolean; source?: string;
  memory?: any;
}
export interface GameResult {
  score: number; correct: number; total: number; words: string[]; durationMs: number; wrongWords?: string[];
}

/** 跨游戏错词袋：本局答错的单词 id 会在结算时随战绩提交到游戏错词本 */
const mistakeBag = new Set<string>();
export function recordGameMistake(id: string | undefined | null) { const k = String(id || '').toLowerCase().trim(); if (k) mistakeBag.add(k); }
export function resetGameMistakes() { mistakeBag.clear(); }
export function drainGameMistakes(): string[] { const list = [...mistakeBag]; mistakeBag.clear(); return list; }
export interface GameProps {
  pack: GameWord[];
  onFinish: (r: GameResult) => void;
}

const FALLBACK_MEANINGS = ['放弃；抛弃', '适应；改编', '丰富的；大量的', '集中；专注', '不可避免的', '坚持不懈的', '使转变；改变', '雄心；抱负', '同情；同理心', '值得注意的；非凡的'];
export function shortZh(zh: string): string {
  const s = String(zh || '').split(/[；;，,（(]/)[0].trim();
  return s.length > 14 ? `${s.slice(0, 14)}…` : s || '—';
}
export function ensurePack(pack: GameWord[], min = 6): GameWord[] {
  const list = [...(pack || [])];
  const fillers = [
    { id: 'abandon', w: 'abandon', zh: '放弃；抛弃', zhShort: '放弃；抛弃' }, { id: 'ambition', w: 'ambition', zh: '雄心；抱负', zhShort: '雄心；抱负' },
    { id: 'abundant', w: 'abundant', zh: '丰富的；大量的', zhShort: '丰富的；大量的' }, { id: 'adapt', w: 'adapt', zh: '适应；改编', zhShort: '适应；改编' },
    { id: 'challenge', w: 'challenge', zh: '挑战', zhShort: '挑战' }, { id: 'confidence', w: 'confidence', zh: '信心', zhShort: '信心' },
  ];
  for (const f of fillers) if (list.length < min && !list.some((x) => x.id === f.id)) list.push({ ...f, pos: '', phonetic: '' });
  return list;
}

export function buildOptions(word: GameWord, pack: GameWord[]): { label: string; correct: boolean }[] {
  const correct = word.zhShort || shortZh(word.zh);
  const seen = new Set([correct]);
  const distractors: string[] = [];
  for (const w of shuffle(pack.filter((x) => x.id !== word.id))) {
    const z = w.zhShort || shortZh(w.zh);
    if (!seen.has(z)) { seen.add(z); distractors.push(z); }
    if (distractors.length >= 2) break;
  }
  for (const f of FALLBACK_MEANINGS) {
    if (distractors.length >= 2) break;
    if (!seen.has(f)) { seen.add(f); distractors.push(f); }
  }
  return shuffle([{ label: correct, correct: true }, ...distractors.slice(0, 2).map((label) => ({ label, correct: false }))]);
}

interface QuizProps {
  word: GameWord | null;
  pack: GameWord[];
  title?: string;
  hint?: string;
  onDone: (correct: boolean, word: GameWord) => void;
}
/** 全局词义配对弹窗：游戏暂停 → 三选一 → 自动朗读与反馈 → 继续 */
export function WordQuizModal({ word, pack, title = '词义空投', hint = '选出正确的中文释义', onDone }: QuizProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const doneRef = useRef(false);
  const timerRef = useRef<any>(null);
  const options = useMemo(() => (word ? buildOptions(word, pack) : []), [word?.id, pack]); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef({ word, options, onDone });
  latest.current = { word, options, onDone };

  useEffect(() => {
    setPicked(null); doneRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    if (word) { const t = setTimeout(() => speakText(word.w), 120); return () => clearTimeout(t); }
  }, [word?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const finish = (idx: number) => {
    if (doneRef.current) return;
    const { word: w, options: opts, onDone: cb } = latest.current;
    if (!w) return;
    doneRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
    cb(!!opts[idx]?.correct, w);
  };
  const choose = (idx: number) => {
    if (picked !== null || doneRef.current) return;
    setPicked(idx);
    const ok = !!latest.current.options[idx]?.correct;
    if (!ok) recordGameMistake(latest.current.word?.id);
    audio.sfx(ok ? 'correct' : 'wrong');
    speakText(latest.current.word?.w || '');
    timerRef.current = setTimeout(() => finish(idx), 1500);
  };

  useEffect(() => {
    if (!word) return;
    const fn = (e: KeyboardEvent) => {
      if (picked === null && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); choose(Number(e.key) - 1); }
      else if (picked !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); finish(picked); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word?.id, picked]);

  if (!word) return null;
  const correctIdx = options.findIndex((o) => o.correct);
  const wasCorrect = picked !== null && picked === correctIdx;
  return (
    <div className="word-quiz-mask" role="dialog" aria-modal="true">
      <div className="word-quiz-card">
        <div className="wq-top">
          <span className="badge badge-coral"><Sparkles size={12} /> {title}</span>
          <span className="tiny muted">{hint}</span>
        </div>
        <div className="wq-word-row">
          <div>
            <div className="wq-word">{word.w}</div>
            <div className="wq-ph">{word.phonetic || '—'} <span className="pos">{word.pos}</span></div>
          </div>
          <button className="icon-btn" onClick={() => speakText(word.w)} title="朗读"><Volume2 size={18} /></button>
        </div>
        <div className="wq-options">
          {options.map((o, i) => {
            const isPicked = picked === i;
            const showCorrect = picked !== null && o.correct;
            const showWrong = picked !== null && isPicked && !o.correct;
            return (
              <button key={i} className={`wq-opt ${isPicked ? 'picked' : ''} ${showCorrect ? 'correct' : ''} ${showWrong ? 'wrong' : ''}`} disabled={picked !== null} onClick={() => choose(i)}>
                <span className="opt-letter">{['A', 'B', 'C', 'D'][i]}</span>
                <span className="opt-text">{o.label}</span>
                {showCorrect && <CheckCircle2 size={18} />}
                {showWrong && <XCircle size={18} />}
              </button>
            );
          })}
        </div>
        {picked !== null && (
          <div className={`wq-feedback ${wasCorrect ? 'right' : 'wrong'}`}>
            <div className="wq-feedback-main">
              {wasCorrect ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <b>{wasCorrect ? '答对了，继续！' : `正确答案：${options[correctIdx]?.label || word.zhShort}`}</b>
            </div>
            <div className="wq-feedback-sub"><b>{word.w}</b> {word.phonetic} {word.pos} {word.zh}</div>
            <button className="btn btn-primary btn-sm mt-2" onClick={() => finish(picked)}>继续 <ArrowRight size={14} /></button>
          </div>
        )}
        <div className="tiny muted wq-foot">键盘 1–3 选择，答完按 Enter 继续；答对通常会有额外奖励。</div>
      </div>
    </div>
  );
}

export function useGameTimer() {
  const startRef = useRef(Date.now());
  const reset = () => { startRef.current = Date.now(); };
  const elapsed = () => Date.now() - startRef.current;
  return { reset, elapsed };
}

export function formatNum(n: number): string { return Math.round(n).toLocaleString('en-US'); }
