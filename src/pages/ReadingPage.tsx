import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Clock3, Volume2, StopCircle, Languages, Minus, Plus, Lightbulb, Search, Sparkles, CheckCircle2, XCircle, RotateCcw, ArrowRight, Star, BookOpen, Info,
} from 'lucide-react';
import { apiGet, apiPost, speakText, stopSpeak, fmtClock, refreshShell } from '../api';
import { Loading, Badge, Ring, Bar as MiniBar, useToast } from '../components/ui';
import AiExplainModal from '../components/AiExplainModal';

function isCoreToken(tok: string, set: Set<string>) {
  if (set.has(tok)) return true;
  if (tok.length < 3) return false;
  for (const id of set) {
    if (id.length >= 5 && tok.startsWith(id) && tok.length - id.length <= 3) return true;
  }
  return false;
}

export default function ReadingPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [showZh, setShowZh] = useState(false);
  const [fontSize, setFontSize] = useState(17);
  const [elapsed, setElapsed] = useState(0);
  const [lookup, setLookup] = useState<any>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupErr, setLookupErr] = useState('');
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [aiBody, setAiBody] = useState<any>(null);
  const quizRef = useRef<HTMLDivElement>(null);
  const lookupReq = useRef(0);

  useEffect(() => {
    setData(null); setErr(''); setAnswers({}); setResult(null); setElapsed(0); setLookup(null); setShowZh(false);
    apiGet(`/api/readings/${id}`).then(setData).catch((e) => setErr(e.message));
    return () => stopSpeak();
  }, [id]);

  useEffect(() => {
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const coreSet = useMemo(() => new Set<string>((data?.coreIds || []) as string[]), [data]);

  const doLookup = async (raw: string) => {
    const token = raw.replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '');
    if (!token) return;
    const rid = ++lookupReq.current;
    setLookupLoading(true); setLookupErr(''); setLookup({ query: token });
    try {
      const d = await apiGet(`/api/dictionary/${encodeURIComponent(token)}`);
      if (rid !== lookupReq.current) return;
      setLookup({ query: token, data: d });
    } catch (e: any) {
      if (rid !== lookupReq.current) return;
      setLookupErr(e.message || '未收录'); setLookup({ query: token });
    } finally { if (rid === lookupReq.current) setLookupLoading(false); }
  };

  const lookupCore = async (wordId: string) => { await doLookup(wordId); };

  const submit = async () => {
    if (!data || result) return;
    const total = data.quiz.length;
    const answered = Object.keys(answers).length;
    if (answered < total) { toast(`还有 ${total - answered} 题没选`); return; }
    setSubmitting(true);
    try {
      const res = await apiPost(`/api/readings/${id}/submit`, { answers: data.quiz.map((_: any, i: number) => answers[i] ?? -1), durationMs: elapsed * 1000 });
      if (res.total && res.score / res.total >= 0.6) window.dispatchEvent(new CustomEvent('pet:cheer'));
      setResult(res);
      setData((d: any) => ({ ...d, bestScore: Math.max(d.bestScore ?? 0, res.score), attempts: [{ id: res.score, score: res.score, total: res.total, durationMs: elapsed * 1000, finishedAt: new Date().toISOString() }, ...d.attempts] }));
      refreshShell();
      setTimeout(() => quizRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (e: any) { toast(e.message || '提交失败'); } finally { setSubmitting(false); }
  };

  const retake = () => { setAnswers({}); setResult(null); setElapsed(0); quizRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  if (err) return <div className="card">加载失败：{err} <button className="btn btn-soft btn-sm" onClick={() => nav('/reading')}>返回列表</button></div>;
  if (!data) return <div className="card"><Loading text="正在打开文章…" /></div>;

  const renderTokens = (text: string) => {
    const parts = text.split(/([A-Za-z][A-Za-z'’-]*)/g);
    return parts.map((p, i) => {
      if (/^[A-Za-z]/.test(p)) {
        const low = p.toLowerCase().replace(/[’]/g, "'");
        const hl = isCoreToken(low, coreSet);
        const active = lookup?.query?.toLowerCase() === low || lookup?.data?.query === low;
        return <span key={i} className={`rt-word ${hl ? 'hl' : ''} ${active ? 'active' : ''}`} onClick={() => doLookup(p)} title={hl ? '精讲词：点击查看释义与记忆法' : '点击查词'}>{p}</span>;
      }
      return <span key={i}>{p}</span>;
    });
  };

  const answeredCount = Object.keys(answers).length;
  const score = result?.score ?? 0; const total = result?.total ?? data.quiz.length;

  return (
    <div className="reading-page">
      <button className="link-btn" onClick={() => nav('/reading')} style={{ marginBottom: 12 }}><ArrowLeft size={15} /> 返回精读列表</button>

      <div className="reading-head">
        <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
          <Badge tone="coral">{data.category}</Badge>
          <Badge tone="violet">{data.level}</Badge>
          {(data.tags || []).map((t: string) => <Badge key={t}>{t}</Badge>)}
          {data.bestScore !== null && <Badge tone="green"><Star size={12} /> 最佳 {data.bestScore}/{total}</Badge>}
        </div>
        <div className="reading-title">{data.title}</div>
        <div className="reading-title-zh">{data.titleZh}</div>
        <div className="reading-lead">“{data.lead}”</div>
      </div>

      <div className="reading-toolbar">
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className={`btn btn-sm ${showZh ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setShowZh((v) => !v)}><Languages size={14} /> {showZh ? '隐藏译文' : '显示译文'}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => speakText(data.paragraphs.map((p: any) => p.en).join(' '))}><Volume2 size={14} /> 朗读全文</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { stopSpeak(); }}><StopCircle size={14} /> 停止</button>
          <div className="font-stepper">
            <button className="icon-btn" onClick={() => setFontSize((s) => Math.max(14, s - 1))}><Minus size={14} /></button>
            <span>{fontSize}px</span>
            <button className="icon-btn" onClick={() => setFontSize((s) => Math.min(22, s + 1))}><Plus size={14} /></button>
          </div>
        </div>
        <div className="row" style={{ gap: 14 }}>
          <span className="small muted"><Clock3 size={13} style={{ verticalAlign: -2 }} /> 已读 {fmtClock(elapsed)}</span>
          <span className="small muted hide-mobile">点任意英文词即可查词；<span className="hl-demo">高亮词</span>为精讲词</span>
          <button className="btn btn-primary btn-sm" onClick={() => quizRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><BookOpen size={14} /> 读后检测</button>
        </div>
      </div>

      <div className="reading-layout">
        <article className="reading-article card">
          {data.paragraphs.map((p: any, i: number) => (
            <div key={i} className="reading-para-block">
              <div className="para-head">
                <span className="para-no">{String(i + 1).padStart(2, '0')}</span>
                <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => speakText(p.en)} title="朗读本段"><Volume2 size={14} /></button>
              </div>
              <p className="reading-para" style={{ fontSize }}>{renderTokens(p.en)}</p>
              {showZh && <div className="para-zh">{p.zh}</div>}
              {p.note && <div className="para-note"><Lightbulb size={14} /><span><b>读法提示：</b>{p.note}</span></div>}
            </div>
          ))}
          <div className="reading-endnote"><Sparkles size={15} /> 读完了？去做 5 题检测，看看你是“真读懂”还是“大概看懂”。</div>
        </article>

        <aside className="reading-aside">
          <div className="card lookup-card">
            {!lookup ? (
              <>
                <div className="card-title"><Search size={17} /> 点词查义</div>
                <div className="card-sub">点击左侧任意英文单词，这里会显示音标、词性、释义与记忆提示。高亮词是图景精讲词，会附带谐音/词根。</div>
                <div className="lookup-empty"><span>Aa</span><p>试试点击标题里的单词，或右侧“本篇精讲词”。</p></div>
              </>
            ) : lookupLoading ? (
                <Loading text={`正在查 ${lookup.query}…`} />
              ) : lookupErr ? (
                <div>
                  <div className="lookup-word">{lookup.query}</div>
                  <div className="small muted mt-1">词库暂未收录该词（可能是人名、地名或变形）。可以结合上下文猜测，再继续阅读。</div>
                  <button className="btn btn-ghost btn-sm mt-2" onClick={() => { setLookup(null); setLookupErr(''); }}>收起</button>
                </div>
              ) : (() => {
                const d = lookup.data;
                const m = d.memory || d.fallback || {};
                return (
                  <div>
                    <div className="row between" style={{ alignItems: 'flex-start' }}>
                      <div>
                        <div className="lookup-word">{d.w}</div>
                        <div className="lookup-ph">{d.phonetic || '—'} {d.isCore && <Badge tone="coral">图景精讲</Badge>}</div>
                      </div>
                      <button className="btn btn-soft btn-sm" onClick={() => speakText(d.w)}><Volume2 size={14} /></button>
                    </div>
                    <div className="lookup-zh"><span className="pos">{d.pos}</span>{d.zh}</div>
                    {d.core && <div className="lookup-core">核心画面：{d.core}</div>}
                    {m.homophone && <div className="lookup-hook"><span className="badge badge-coral">谐音</span>{m.homophone}</div>}
                    {m.root && <div className="lookup-hook"><span className="badge badge-violet">词根</span>{m.root}</div>}
                    {d.isCore ? (
                      <button className="btn btn-primary btn-sm btn-block mt-2" onClick={() => nav(`/words/${d.id}`)}>看完整图景卡与例句 <ArrowRight size={13} /></button>
                    ) : (
                      <div className="tiny muted mt-2">词库速刷词条：抓住本句中的意思即可，不必逐条背所有义项。</div>
                    )}
                    <button className="link-btn mt-2" onClick={() => setLookup(null)}>收起</button>
                  </div>
                );
              })()}
          </div>

          <div className="card">
            <div className="card-title"><Sparkles size={17} /> 本篇精讲词 <span className="small muted" style={{ fontWeight: 400 }}>· {data.featured.length} 个</span></div>
            <div className="featured-words mt-2">
              {data.featured.map((w: any) => (
                <button key={w.id} className={`featured-chip ${lookup?.query === w.id ? 'active' : ''}`} onClick={() => lookupCore(w.id)}>
                  <b>{w.w}</b><span>{w.zh.split(/[；;，,]/)[0]}</span>
                </button>
              ))}
            </div>
            <div className="tiny muted mt-2">读完可以在「图景词库」复习这些词；系统已经记录它们在本文中的复现。</div>
          </div>

          <div className="card card-soft">
            <div className="card-title"><Info size={17} /> 阅读策略</div>
            <div className="reading-strategy">
              <div><b>先猜后查</b><span>遇到生词先看前后句和词根，猜一个意思再点开，记忆更深。</span></div>
              <div><b>抓转折路标</b><span>but / however / yet 后面常是作者真正想说的；段落首句常是主旨。</span></div>
              <div><b>题目回文定位</b><span>每个选项都要能在原文找到依据；绝对化词（all, never, only）先警惕。</span></div>
            </div>
            {data.attempts?.length > 0 && (
              <div className="reading-attempts">
                <div className="tiny muted strong">最近成绩</div>
                {data.attempts.slice(0, 4).map((a: any, i: number) => (
                  <div key={i} className="reading-attempt-row"><span>{new Date(a.finishedAt).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}</span><div style={{ flex: 1 }}><MiniBar value={a.total ? a.score / a.total : 0} height={5} color={a.score / a.total >= 0.8 ? 'var(--green)' : 'var(--amber)'} /></div><b>{a.score}/{a.total}</b></div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      <div className="card quiz-card mt-4" ref={quizRef}>
        <div className="row between wrap">
          <div>
            <div className="card-title"><CheckCircle2 size={18} /> 读后检测 <span className="small muted" style={{ fontWeight: 400 }}>· {total} 题 · 每题 4 分左右</span></div>
            <div className="card-sub">每题都回到原文找依据，不要凭印象；交卷后逐题给解析。</div>
          </div>
          {result ? (
            <div className="quiz-result-head">
              <Ring value={total ? score / total : 0} size={82} stroke={8} color={score / total >= 0.8 ? 'var(--green)' : score / total >= 0.6 ? 'var(--amber)' : 'var(--red)'}>
                <div><div className="ring-num" style={{ fontSize: 24 }}>{score}/{total}</div><div className="ring-cap">得分</div></div>
              </Ring>
              <div>
                <div className="strong" style={{ fontSize: 18 }}>{score / total >= 0.8 ? '读得很透！' : score / total >= 0.6 ? '基本读懂，还有细节可抠' : '建议回文定位再读一遍'}</div>
                <div className="small muted">获得 +{result.xpEarned} XP · 用时 {fmtClock(elapsed)}</div>
              </div>
            </div>
          ) : (
            <div className="quiz-progress-chip"><b>{answeredCount}</b> / {total} 已作答</div>
          )}
        </div>

        <div className="quiz-list">
          {data.quiz.map((q: any, qi: number) => {
            const chosen = answers[qi];
            const detail = result?.details?.[qi];
            const locked = !!result;
            return (
              <div key={qi} className={`quiz-item ${detail ? (detail.correct ? 'is-right' : 'is-wrong') : ''}`}>
                <div className="quiz-q"><span className="quiz-qno">{qi + 1}</span><span>{q.q}</span></div>
                <div className="quiz-options">
                  {q.options.map((opt: string, oi: number) => {
                    const selected = chosen === oi;
                    const isAnswer = locked && detail && detail.answer === oi;
                    const wrongPick = locked && selected && !detail.correct;
                    return (
                      <button key={oi} className={`quiz-opt ${selected ? 'selected' : ''} ${isAnswer ? 'correct' : ''} ${wrongPick ? 'wrong' : ''}`} disabled={locked} onClick={() => setAnswers((a) => ({ ...a, [qi]: oi }))}>
                        <span className="opt-letter">{String.fromCharCode(65 + oi)}</span>
                        <span className="opt-text">{opt}</span>
                        {isAnswer && <CheckCircle2 size={17} />}
                        {wrongPick && <XCircle size={17} />}
                      </button>
                    );
                  })}
                </div>
                {detail && (
                  <div className={`quiz-explain ${detail.correct ? 'right' : 'wrong'}`}>
                    <div><b>{detail.correct ? '答对了。' : `正确答案：${String.fromCharCode(65 + detail.answer)}。`}</b>{q.explain}</div>
                    <button className="ai-inline-btn" onClick={() => setAiBody({ kind: 'question', kindLabel: '阅读理解', skill: data.category, passage: data.paragraphs.map((p: any) => p.en).join('\n\n'), question: q.q, options: q.options, answer: q.answer, userAnswer: detail.chosen >= 0 ? detail.chosen : '', explain: q.explain })}>
                      <Sparkles size={13} /> AI 再讲一遍：定位句、错项陷阱与同类题方法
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
              <button className="btn btn-ghost" onClick={retake}><RotateCcw size={15} /> 重做本篇检测</button>
              <button className="btn btn-primary" onClick={() => nav('/reading')}>读下一篇 <ArrowRight size={15} /></button>
            </>
          ) : (
            <>
              <span className="small muted">还有 {total - answeredCount} 题未作答；交卷后不可修改。</span>
              <button className="btn btn-primary btn-lg" disabled={submitting || answeredCount < total} onClick={submit}>{submitting ? '正在判卷…' : '交卷并查看解析'} <ArrowRight size={16} /></button>
            </>
          )}
        </div>
      </div>
      <AiExplainModal open={!!aiBody} onClose={() => setAiBody(null)} title={`AI 讲解 · ${data.titleZh}`} body={aiBody} />
    </div>
  );
}
