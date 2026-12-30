import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Volume2, CheckCircle2, XCircle, Sparkles, RotateCcw, Trophy, BookMarked, ArrowRight } from 'lucide-react';
import { apiGet, apiPost, speakText, shuffle } from '../api';
import { audio } from '../audio';
import { Loading, PageHead, Badge, Bar } from '../components/ui';
import { buildOptions, type GameWord } from '../games/shared';

interface MistakeWord { id: string; w: string; phonetic?: string; pos?: string; zh: string; zhShort: string; count: number }

export default function MistakeDrillPage() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [questions, setQuestions] = useState<MistakeWord[]>([]);
  const [pool, setPool] = useState<GameWord[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<{ id: string; correct: boolean }[]>([]);
  const [phase, setPhase] = useState<'playing' | 'done'>('playing');
  const [summary, setSummary] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const startRef = useRef(Date.now());

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const d = await apiGet('/api/games/mistakes/drill?count=10');
      const words: MistakeWord[] = d.words || [];
      setPool((d.pool || []) as GameWord[]);
      setQuestions(shuffle(words).slice(0, 10));
      setIdx(0); setPicked(null); setResults([]); setPhase('playing'); setSummary(null);
      startRef.current = Date.now();
    } catch (e: any) { setErr(e.message || '加载错词特训失败'); } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    audio.setBgm('calm');
    return () => { audio.setBgm('none'); };
  }, [load]);

  const cur = questions[idx];
  const options = useMemo(() => (cur ? buildOptions(cur, pool.length ? pool : [cur]) : []), [cur?.id, pool]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cur && picked === null && phase === 'playing') {
      const t = setTimeout(() => speakText(cur.w), 180);
      return () => clearTimeout(t);
    }
  }, [cur?.id, picked, phase]);

  const choose = (i: number) => {
    if (!cur || picked !== null || phase !== 'playing') return;
    const ok = !!options[i]?.correct;
    setPicked(i); audio.unlock();
    audio.sfx(ok ? 'correct' : 'wrong');
    speakText(cur.w);
    setResults((prev) => [...prev, { id: cur.id, correct: ok }]);
  };

  const finish = async (finalResults: { id: string; correct: boolean }[]) => {
    setPhase('done'); setSubmitting(true);
    const right = finalResults.filter((r) => r.correct).map((r) => r.id);
    const wrong = finalResults.filter((r) => !r.correct).map((r) => r.id);
    try {
      const res = await apiPost('/api/games/mistakes/review', { right, wrong, durationMs: Date.now() - startRef.current });
      setSummary(res);
      audio.sfx(right.length >= wrong.length ? 'win' : 'lose');
    } catch (e: any) {
      setSummary({ error: e.message || '特训结果同步失败' });
    } finally { setSubmitting(false); }
  };

  const next = () => {
    if (picked === null || !cur) return;
    if (idx + 1 >= questions.length) {
      const doneList = results.some((r) => r.id === cur.id) ? results : [...results, { id: cur.id, correct: !!options[picked]?.correct }];
      void finish(doneList);
      return;
    }
    setPicked(null); setIdx((n) => n + 1);
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const fn = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (picked === null && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); choose(Number(e.key) - 1); }
      else if (picked !== null && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, picked, idx, results, options, cur]);

  const rightCount = results.filter((r) => r.correct).length;
  const wrongCount = results.length - rightCount;
  const total = questions.length;
  const curOptions = options;
  const correctIdx = curOptions.findIndex((o) => o.correct);
  const wasCorrect = picked !== null && picked === correctIdx;

  return (
    <div className="md-page">
      <PageHead
        title="错词特训 · 游戏错词强化"
        sub="把游戏里答错的词重新过一遍：答对减少 1 次错误次数，错误次数清零后自动移出错词本；答错会累加错误次数。"
        actions={<button className="btn btn-ghost" onClick={() => { audio.sfx('click'); nav('/relax'); }}><ArrowLeft size={15} /> 返回单词游乐场</button>}
      />

      {loading ? <div className="card"><Loading text="正在整理你的游戏错词…" /></div>
        : err ? <div className="card">加载失败：{err} <button className="btn btn-soft btn-sm" onClick={() => load()}>重试</button></div>
          : total === 0 && phase === 'playing' ? (
            <div className="card md-empty">
              <div className="md-empty-icon"><BookMarked size={30} /></div>
              <div className="md-empty-title">错词本里还没有词</div>
              <div className="small muted">先去玩一局听音或拼写游戏，答错的单词会自动收集到这里；也可以在「游戏错词本」里看到它们。</div>
              <div className="row mt-3" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={() => { audio.sfx('click'); nav('/relax'); }}><Sparkles size={15} /> 去单词游乐场</button>
                <button className="btn btn-soft" onClick={() => { audio.sfx('click'); nav('/words'); }}>去词库背词</button>
              </div>
            </div>
          ) : phase === 'done' ? (
            <div className="card md-done">
              <div className="md-done-icon"><Trophy size={32} /></div>
              <div className="md-done-title">本轮错词特训完成！</div>
              <div className="md-done-sub">答对 {rightCount} / {total} 题{total > 0 ? ` · 正确率 ${Math.round((rightCount / total) * 100)}%` : ''}</div>
              {submitting ? <div className="small muted mt-2">正在同步错词本…</div> : summary?.error ? (
                <div className="md-summary err">特训结果未能同步：{summary.error}</div>
              ) : summary && (
                <div className="md-summary-grid">
                  <div className="md-sum-item"><span>消除错词</span><b>{summary.mastered}</b><small>错误次数清零</small></div>
                  <div className="md-sum-item"><span>减少次数</span><b>{summary.reduced}</b><small>答对但仍有余额</small></div>
                  <div className="md-sum-item"><span>错词加强</span><b>{summary.reinforced}</b><small>答错重新累计</small></div>
                  <div className="md-sum-item"><span>错词本剩余</span><b>{summary.remaining}</b><small>越练越少</small></div>
                </div>
              )}
              {summary && !summary.error && summary.remaining === 0 && <div className="md-allclear">🎉 当前错词本已清空，所有错词都已巩固！</div>}
              <div className="row mt-3" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={() => { audio.sfx('click'); load(); }}><RotateCcw size={15} /> 再来一轮</button>
                <button className="btn btn-soft" onClick={() => { audio.sfx('click'); nav('/relax'); }}>返回单词游乐场</button>
                <button className="btn btn-ghost" onClick={() => { audio.sfx('click'); nav('/study?mode=review'); }}>回去复习 <ArrowRight size={14} /></button>
              </div>
            </div>
          ) : cur && (
            <div className="card md-card">
              <div className="md-topbar">
                <Badge tone="coral"><BookMarked size={12} /> 错词特训</Badge>
                <span className="small muted">第 {idx + 1} / {total} 题</span>
              </div>
              <div className="mt-2"><Bar value={(idx + (picked !== null ? 1 : 0)) / total} height={7} color="var(--coral)" /></div>
              <div className="md-word-row">
                <div>
                  <div className="md-word">{cur.w}</div>
                  <div className="md-ph">{cur.phonetic || '—'} <span className="pos">{cur.pos}</span> <span className="md-wrong-tag">错 {cur.count} 次</span></div>
                </div>
                <button className="icon-btn" onClick={() => { audio.unlock(); speakText(cur.w); }} title="朗读" aria-label={`朗读 ${cur.w}`}><Volume2 size={20} /></button>
              </div>
              <div className="tiny muted" style={{ marginBottom: 8 }}>选出正确的中文释义（点击或按 1–3；答完按 Enter 下一题）</div>
              <div className="md-options">
                {curOptions.map((o, i) => {
                  const isPicked = picked === i;
                  const showCorrect = picked !== null && o.correct;
                  const showWrong = picked !== null && isPicked && !o.correct;
                  return (
                    <button key={i} className={`md-opt ${isPicked ? 'picked' : ''} ${showCorrect ? 'correct' : ''} ${showWrong ? 'wrong' : ''}`} disabled={picked !== null} onClick={() => choose(i)}>
                      <span className="opt-letter">{['A', 'B', 'C', 'D'][i]}</span>
                      <span className="md-opt-text">{o.label}</span>
                      {showCorrect && <CheckCircle2 size={18} />}
                      {showWrong && <XCircle size={18} />}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <div className={`md-feedback ${wasCorrect ? 'right' : 'wrong'}`}>
                  <div className="md-feedback-main">
                    {wasCorrect ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                    <b>{wasCorrect ? '答对了！结算后这个词的错误次数 -1' : `正确答案：${curOptions[correctIdx]?.label || cur.zhShort}`}</b>
                  </div>
                  <div className="md-feedback-sub"><b>{cur.w}</b> {cur.phonetic} {cur.pos} {cur.zh}</div>
                  <button className="btn btn-primary btn-sm mt-2" onClick={next}>{idx + 1 >= total ? '查看特训结果' : '下一题'} <ArrowRight size={14} /></button>
                </div>
              )}
              <div className="tiny muted mt-2">当前进度：答对 {rightCount} · 答错 {wrongCount}；本特训不改写记忆曲线，只帮助你集中消灭游戏里的错词。</div>
            </div>
          )}
    </div>
  );
}
