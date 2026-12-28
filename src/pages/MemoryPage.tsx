import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, BarChart, Bar, Cell } from 'recharts';
import { Brain, Clock, RotateCcw, TrendingUp, Sparkles, CalendarClock, Info, ArrowRight, Volume2 } from 'lucide-react';
import { apiGet, speakText } from '../api';
import { Loading, PageHead, Bar as MiniBar, StateBadge, Empty, Badge } from '../components/ui';

function formatDue(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  const now = Date.now();
  const diff = d.getTime() - now;
  if (diff <= 0) return '已到期';
  if (diff < 3600000) return `${Math.max(1, Math.round(diff / 60000))} 分钟后`;
  if (diff < 86400000) return `${Math.round(diff / 3600000)} 小时后`;
  return `${Math.round(diff / 86400000)} 天后`;
}

export default function MemoryPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => { apiGet('/api/memory').then(setData).catch((e) => setErr(e.message)); }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在计算每条记忆的保持率…" /></div>;

  const { summary, curves, forecast, hours, words, algorithm } = data;
  const bestHourNum = summary.bestHour ? Number(summary.bestHour.split(':')[0]) : -1;
  const maxDue = Math.max(1, ...forecast.map((f: any) => f.due));
  const maxHour = Math.max(1, ...hours.map((h: any) => h.count));

  return (
    <div>
      <PageHead
        title="记忆实验室"
        sub="看见遗忘，才能战胜遗忘：每条词都有难度 D、稳定性 S 和当前保持率 R"
        actions={(
          <>
            <button className="btn btn-ghost" onClick={() => nav('/study?mode=new')}><Sparkles size={15} /> 学新词</button>
            <button className="btn btn-primary" onClick={() => nav('/study?mode=review')}><RotateCcw size={15} /> 立即复习 {summary.dueNow > 0 ? `(${summary.dueNow})` : ''}</button>
          </>
        )}
      />

      <div className="stat-strip">
        <div className="stat-card">
          <div className="stat-label"><Brain size={13} /> 平均记忆保持率</div>
          <div className="stat-value">{Math.round(summary.avgRetention * 100)}<small>%</small></div>
          <div className="mt-1"><MiniBar value={summary.avgRetention} height={6} color={summary.avgRetention >= 0.9 ? 'var(--green)' : summary.avgRetention >= 0.75 ? 'var(--amber)' : 'var(--red)'} /></div>
          <div className="stat-foot">目标 90% · 已追踪 {summary.tracked} 词</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><TrendingUp size={13} /> 平均稳定性 S</div>
          <div className="stat-value">{summary.avgStability}<small>天</small></div>
          <div className="stat-foot">S 越长，同样的复习间隔忘得越慢</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><CalendarClock size={13} /> 今日到期</div>
          <div className="stat-value">{summary.dueNow}<small>词</small></div>
          <div className="stat-foot">已掌握 {summary.mastered} · 学习中 {summary.learning} · 复习中 {summary.review}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Clock size={13} /> 最佳学习时段</div>
          <div className="stat-value" style={{ fontSize: summary.bestHour ? 23 : 25 }}>{summary.bestHour || '待积累'}</div>
          <div className="stat-foot">{summary.bestHour ? `反应均时 ${(summary.avgResponseMs / 1000).toFixed(1)} 秒 · 按正确率与活跃度推断` : '完成几次练习后，会找出你的高效时段'}</div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="row between wrap">
          <div>
            <div className="card-title"><Brain size={17} /> 30 天记忆保持率：三种曲线放在一起看</div>
            <div className="card-sub">新记一个词（初始稳定性 S = 1.5 天）后，不复习 vs 按 90% 保持率复习；以及你词库的平均曲线</div>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <Badge tone="red">不复习 · 指数遗忘</Badge>
            <Badge tone="violet">不复习 · 幂律遗忘</Badge>
            <Badge tone="green">按 90% 复习</Badge>
            <Badge tone="amber">我的词库均值</Badge>
          </div>
        </div>
        <div className="memory-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={curves} margin={{ top: 16, right: 14, left: -8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee7da" vertical={false} />
              <XAxis dataKey="t" tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: '#7b8794' }} tickFormatter={(v: any) => `${v}天`} interval={4} />
              <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: '#7b8794' }} tickFormatter={(v: any) => `${v}%`} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} labelFormatter={(v: any) => `记忆第 ${v} 天`} formatter={(v: any, name: any) => [`${v}%`, ({ ebbinghaus: '艾宾浩斯（不复习）', fsrs: 'FSRS 幂律（不复习）', reviewed: '按 90% 复习', average: '我的词库均值' } as any)[name] || name]} />
              <Legend wrapperStyle={{ fontSize: 12.5, paddingTop: 6 }} formatter={(name: any) => ({ ebbinghaus: '艾宾浩斯（不复习）', fsrs: 'FSRS 幂律（不复习）', reviewed: '按 90% 复习', average: '我的词库均值' } as any)[name] || name} />
              <Line type="monotone" dataKey="ebbinghaus" stroke="#e05a3a" strokeWidth={2.2} dot={false} strokeDasharray="5 5" />
              <Line type="monotone" dataKey="fsrs" stroke="#6d5efc" strokeWidth={2.6} dot={false} />
              <Line type="monotone" dataKey="reviewed" stroke="#1e9e77" strokeWidth={2.8} dot={false} />
              <Line type="monotone" dataKey="average" stroke="#e0a12e" strokeWidth={2.2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="curve-note">
          <Info size={15} />
          <div>
            <b>看懂这张图：</b>红线（艾宾浩斯）前期掉得快，紫线（幂律）在后期掉得更慢、更接近真实记忆；绿线是“每次刚掉到 90% 就复习”的锯齿效果——稳定性 S 每轮增长，曲线越往后越抗忘。你不需要追求永远 100%，只要在快掉到 90% 时把它拉回来。
          </div>
        </div>
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="card-title"><CalendarClock size={17} /> 未来 7 天复习负载</div>
          <div className="card-sub">今天到期词越多，越应该先清复习再学新词</div>
          <div className="week-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={forecast} margin={{ top: 14, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee7da" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11.5, fill: '#7b8794' }} />
                <Tooltip cursor={{ fill: 'rgba(255,91,54,.05)' }} contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} formatter={(v: any) => [`${v} 个到期词`, '复习量']} />
                <Bar dataKey="due" radius={[7, 7, 0, 0]} maxBarSize={34}>
                  {forecast.map((d: any, i: number) => <Cell key={i} fill={d.isToday ? '#ff5b36' : d.due >= maxDue && maxDue > 1 ? '#6d5efc' : '#cfc7f5'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="row between">
            <div>
              <div className="card-title"><Clock size={17} /> 你的 24 小时学习节律</div>
              <div className="card-sub">统计所有背词 / 阅读 / 句子 / 模考的活跃时段与正确率</div>
            </div>
            {summary.bestHour && <Badge tone="green">高效：{summary.bestHour}</Badge>}
          </div>
          <div className="week-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hours} margin={{ top: 14, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee7da" />
                <XAxis dataKey="hour" tickLine={false} axisLine={false} tick={{ fontSize: 10.5, fill: '#7b8794' }} interval={2} tickFormatter={(v: any) => `${v}`} />
                <Tooltip cursor={{ fill: 'rgba(109,94,252,.05)' }} contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} labelFormatter={(v: any) => `${v}:00 – ${Number(v) + 1}:00`} formatter={(v: any, n: any) => [n === 'count' ? `${v} 次学习` : v, n === 'count' ? '活跃度' : n]} />
                <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={16}>
                  {hours.map((h: any, i: number) => <Cell key={i} fill={h.hour === bestHourNum ? '#ff5b36' : h.count > 0 ? '#a99ff5' : '#ece6da'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="small muted mt-1">{summary.bestHour ? `你在 ${summary.bestHour} 的“正确次数 × 活跃度”最高，可以把新词或最难的句子安排到这个时段。` : '再完成几次学习，这里会标出你的最佳时段。'}</div>
        </div>
      </div>

      <div className="card mt-4 card-dark algorithm-card">
        <div className="row between wrap">
          <div>
            <div className="card-title" style={{ color: '#fff8ec' }}><Brain size={17} color="#ffb703" /> 本地遗忘曲线模型</div>
            <div className="card-sub" style={{ color: 'rgba(255,248,236,.62)' }}>{algorithm.name} · 目标保持率 {algorithm.retention}</div>
          </div>
          <div className="formula-chip">{algorithm.formula}</div>
        </div>
        <div className="algorithm-body">
          <div className="algorithm-text">{algorithm.description}</div>
          <div className="algorithm-grid">
            <div><b>D 难度</b><span>1–10；越难，同样复习带来的稳定性增长越少</span></div>
            <div><b>S 稳定性</b><span>记忆从 100% 掉到 90% 所需的天数</span></div>
            <div><b>R 可提取性</b><span>此刻能想起的概率；低于 90% 就进入复习队列</span></div>
            <div><b>四档评分</b><span>忘记（10 分钟重来）/ 模糊 / 认识 / 秒懂</span></div>
          </div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="row between wrap">
          <div>
            <div className="card-title"><RotateCcw size={17} /> 我的记忆清单 <span className="small muted" style={{ fontWeight: 400 }}>· 按当前保持率从低到高排</span></div>
            <div className="card-sub">保持率低不等于没学会，只是它在提醒你：现在看一眼，比明天再看省一半时间</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => nav('/study?mode=review')}><RotateCcw size={14} /> 去清到期词</button>
        </div>
        {words.length === 0 ? (
          <Empty title="还没有记忆记录" desc="学完第一组图景词后，这里会出现每个词的稳定性、难度和保持率。">
            <button className="btn btn-primary" onClick={() => nav('/study?mode=new')}><Sparkles size={15} /> 学第一组图景词</button>
          </Empty>
        ) : (
          <div className="mem-table">
            <div className="mem-thead"><span>单词</span><span>状态</span><span>稳定性 S</span><span>难度 D</span><span>保持率 R</span><span>下次复习</span><span /></div>
            {words.slice(0, 40).map((w: any) => (
              <div key={w.id} className="mem-row">
                <div className="mem-word">
                  <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => speakText(w.w)} title="朗读"><Volume2 size={13} /></button>
                  <div><b>{w.w}</b><span>{w.zh.split(/[；;，,]/)[0]}</span></div>
                </div>
                <div><StateBadge state={w.progress.state} due={w.progress.retrievability < 0.9 && new Date(w.progress.dueAt).getTime() <= Date.now()} /></div>
                <div className="mem-num">{w.progress.stability} 天</div>
                <div className="mem-num">{w.progress.difficulty}</div>
                <div className="mem-r"><div style={{ width: 56 }}><MiniBar value={w.progress.retrievability} height={6} color={w.progress.retrievability < 0.7 ? 'var(--red)' : w.progress.retrievability < 0.9 ? 'var(--amber)' : 'var(--green)'} /></div><span>{Math.round(w.progress.retrievability * 100)}%</span></div>
                <div className="mem-due">{formatDue(w.progress.dueAt)}{w.lapses > 0 && <span className="badge badge-red" style={{ marginLeft: 6 }}>忘过 {w.lapses} 次</span>}</div>
                <div><button className="link-btn" onClick={() => nav(`/words/${w.id}`)}>详情 <ArrowRight size={13} /></button></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
