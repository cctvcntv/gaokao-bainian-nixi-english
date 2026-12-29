import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, Circle, Clock3, RotateCcw, Sparkles, BookOpen, PenLine, Layers, RefreshCw, ArrowRight, Brain, AlarmClock } from 'lucide-react';
import { apiGet, apiPost, apiPut, refreshShell } from '../api';
import { Loading, PageHead, Bar, Badge, useToast } from '../components/ui';

const KIND_ICON: Record<string, any> = { review: RotateCcw, new: Sparkles, reading: BookOpen, sentence: PenLine, grammar: Layers };
const KIND_TONE: Record<string, string> = { review: 'amber', new: 'coral', reading: 'blue', sentence: 'green', grammar: 'violet' };

export default function PlanPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [plan, setPlan] = useState<any>(null);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = () => apiGet('/api/plan').then((d) => {
    setPlan(d);
    setSelected((s) => s || d.today);
  }).catch((e) => setErr(e.message));

  useEffect(() => { load(); }, []);

  const toggle = async (t: any) => {
    try {
      const updated = await apiPut(`/api/plan/tasks/${t.id}`, { done: !t.done });
      setPlan((p: any) => {
        if (!p) return p;
        const days = p.days.map((d: any) => (d.date === t.date ? { ...d, tasks: d.tasks.map((x: any) => (x.id === t.id ? { ...x, done: !!updated.done } : x)), done: d.tasks.filter((x: any) => (x.id === t.id ? !!updated.done : x.done)).length } : d));
        const todayTasks = days.find((d: any) => d.isToday)?.tasks || [];
        const all = days.flatMap((d: any) => d.tasks);
        return { ...p, days, todayTasks, summary: { ...p.summary, todayDone: todayTasks.filter((x: any) => x.done).length, weekDone: all.filter((x: any) => x.done).length, weekTotal: all.length } };
      });
      if (updated.done) { window.dispatchEvent(new CustomEvent('pet:cheer')); toast('完成一项，离目标又近了一点', 'success'); refreshShell(); }
    } catch (e: any) { toast(e.message); }
  };

  const regenerate = async () => {
    setBusy(true);
    try {
      const d = await apiPost('/api/plan/regenerate', {});
      setPlan(d); setSelected(d.today); toast('已按最新学情重新规划 7 天', 'success');
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!plan) return <div className="card"><Loading text="正在按遗忘曲线与学情排 7 天计划…" /></div>;

  const day = plan.days.find((d: any) => d.date === selected) || plan.days[0];
  const s = plan.summary;

  return (
    <div>
      <PageHead
        title="学习计划"
        sub="不是排满每一分钟，而是把“该复习的、该新学的、该输出的”放到最合适的那一天"
        actions={<button className="btn btn-ghost" onClick={regenerate} disabled={busy}><RefreshCw size={15} className={busy ? 'spin' : ''} /> 按最新学情重新规划</button>}
      />

      <div className="stat-strip">
        <div className="stat-card">
          <div className="stat-label"><CalendarCheck size={13} /> 今日任务</div>
          <div className="stat-value">{s.todayDone}<small>/ {s.todayTotal} 项</small></div>
          <div className="mt-1"><Bar value={s.todayTotal ? s.todayDone / s.todayTotal : 0} height={6} /></div>
          <div className="stat-foot">完成状态会与实际背词 / 阅读 / 句子自动同步</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><CheckCircle2 size={13} /> 本周完成</div>
          <div className="stat-value">{s.weekDone}<small>/ {s.weekTotal} 项</small></div>
          <div className="mt-1"><Bar value={s.weekTotal ? s.weekDone / s.weekTotal : 0} height={6} color="var(--green)" /></div>
          <div className="stat-foot">7 天滚动计划</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Clock3 size={13} /> 预计剩余用时</div>
          <div className="stat-value">{s.remainingMinutes}<small>分钟</small></div>
          <div className="stat-foot">7 天总投入约 {s.projectedWeekMinutes} 分钟</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><AlarmClock size={13} /> 逾期任务</div>
          <div className="stat-value">{s.overdue}<small>项</small></div>
          <div className="stat-foot">过去 7 天未勾选的任务；可手动补勾或忽略</div>
        </div>
      </div>

      <div className="plan-week mt-4">
        {plan.days.map((d: any) => (
          <button key={d.date} className={`plan-day ${selected === d.date ? 'active' : ''} ${d.isToday ? 'today' : ''}`} onClick={() => setSelected(d.date)}>
            <span className="pd-week">{d.isToday ? '今天' : `周${d.week}`}</span>
            <span className="pd-date">{d.dayNum}</span>
            <span className="pd-count">{d.done}/{d.tasks.length} 项</span>
            <span className="pd-dots">
              {d.tasks.slice(0, 5).map((t: any) => <i key={t.id} className={`pd-dot ${t.done ? 'done' : 'todo'}`} />)}
            </span>
            <span className="pd-min">{d.minutes} 分钟</span>
          </button>
        ))}
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="row between wrap">
            <div>
              <div className="card-title">{selected === plan.today ? '今天' : `${Number(selected.slice(5, 7))} 月 ${Number(selected.slice(8, 10))} 日`}的任务 <span className="small muted" style={{ fontWeight: 400 }}>· 共 {day.tasks.length} 项 / {day.minutes} 分钟</span></div>
              <div className="card-sub">{selected === plan.today ? '建议按顺序做：先复习，再新词，最后输入与输出' : '未来任务会随你的实际记忆状态在重新规划时更新'}</div>
            </div>
            <Badge tone={day.done === day.tasks.length ? 'green' : 'amber'}>{day.done}/{day.tasks.length} 已完成</Badge>
          </div>
          <div className="plan-list">
            {day.tasks.map((t: any) => {
              const Icon = KIND_ICON[t.kind] || BookOpen;
              return (
                <div key={t.id} className={`plan-task ${t.done ? 'done' : ''}`}>
                  <button className="plan-check" onClick={() => toggle(t)} aria-label={t.done ? '标记未完成' : '标记完成'}>
                    {t.done ? <CheckCircle2 size={20} color="var(--green)" /> : <Circle size={20} color="#c9c2b2" />}
                  </button>
                  <div className={`plan-task-icon kind-${t.kind}`}><Icon size={18} /></div>
                  <div className="grow">
                    <div className="plan-task-title"><span className={t.done ? 'plan-done-text' : ''}>{t.title}</span><Badge tone={(KIND_TONE[t.kind] as any) || 'neutral'}>{t.minutes} 分钟</Badge></div>
                    <div className="plan-task-note">{t.subtitle}</div>
                  </div>
                  {!t.done && <div className="plan-task-actions"><button className="btn btn-soft btn-sm" onClick={() => nav(t.href)}>去完成 <ArrowRight size={13} /></button></div>}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card card-dark">
            <div className="card-title" style={{ color: '#fff8ec' }}><Brain size={17} color="#ffb703" /> 这份计划怎么“自适应”？</div>
            <div className="plan-why">
              <div><b>01 · 先算到期</b><span>按每条词的稳定性 S 与当前保持率 R，算出今天及未来 6 天分别会有多少词到期。</span></div>
              <div><b>02 · 再调新词量</b><span>到期词 ≥ 22 个时自动降新词；近 7 天正确率低于 72% 时再降 3 个；高于 86% 时加 2 个。</span></div>
              <div><b>03 · 控制每日时长</b><span>每日目标 ≤ 20 分钟时，新词上限压到 8 个，避免计划排太满。</span></div>
              <div><b>04 · 输入输出搭配</b><span>每天固定一篇精读 + 3 句输出 + 一个语法模块，避免只背词不输出。</span></div>
            </div>
            <div className="row mt-3" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-outline-light btn-sm" onClick={() => nav('/settings')}>调整每日时长 / 新词量</button>
              <button className="btn btn-outline-light btn-sm" onClick={() => nav('/memory')}>看未来负载</button>
            </div>
          </div>
          <div className="card card-soft">
            <div className="card-title"><CalendarCheck size={17} /> 7 天节奏建议</div>
            <div className="plan-rhythm mt-2">
              <div><i style={{ background: 'var(--red)' }} /><span>复习</span><b>每天先清，不攒到期</b></div>
              <div><i style={{ background: 'var(--coral)' }} /><span>新词</span><b>上午或精力最好的时段</b></div>
              <div><i style={{ background: 'var(--blue)' }} /><span>精读</span><b>整块 7–16 分钟，关掉通知</b></div>
              <div><i style={{ background: 'var(--green)' }} /><span>句子</span><b>读完立刻输出，趁热用词</b></div>
              <div><i style={{ background: 'var(--violet)' }} /><span>语法</span><b>6 分钟规则 + 3 题，不贪多</b></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
