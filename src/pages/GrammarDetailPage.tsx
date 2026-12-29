import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Lightbulb, AlertTriangle, CheckCircle2, XCircle, RotateCcw, Target, Sparkles, Layers } from 'lucide-react';
import { apiGet, apiPost, refreshShell } from '../api';
import { Loading, Badge, Bar, Ring, useToast } from '../components/ui';
import AiExplainModal from '../components/AiExplainModal';

export default function GrammarDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [mod, setMod] = useState<any>(null);
  const [modules, setModules] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [answers, setAnswers] = useState<Record<number, any>>({});
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [aiBody, setAiBody] = useState<any>(null);
  const quizRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMod(null); setErr(''); setAnswers({}); setResult(null);
    Promise.all([apiGet(`/api/grammar/${id}`), apiGet('/api/grammar')]).then(([d, list]) => { setMod(d); setModules(list.modules || []); }).catch((e) => setErr(e.message));
  }, [id]);

  const submit = async () => {
    if (!mod || result) return;
    const unanswered = mod.quiz.length - Object.keys(answers).length;
    if (unanswered > 0) { toast(`还有 ${unanswered} 题没作答`); return; }
    setBusy(true);
    try {
      const res = await apiPost(`/api/grammar/${id}/submit`, { answers: mod.quiz.map((_: any, i: number) => answers[i] ?? ''), durationMs: 0 });
      if (res.total && res.score / res.total >= 0.6) window.dispatchEvent(new CustomEvent('pet:cheer'));
      setResult(res);
      setMod((m: any) => ({ ...m, progress: { ...(m.progress || {}), mastery: res.mastery, attempts: (m.progress?.attempts || 0) + 1, lastScore: res.score, lastTotal: res.total } }));
      if (res.score === res.total) toast('全对！这个模块可以打勾了', 'success'); else toast(`答对 ${res.score}/${res.total}，看解析把错因写下来`, 'info');
      refreshShell();
    } catch (e: any) { toast(e.message || '提交失败'); } finally { setBusy(false); }
  };

  if (err) return <div className="card">加载失败：{err} <button className="btn btn-soft btn-sm" onClick={() => nav('/grammar')}>返回语法图谱</button></div>;
  if (!mod) return <div className="card"><Loading text="正在展开讲解…" /></div>;

  const idx = modules.findIndex((m) => m.id === id);
  const nextMod = modules.length ? modules[(idx + 1) % modules.length] : null;
  const progress = mod.progress;
  const answered = Object.keys(answers).length;

  return (
    <div className="grammar-detail">
      <div className="row between wrap" style={{ marginBottom: 12 }}>
        <button className="link-btn" onClick={() => nav('/grammar')}><ArrowLeft size={15} /> 返回语法图谱</button>
        <div className="row" style={{ gap: 8 }}>
          {nextMod && <button className="btn btn-ghost btn-sm" onClick={() => nav(`/grammar/${nextMod.id}`)}>下一模块：{nextMod.title} <ArrowRight size={14} /></button>}
        </div>
      </div>

      <div className="grammar-hero">
        <div className="hero-bgword" style={{ fontSize: 120, right: 10, left: 'auto' }}>GRAMMAR</div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
            <Badge tone="coral">{mod.level}</Badge>
            <Badge tone="violet">{mod.en}</Badge>
            {progress && <Badge tone={progress.mastery >= 0.85 ? 'green' : 'amber'}>掌握度 {Math.round(progress.mastery * 100)}%</Badge>}
          </div>
          <div className="grammar-title">{mod.title}</div>
          <div className="grammar-tagline">{mod.tagline}</div>
          <div className="grammar-hook">{mod.hook}</div>
          {progress && (
            <div className="grammar-hero-progress">
              <Bar value={progress.mastery} height={7} color="#ffb703" track="rgba(255,255,255,.15)" />
              <span>已测 {progress.attempts} 次{progress.lastTotal ? ` · 上次 ${progress.lastScore}/${progress.lastTotal}` : ''}</span>
            </div>
          )}
        </div>
      </div>

      <div className="two-col mt-4" style={{ alignItems: 'start' }}>
        <div className="grid" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-title"><BookOpen size={17} /> 核心规则 <span className="small muted" style={{ fontWeight: 400 }}>· {mod.rules.length} 条</span></div>
            <div className="rule-list">
              {mod.rules.map((r: any, i: number) => (
                <div key={i} className="rule-item">
                  <div className="rule-no">{i + 1}</div>
                  <div className="grow">
                    <div className="rule-title">{r.t}</div>
                    <div className="rule-body">{r.b}</div>
                    {r.ex && <div className="rule-ex">{r.ex}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-title"><Sparkles size={17} /> 典型例句</div>
            <div className="example-list mt-2">
              {mod.examples.map((e: any, i: number) => (
                <div key={i} className="example-row">
                  <div className="example-en">{e.en}</div>
                  <div className="example-zh">{e.zh}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="mnemonic-card">
            <div className="row" style={{ gap: 7, marginBottom: 6 }}><Lightbulb size={17} /><b>记忆口诀</b></div>
            <div className="mnemonic-text">{mod.mnemonic}</div>
          </div>
          <div className="card">
            <div className="card-title"><AlertTriangle size={17} color="var(--red)" /> 易错陷阱</div>
            <div className="trap-list mt-2">
              {mod.traps.map((t: string, i: number) => <div key={i} className="trap-item"><span>×</span><p>{t}</p></div>)}
            </div>
          </div>
        </div>
      </div>

      <div className="card mt-4" ref={quizRef}>
        <div className="row between wrap">
          <div>
            <div className="card-title"><Target size={18} /> 当堂检测 <span className="small muted" style={{ fontWeight: 400 }}>· {mod.quiz.length} 题</span></div>
            <div className="card-sub">先独立做，再看解析；错题回到上面对应规则，用自己的话复述一遍。</div>
          </div>
          {result ? (
            <div className="quiz-result-head">
              <Ring value={result.ratio} size={82} stroke={8} color={result.ratio >= 0.85 ? 'var(--green)' : result.ratio >= 0.6 ? 'var(--amber)' : 'var(--red)'}>
                <div><div className="ring-num" style={{ fontSize: 24 }}>{result.score}/{result.total}</div><div className="ring-cap">得分</div></div>
              </Ring>
              <div><div className="strong" style={{ fontSize: 17 }}>{result.ratio >= 0.85 ? '掌握得很稳，已通关' : '还有漏洞，看解析再练一次'}</div><div className="small muted">模块掌握度 {Math.round(result.mastery * 100)}% · +{result.xpEarned} XP</div></div>
            </div>
          ) : <span className="small muted">{answered}/{mod.quiz.length} 已作答</span>}
        </div>

        <div className="quiz-list">
          {mod.quiz.map((q: any, qi: number) => {
            const detail = result?.details?.[qi];
            const locked = !!result;
            return (
              <div key={qi} className={`quiz-item ${detail ? (detail.correct ? 'is-right' : 'is-wrong') : ''}`}>
                <div className="quiz-q"><span className="quiz-qno">{qi + 1}</span><span>{q.q}</span></div>
                {q.type === 'choice' ? (
                  <div className="quiz-options">
                    {q.options.map((opt: string, oi: number) => {
                      const selected = Number(answers[qi]) === oi;
                      const isAnswer = locked && detail && detail.answer === oi;
                      const wrongPick = locked && selected && !detail.correct;
                      return (
                        <button key={oi} className={`quiz-opt ${selected ? 'selected' : ''} ${isAnswer ? 'correct' : ''} ${wrongPick ? 'wrong' : ''}`} disabled={locked} onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}>
                          <span className="opt-letter">{String.fromCharCode(65 + oi)}</span><span className="opt-text">{opt}</span>
                          {isAnswer && <CheckCircle2 size={17} />}{wrongPick && <XCircle size={17} />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="fill-row">
                    <input className={`input fill-input ${detail ? (detail.correct ? 'is-right' : 'is-wrong') : ''}`} value={answers[qi] ?? ''} disabled={locked} onChange={(e) => setAnswers((a) => ({ ...a, [qi]: e.target.value }))} placeholder="在此填入答案…" onKeyDown={(e) => { if (e.key === 'Enter' && !result) submit(); }} />
                    {detail && (detail.correct ? <CheckCircle2 size={20} color="var(--green)" /> : <XCircle size={20} color="var(--red)" />)}
                  </div>
                )}
                {detail && (
                  <div className={`quiz-explain ${detail.correct ? 'right' : 'wrong'}`}>
                    <div><b>{detail.correct ? '答对了。' : `正确答案：${q.type === 'choice' ? String.fromCharCode(65 + detail.answer) : detail.answer}。`}</b>{q.explain}</div>
                    <button className="ai-inline-btn" onClick={() => setAiBody({ kind: 'question', kindLabel: '语法', skill: mod.title, grammar: mod.title, question: q.q, options: q.type === 'choice' ? q.options : [], answer: q.answer, userAnswer: detail.user ?? '', explain: q.explain })}>
                      <Sparkles size={13} /> AI 再讲一遍：这一步为什么这样选
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="quiz-foot">
          {result ? (
            <>
              <button className="btn btn-ghost" onClick={() => { setAnswers({}); setResult(null); quizRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}><RotateCcw size={15} /> 再测一次</button>
              {nextMod && <button className="btn btn-primary" onClick={() => nav(`/grammar/${nextMod.id}`)}>下一模块：{nextMod.title} <ArrowRight size={15} /></button>}
            </>
          ) : (
            <>
              <span className="small muted">还有 {mod.quiz.length - answered} 题未作答</span>
              <button className="btn btn-primary btn-lg" disabled={busy || answered < mod.quiz.length} onClick={submit}>{busy ? '正在判分…' : '提交检测'} <ArrowRight size={16} /></button>
            </>
          )}
        </div>
      </div>
      <AiExplainModal open={!!aiBody} onClose={() => setAiBody(null)} title={`AI 讲解 · ${mod.title}`} body={aiBody} />
    </div>
  );
}
