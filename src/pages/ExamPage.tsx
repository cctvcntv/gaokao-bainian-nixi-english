import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Timer, ListChecks, Trophy, Play, CheckCircle2, XCircle, AlertTriangle, ArrowRight, RotateCcw, Flag, Clock3, Send, Loader2, Sparkles } from 'lucide-react';
import { apiGet, apiPost, fmtClock, refreshShell } from '../api';
import { Loading, PageHead, Badge, Ring, Bar, useToast } from '../components/ui';
import AiExplainModal from '../components/AiExplainModal';

function Passage({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <div className="exam-passage">
      {text.split(/\n\n+/).map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

export default function ExamPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [paper, setPaper] = useState<any>(null);
  const [err, setErr] = useState('');
  const [phase, setPhase] = useState<'intro' | 'taking' | 'result'>('intro');
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const submitRef = useRef(false);
  const [result, setResult] = useState<any>(null);
  const [aiBody, setAiBody] = useState<any>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPaper(null); setErr(''); setPhase('intro'); setAnswers({}); setResult(null); submitRef.current = false;
    apiGet(`/api/exams/${id}`).then(setPaper).catch((e) => setErr(e.message));
  }, [id]);

  useEffect(() => {
    if (phase !== 'taking') return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const doSubmit = useCallback(async (auto = false) => {
    if (!paper || submitRef.current) return;
    submitRef.current = true; setSubmitting(true);
    try {
      const durationMs = startedAt ? Date.now() - startedAt : paper.minutes * 60000;
      const res = await apiPost(`/api/exams/${paper.id}/submit`, { answers, durationMs });
      if (res.total && res.score / res.total >= 0.6) window.dispatchEvent(new CustomEvent('pet:cheer'));
      setResult(res); setPhase('result'); refreshShell();
      if (auto) toast('时间到，已自动交卷', 'info');
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (e: any) { toast(e.message || '交卷失败'); submitRef.current = false; } finally { setSubmitting(false); }
  }, [paper, answers, startedAt, toast]);

  useEffect(() => {
    if (phase === 'taking' && secondsLeft === 0 && paper) doSubmit(true);
  }, [secondsLeft, phase, paper, doSubmit]);

  if (err) return <div className="card">加载失败：{err} <button className="btn btn-soft btn-sm" onClick={() => nav('/exam')}>返回列表</button></div>;
  if (!paper) return <div className="card"><Loading text="正在装订试卷…" /></div>;

  const allItems = paper.sections.flatMap((s: any) => s.items.map((it: any) => ({ ...it, section: s.title, kind: s.kind, points: s.points, sectionOptions: s.options })));
  const answeredCount = allItems.filter((it: any) => answers[it.id] !== undefined && String(answers[it.id]).trim() !== '').length;
  const total = allItems.length;

  const start = () => {
    setAnswers({}); setResult(null); submitRef.current = false; setStartedAt(Date.now()); setSecondsLeft(paper.minutes * 60); setPhase('taking');
  };

  const submitClick = () => {
    if (submitting) return;
    const unanswered = total - answeredCount;
    if (unanswered > 0 && !window.confirm(`还有 ${unanswered} 题未作答，确定交卷吗？`)) return;
    doSubmit(false);
  };

  const letter = (i: number) => String.fromCharCode(65 + i);
  const optLabel = (d: any, idx: any) => {
    if (idx === null || idx === undefined || idx === '' || Number(idx) < 0) return '未作答';
    const i = Number(idx);
    if (!Number.isFinite(i)) return String(idx);
    const opts: string[] = d.options || [];
    if (opts.length && opts.every((o) => /^[A-G]$/.test(o))) return letter(i);
    return `${letter(i)}. ${opts[i] ?? ''}`;
  };

  if (phase === 'intro') {
    return (
      <div>
        <button className="link-btn" onClick={() => nav('/exam')} style={{ marginBottom: 12 }}><ArrowLeft size={15} /> 返回微模考列表</button>
        <div className="exam-intro card">
          <div className="exam-intro-head">
            <div>
              <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                <Badge tone={paper.level === '基础' ? 'green' : paper.level === '适中' ? 'amber' : 'red'}>{paper.level}</Badge>
                {paper.focus.map((f: string) => <Badge key={f} tone="violet">{f}</Badge>)}
              </div>
              <div className="exam-intro-title">{paper.title}</div>
              <div className="exam-intro-sub">{paper.subtitle}</div>
            </div>
            <div className="exam-intro-ring"><Ring value={1} size={112} stroke={9} color="#ffb703" track="rgba(255,255,255,.14)"><div><div className="ring-num" style={{ fontSize: 30 }}>{paper.total}</div><div className="ring-cap">满分</div></div></Ring></div>
          </div>
          <div className="exam-intro-grid">
            <div><Timer size={19} /><b>{paper.minutes} 分钟</b><span>限时完成，时间到自动交卷</span></div>
            <div><ListChecks size={19} /><b>{total} 道题</b><span>{paper.sections.length} 个部分，客观题 + 填空题</span></div>
            <div><Trophy size={19} /><b>{paper.total} 分</b><span>交卷即出分、逐题解析</span></div>
          </div>
          <div className="exam-intro-sections">
            <div className="strong" style={{ marginBottom: 8 }}>试卷结构</div>
            {paper.sections.map((s: any, i: number) => (
              <div key={i} className="exam-intro-section"><span className="eis-no">{i + 1}</span><div className="grow"><b>{s.title}</b><span>{s.instructions}</span></div><Badge>{s.items.length} 题 × {s.points} 分</Badge></div>
            ))}
          </div>
          <div className="exam-intro-note"><AlertTriangle size={16} /><span>交卷后不可修改答案。遇到不会的题先标记跳过，全部做完再回来；不要在一道题上停留超过 2 分钟。</span></div>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-lg" onClick={start}><Play size={17} /> 开始计时并作答</button>
            <button className="btn btn-ghost" onClick={() => nav('/exam')}>换一套</button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'result' && result) {
    const sections = Array.from(new Set(result.details.map((d: any) => d.section))) as string[];
    const secStats = sections.map((sec) => {
      const items = result.details.filter((d: any) => d.section === sec);
      return { section: sec, correct: items.filter((d: any) => d.correct).length, total: items.length, points: items.filter((d: any) => d.correct).reduce((a: number, d: any) => a + d.points, 0), full: items.reduce((a: number, d: any) => a + d.points, 0) };
    });
    const ratio = result.ratio || 0;
    return (
      <div ref={resultRef}>
        <button className="link-btn" onClick={() => nav('/exam')} style={{ marginBottom: 12 }}><ArrowLeft size={15} /> 返回微模考列表</button>
        <div className={`exam-result-hero ${ratio >= 0.8 ? 'good' : ratio >= 0.6 ? 'ok' : 'weak'}`}>
          <div className="exam-result-main">
            <div className="badge badge-coral">{paper.title} · 已交卷</div>
            <div className="exam-result-score">{result.score}<small> / {result.total}</small></div>
            <div className="exam-result-label">{ratio >= 0.8 ? '表现很稳，可以在下一套上继续拉高' : ratio >= 0.6 ? '基础在线，把错题对应的技能补上' : '别灰心，这套卷的价值就是帮你找到漏洞'}</div>
            <div className="exam-result-meta">用时 {fmtClock(Math.round((result.durationMs || 0) / 1000))} · 答对 {result.details.filter((d: any) => d.correct).length}/{result.details.length} 题 · 获得 +{result.xpEarned} XP</div>
            <div className="row mt-3" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-light" onClick={start}><RotateCcw size={15} /> 再考一次</button>
              <button className="btn btn-outline-light" onClick={() => nav('/exam')}>换一套卷</button>
              <button className="btn btn-outline-light" onClick={() => nav('/report')}>看学情报告 <ArrowRight size={14} /></button>
            </div>
          </div>
          <div className="exam-result-ring"><Ring value={ratio} size={140} stroke={11} color="#ffb703" track="rgba(255,255,255,.14)"><div><div className="ring-num" style={{ fontSize: 34 }}>{Math.round(ratio * 100)}%</div><div className="ring-cap">得分率</div></div></Ring></div>
        </div>

        <div className="exam-result-grid mt-4">
          <div className="card">
            <div className="card-title"><ListChecks size={17} /> 分部分得分</div>
            <div className="exam-sec-stats mt-2">
              {secStats.map((s) => (
                <div key={s.section} className="exam-sec-stat">
                  <div className="row between"><b>{s.section}</b><span>{s.points} / {s.full} 分</span></div>
                  <Bar value={s.full ? s.points / s.full : 0} height={6} color={s.points / s.full >= 0.8 ? 'var(--green)' : s.points / s.full >= 0.6 ? 'var(--amber)' : 'var(--red)'} />
                  <div className="tiny muted">答对 {s.correct}/{s.total} 题</div>
                </div>
              ))}
            </div>
          </div>
          <div className="card card-soft">
            <div className="card-title"><Flag size={17} /> 下一步怎么练</div>
            <div className="exam-next">
              {ratio < 0.8 && <div><b>错题回炉</b><span>先看下面每题解析，把错因写成一句话：是词不认识、句子结构没看出来，还是选项偷换概念？</span></div>}
              <div><b>把错题变成复习任务</b><span>阅读/七选五错 → 回精读训练；语法错 → 回语法图谱对应模块；词汇错 → 回图景词库。</span></div>
              <div><b>隔 2–3 天再考一次</b><span>不要立刻重考同一套来“刷分”，先补漏洞，再限时重做。</span></div>
              <div className="row mt-2" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => nav('/reading')}>去精读</button>
                <button className="btn btn-ghost btn-sm" onClick={() => nav('/grammar')}>去语法图谱</button>
                <button className="btn btn-ghost btn-sm" onClick={() => nav('/words')}>去词库</button>
              </div>
            </div>
          </div>
        </div>

        <div className="card mt-4">
          <div className="card-title"><CheckCircle2 size={17} /> 逐题解析 <span className="small muted" style={{ fontWeight: 400 }}>· 共 {result.details.length} 题</span></div>
          <div className="exam-details">
            {result.details.map((d: any, i: number) => (
              <div key={d.id} className={`exam-detail ${d.correct ? 'right' : 'wrong'}`}>
                <div className="exam-detail-head">
                  <span className="exam-detail-no">{i + 1}</span>
                  <span className="exam-detail-sec">{d.section} · {d.skill} · {d.points} 分</span>
                  <span className={`badge ${d.correct ? 'badge-green' : 'badge-red'}`}>{d.correct ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {d.correct ? '正确' : '错误'}</span>
                </div>
                <div className="exam-detail-q">{d.q}</div>
                {d.kind === 'choice' && (
                  <div className="exam-detail-opts">
                    <div><span>你的答案</span><b className={d.correct ? 'ok' : 'bad'}>{optLabel(d, d.user)}</b></div>
                    {!d.correct && <div><span>正确答案</span><b className="ok">{optLabel(d, d.answer)}</b></div>}
                  </div>
                )}
                {d.kind === 'fill' && (
                  <div className="exam-detail-opts">
                    <div><span>你的答案</span><b className={d.correct ? 'ok' : 'bad'}>{String(d.user ?? '').trim() || '（空）'}</b></div>
                    {!d.correct && <div><span>正确答案</span><b className="ok">{String(d.answer)}</b></div>}
                  </div>
                )}
                <div className="quiz-explain">
                  <div><b>解析：</b>{d.explain}</div>
                  <button className="ai-inline-btn" onClick={() => setAiBody({
                    kind: 'question', kindLabel: d.section, skill: d.skill,
                    passage: d.passage || '', question: d.q,
                    options: Array.isArray(d.options) && d.options.some((o: string) => !/^[A-G]$/.test(o)) ? d.options : [],
                    answer: d.answer, userAnswer: d.user ?? '', explain: d.explain,
                  })}><Sparkles size={13} /> AI 讲解：考什么、错项为什么错、同类题怎么避坑</button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <AiExplainModal open={!!aiBody} onClose={() => setAiBody(null)} title={`AI 讲解 · ${paper.title}`} body={aiBody} />
      </div>
    );
  }

  // 作答中
  const urgent = secondsLeft <= 60;
  return (
    <div className="exam-taking">
      <div className="exam-bar">
        <button className="link-btn" onClick={() => { if (window.confirm('退出后本次作答不会保存，确定退出吗？')) nav('/exam'); }}><ArrowLeft size={16} /> 退出</button>
        <div className="exam-bar-title"><b>{paper.title}</b><span>{paper.subtitle}</span></div>
        <div className="exam-bar-right">
          <span className="exam-answered"><CheckCircle2 size={14} /> {answeredCount}/{total}</span>
          <span className={`exam-timer ${urgent ? 'urgent' : ''}`}><Clock3 size={15} /> {fmtClock(secondsLeft)}</span>
          <button className="btn btn-primary btn-sm" onClick={submitClick} disabled={submitting}>{submitting ? <Loader2 size={15} className="spin" /> : <Send size={14} />} {submitting ? '交卷中…' : '交卷'}</button>
        </div>
      </div>

      <div className="exam-paper">
        {paper.sections.map((s: any, si: number) => (
          <section key={si} className="card exam-section">
            <div className="exam-sec-head">
              <div><div className="card-title">{s.title}</div><div className="card-sub">{s.instructions}</div></div>
              <Badge tone="violet">{s.items.length} 题 × {s.points} 分</Badge>
            </div>
            {s.passage && <Passage text={s.passage} />}
            {s.options && s.kind === 'choice' && (
              <div className="exam-option-bank">
                {s.options.map((o: string, oi: number) => <div key={oi}><span className="opt-letter">{letter(oi)}</span><span>{o}</span></div>)}
              </div>
            )}
            <div className="exam-items">
              {s.items.map((it: any) => {
                const opts: string[] = it.options || [];
                const letterOnly = opts.length > 0 && opts.every((o) => /^[A-G]$/.test(o));
                const cur = answers[it.id];
                return (
                  <div key={it.id} className="exam-item">
                    <div className="quiz-q"><span className="quiz-qno">{it.q.match(/^空格\s*\d+$/)? it.q.replace('空格 ', '') : allItems.findIndex((x: any) => x.id === it.id) + 1}</span><span>{it.q}</span></div>
                    {s.kind === 'choice' ? (
                      letterOnly ? (
                        <div className="exam-letter-row">
                          {opts.map((o: string, oi: number) => (
                            <button key={oi} className={`exam-letter-btn ${cur === oi ? 'selected' : ''}`} onClick={() => setAnswers((a) => ({ ...a, [it.id]: oi }))}>{letter(oi)}</button>
                          ))}
                        </div>
                      ) : (
                        <div className="quiz-options">
                          {opts.map((o: string, oi: number) => (
                            <button key={oi} className={`quiz-opt ${cur === oi ? 'selected' : ''}`} onClick={() => setAnswers((a) => ({ ...a, [it.id]: oi }))}>
                              <span className="opt-letter">{letter(oi)}</span><span className="opt-text">{o}</span>
                            </button>
                          ))}
                        </div>
                      )
                    ) : (
                      <input className="input exam-fill" value={cur ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [it.id]: e.target.value }))} placeholder="填入答案（注意拼写与形式变化）" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <div className="exam-submit-bottom">
          <span className="small muted">已作答 {answeredCount}/{total} 题 · 剩余 {fmtClock(secondsLeft)}</span>
          <button className="btn btn-primary btn-lg" onClick={submitClick} disabled={submitting}>{submitting ? '交卷中…' : '交卷并查看解析'} <ArrowRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}
