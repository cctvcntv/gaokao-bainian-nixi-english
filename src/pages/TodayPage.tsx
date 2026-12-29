import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Flame, RotateCcw, Sparkles, Target, Trophy, Zap, ChevronRight, Brain, PenLine, Library, Timer, Layers, Volume2, ArrowUpRight, Headphones, Keyboard } from 'lucide-react';
import { apiGet, greeting, todayLabel, speakText } from '../api';
import { Loading, Ring, Bar as MiniBar, useToast } from '../components/ui';
import WordArt from '../components/WordArt';
import { artFor } from '../art';

const RING_ICONS: Record<string, any> = { review: RotateCcw, new: Sparkles, reading: BookOpen, sentence: PenLine };

export default function TodayPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [today, setToday] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiGet('/api/today').then(setToday).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!today) return <div className="card"><Loading text="正在读取记忆状态，安排今日计划…" /></div>;

  const { summary, rings, progress, forecast, dueList, todayWord, target } = today;
  const nextRing = rings.find((r: any) => r.total > 0 && r.done < r.total) || rings[0];
  const art = artFor(todayWord);
  const maxDue = Math.max(1, ...forecast.map((d: any) => d.due));
  const chartData = forecast.map((d: any) => ({ ...d, fill: d.isToday ? '#ff5b36' : d.due > 0 ? '#6d5efc' : '#e8e0d2' }));
  const allDone = rings.filter((r: any) => r.total > 0).every((r: any) => r.done >= r.total);

  return (
    <div>
      <div className="hero today-hero">
        <div className="hero-bgword">TODAY</div>
        <div className="hero-inner">
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div className="hero-greet">{todayLabel()} · {greeting()}，{summary.userName}</div>
            <div className="hero-title">
              {allDone ? '今日闭环已完成，漂亮！' : progress > 0 ? '节奏正好，把今天走完' : '把今天的单词，变成看得见的记忆'}
            </div>
            <div className="hero-sub">
              {allDone
                ? '睡眠会继续帮你巩固今天学过的词。去看看记忆实验室的保持率曲线，或者读一篇精读。'
                : `今日建议 ${today.prefs.daily_minutes} 分钟：先清到期复习，再学 ${target.target} 个图景新词，然后精读一篇、写 3 句。每一步都有即时反馈。`}
            </div>
            <div className="hero-pills">
              <span className="hero-pill"><Clock3 size={13} /> 距高考 {summary.daysLeft} 天</span>
              <span className="hero-pill"><Flame size={13} /> 连续学习 {summary.streakDays} 天</span>
              <span className="hero-pill"><Trophy size={13} /> Lv.{summary.level} · {summary.xp} XP</span>
              <span className="hero-pill"><Brain size={13} /> 平均保持率 {Math.round(summary.avgRetention * 100)}%</span>
            </div>
            <div className="hero-cta">
              <button className="btn btn-light btn-lg" onClick={() => nav(nextRing.href)}>
                {nextRing.done >= nextRing.total && nextRing.total > 0 ? '继续巩固' : nextRing.cta} <ArrowRight size={17} />
              </button>
              <button className="btn btn-outline-light" onClick={() => nav('/memory')}>
                <Brain size={15} /> 记忆实验室
              </button>
              <button className="btn btn-outline-light" onClick={() => nav('/reading')}>
                <BookOpen size={15} /> 今日精读
              </button>
            </div>
          </div>
          <div className="hero-ring">
            <Ring value={progress / 100} size={142} stroke={11} color="#ffb703" track="rgba(255,255,255,.14)">
              <div>
                <div className="ring-num">{progress}%</div>
                <div className="ring-cap">今日闭环</div>
              </div>
            </Ring>
          </div>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-card">
          <div className="stat-label"><Library size={13} /> 已掌握词汇</div>
          <div className="stat-value">{summary.mastered}<small>/ {summary.coreTotal} 精讲词</small></div>
          <div className="stat-foot">稳定性 ≥ 14 天且复习 ≥ 3 次</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Brain size={13} /> 平均记忆保持率</div>
          <div className="stat-value">{Math.round(summary.avgRetention * 100)}<small>%</small></div>
          <div className="mt-1"><MiniBar value={summary.avgRetention} height={6} color="var(--violet)" /></div>
          <div className="stat-foot">按当前遗忘曲线实时估算</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><RotateCcw size={13} /> 今日到期</div>
          <div className="stat-value">{summary.due}<small>词</small></div>
          <div className="stat-foot">已复习 {today.daily.words_review || 0} 次 · 学新词 {today.daily.words_new || 0} 个</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Target size={13} /> 预估分</div>
          <div className="stat-value">{summary.estimated || '—'}<small>/ 150</small></div>
          <div className="stat-foot">{summary.scoreLabel}</div>
        </div>
      </div>

      <div className="quick-actions mt-4">
        <button className="quick-action-card" onClick={() => nav('/study?mode=mixed')}>
          <span className="qa-icon" style={{ background: '#fff0ea', color: '#e14b2a' }}><Sparkles size={19} /></span>
          <span><span className="qa-title">开始背词</span><span className="qa-sub">到期 + 新词 · 图景记忆卡</span></span>
        </button>
        <button className="quick-action-card" onClick={() => nav('/memory')}>
          <span className="qa-icon" style={{ background: '#efeefe', color: '#5b4fe0' }}><Brain size={19} /></span>
          <span><span className="qa-title">记忆实验室</span><span className="qa-sub">遗忘曲线 · 复习负载 · 学习节律</span></span>
        </button>
        <button className="quick-action-card" onClick={() => nav('/sentences')}>
          <span className="qa-icon" style={{ background: '#e6f6f3', color: '#0e8a7d' }}><PenLine size={19} /></span>
          <span><span className="qa-title">句子工坊</span><span className="qa-sub">跟打 / 拼图 / 听写 / 中译英</span></span>
        </button>
        <button className="quick-action-card" onClick={() => nav('/exam')}>
          <span className="qa-icon" style={{ background: '#fdf2dc', color: '#b87816' }}><Timer size={19} /></span>
          <span><span className="qa-title">微模考</span><span className="qa-sub">15–20 分钟 · 即时诊断</span></span>
        </button>
        <button className="quick-action-card" onClick={() => nav('/listen')}>
          <span className="qa-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}><Headphones size={19} /></span>
          <span><span className="qa-title">听说训练</span><span className="qa-sub">听力 · 跟读 · AI 语音陪练</span></span>
        </button>
        <button className="quick-action-card" onClick={() => nav('/spelling')}>
          <span className="qa-icon" style={{ background: '#e8f1ff', color: '#2563eb' }}><Keyboard size={19} /></span>
          <span><span className="qa-title">单词拼写</span><span className="qa-sub">听写 · 拼写 · 打字闯关</span></span>
        </button>
      </div>

      <div className="two-col today-main mt-4">
        <div>
          <div className="card-title" style={{ marginBottom: 10 }}>今日四环 <span className="small muted" style={{ fontWeight: 400 }}>· 先复习，再新词，然后输入与输出</span></div>
          <div className="task-list">
            {rings.map((r: any) => {
              const Icon = RING_ICONS[r.kind] || BookOpen;
              const done = r.total > 0 && r.done >= r.total;
              const skipped = r.total === 0;
              const href = skipped ? '/memory' : r.href;
              return (
                <div key={r.kind} className={`task-card ${done || skipped ? 'done' : ''}`} onClick={() => nav(href)}>
                  <div className={`task-icon ${r.kind}`}><Icon size={20} /></div>
                  <div className="task-body">
                    <div className="task-title">
                      {r.title}
                      {done && <span className="badge badge-green"><CheckCircle2 size={12} /> 已完成</span>}
                      {skipped && <span className="badge">暂无到期</span>}
                    </div>
                    <div className="task-sub">{skipped ? '没有到期词，去记忆实验室看看未来负载' : r.subtitle}</div>
                  </div>
                  <div className="task-right">
                    <div className="task-progress">
                      <MiniBar value={r.total ? Math.min(1, r.done / r.total) : 0} color={done ? 'var(--green)' : r.kind === 'review' ? 'var(--amber)' : 'var(--coral)'} />
                      <div className="task-min">{skipped ? '自由巩固' : `${Math.min(r.done, r.total)}/${r.total} · 约 ${r.minutes} 分钟`}</div>
                    </div>
                    <ChevronRight size={18} color="var(--muted)" />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card mt-4">
            <div className="row between wrap">
              <div>
                <div className="card-title"><Brain size={17} /> 未来 7 天复习负载</div>
                <div className="card-sub">今天复习越及时，后面几天的负载越平缓</div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => nav('/memory')}>查看曲线 <ArrowUpRight size={14} /></button>
            </div>
            {forecast.every((d: any) => d.due === 0) ? (
              <div className="forecast-empty">
                <div className="forecast-empty-icon"><Brain size={22} /></div>
                <div className="strong">未来 7 天暂时没有到期词</div>
                <div className="small muted">学完今天的图景新词后，系统会按遗忘曲线把复习均匀排到后面几天，这里就会长出柱状图。</div>
                <button className="btn btn-soft btn-sm" onClick={() => nav('/study?mode=new')}>去学新词 <ArrowRight size={13} /></button>
              </div>
            ) : (
              <div className="week-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 12, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee7da" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: '#7b8794' }} />
                    <Tooltip cursor={{ fill: 'rgba(255,91,54,.05)' }} contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} formatter={(v: any) => [`${v} 个到期词`, '复习量']} />
                    <Bar dataKey="due" radius={[7, 7, 0, 0]} maxBarSize={30}>
                      {chartData.map((d: any, i: number) => <Cell key={i} fill={d.due >= maxDue && maxDue > 1 ? '#ff5b36' : d.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <div className="row mt-2 small muted" style={{ gap: 16, flexWrap: 'wrap' }}>
              <span>今日新词目标 {target.target} 个（{target.reason}）</span>
            </div>
          </div>
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card today-word-card">
            <div className="row between" style={{ marginBottom: 10 }}>
              <div>
                <div className="card-title">今日一词</div>
                <div className="card-sub">{todayWord.progress ? '从你最需要巩固的精讲词里选出' : '第一张图景记忆卡'}</div>
              </div>
              <button className="icon-btn" onClick={() => speakText(todayWord.w)} title="朗读"><Volume2 size={17} /></button>
            </div>
            <div className="today-word-art" onClick={() => nav(`/words/${todayWord.id}`)}>
              <WordArt word={todayWord.w} scene={art.scene} palette={art.palette} caption={art.caption} />
            </div>
            <div className="row between" style={{ marginTop: 12, alignItems: 'flex-end' }}>
              <div>
                <div className="today-word-line"><span className="today-word-en">{todayWord.w}</span><span className="today-word-ph">{todayWord.phonetic}</span></div>
                <div className="today-word-zh">{todayWord.pos} {todayWord.zh}</div>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => nav('/study?mode=mixed')}>去背词 <ArrowRight size={14} /></button>
            </div>
            {todayWord.memory?.homophone && (
              <div className="today-word-hook"><span className="badge badge-coral">谐音</span>{todayWord.memory.homophone}</div>
            )}
            {todayWord.memory?.root && <div className="today-word-hook" style={{ marginTop: 8 }}><span className="badge badge-violet">词根</span>{todayWord.memory.root}</div>}
          </div>

          <div className="card">
            <div className="row between">
              <div className="card-title">最该马上复习</div>
              <button className="link-btn" onClick={() => nav('/memory')}>全部 <ArrowRight size={13} /></button>
            </div>
            {dueList.length === 0 ? (
              <div className="small muted mt-2">现在没有到期词。学完新词后，系统会按遗忘曲线把它们送回来。</div>
            ) : (
              <div className="mt-1">
                {dueList.map((w: any) => (
                  <div key={w.id} className="weak-item" onClick={() => nav(`/words/${w.id}`)}>
                    <div className="grow">
                      <div className="row" style={{ gap: 7 }}><span className="strong" style={{ fontSize: 14.5 }}>{w.w}</span><span className="small muted">{w.zh.split(/[；;，,]/)[0]}</span></div>
                      <div className="tiny muted" style={{ marginTop: 1 }}>稳定性 {w.progress.stability} 天 · 当前保持率 {Math.round(w.progress.retrievability * 100)}%</div>
                    </div>
                    <div style={{ width: 44, flex: 'none' }}><MiniBar value={w.progress.retrievability} height={6} color={w.progress.retrievability < 0.75 ? 'var(--red)' : 'var(--amber)'} /></div>
                    <ChevronRight size={16} color="var(--muted)" style={{ flex: 'none' }} />
                  </div>
                ))}
                <button className="btn btn-soft btn-block mt-2" onClick={() => nav('/study?mode=review')}><RotateCcw size={15} /> 立即复习 {dueList.length >= 4 ? summary.due : ''} 词</button>
              </div>
            )}
          </div>

          <div className="card card-dark">
            <div className="row between">
              <div className="card-title" style={{ color: '#fff8ec' }}><Zap size={16} color="#ffb703" /> 今日学习节律</div>
              <span className="badge badge-ink" style={{ background: 'rgba(255,255,255,.14)' }}>{summary.streakDays} 天连续</span>
            </div>
            <div className="daily-mini">
              <div><b>{today.daily.words_new || 0}</b><span>新词</span></div>
              <div><b>{today.daily.words_review || 0}</b><span>复习</span></div>
              <div><b>{today.daily.readings || 0}</b><span>精读</span></div>
              <div><b>{today.daily.sentences || 0}</b><span>句子</span></div>
              <div><b>{today.daily.xp || 0}</b><span>XP</span></div>
            </div>
            <div className="small" style={{ color: 'rgba(255,248,236,.68)', marginTop: 10 }}>每天出现 20 分钟，比周末补 3 小时更有效：间隔重复靠的是“回来的次数”。</div>
          </div>
        </div>
      </div>
    </div>
  );
}
