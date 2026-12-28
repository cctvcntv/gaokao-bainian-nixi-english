import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ComposedChart, Bar as RBar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
} from 'recharts';
import {
  BarChart3, Target, Brain, Flame, Download, Printer, ArrowRight, Library, BookOpen, Timer, Layers, Sparkles, RotateCcw, PenLine, Trophy, Lock, CheckCircle2, TrendingUp, Award, Zap, Headphones, Mic,
} from 'lucide-react';
import { apiGet, pct } from '../api';
import { Loading, PageHead, Badge, Bar, Ring } from '../components/ui';
import AiExplainModal from '../components/AiExplainModal';

const ACH_ICON: Record<string, any> = { first: Sparkles, words20: Library, review20: RotateCcw, memory10: Brain, read3: BookOpen, speak10: PenLine, grammar: Layers, exam: Timer, streak7: Flame, xp300: Zap };
const TONE_CLASS: Record<string, string> = { green: 'rec-green', amber: 'rec-amber', violet: 'rec-violet', blue: 'rec-blue', orange: 'rec-orange' };

export default function ReportPage() {
  const nav = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { apiGet('/api/stats').then(setStats).catch((e) => setErr(e.message)); }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!stats) return <div className="card"><Loading text="正在汇总你的学情画像…" /></div>;

  const radarData = stats.skills.map((s: any) => ({ subject: s.name, value: s.value, full: 100 }));
  const chartData = stats.daily.map((d: any) => ({ ...d, 新词: d.wordsNew, 复习: d.wordsReview, XP: d.xp }));
  const totalXp = stats.xp || 0;
  const lvProgress = stats.nextLevelXp > 0 ? Math.max(0, Math.min(1, totalXp / stats.nextLevelXp)) : 0;
  const unlocked = stats.achievements.filter((a: any) => a.unlocked).length;

  return (
    <div className="report-page">
      <PageHead
        title="学情报告"
        sub={`数据来自你的真实学习行为，不是“感觉” · 统计截至 ${stats.examDate ? stats.daysLeft + ' 天后高考' : ''}`}
        actions={(
          <>
            <a className="btn btn-ghost" href="/api/export" download><Download size={15} /> 导出学习数据</a>
            <button className="btn btn-ghost" onClick={() => window.print()}><Printer size={15} /> 打印报告</button>
            <button className="btn btn-soft" onClick={() => setAiOpen(true)}><Sparkles size={15} /> AI 学情建议</button>
            <button className="btn btn-primary" onClick={() => nav('/plan')}>去调整计划 <ArrowRight size={15} /></button>
          </>
        )}
      />

      <div className="stat-strip">
        <div className="stat-card">
          <div className="stat-label"><Target size={13} /> 预估分（学习性参考）</div>
          <div className="stat-value">{stats.estimated || '—'}<small>/ 150</small></div>
          <div className="mt-1"><Bar value={stats.estimated ? Math.min(1, stats.estimated / 150) : 0} height={6} color="var(--coral)" /></div>
          <div className="stat-foot">{stats.scoreLabel} · 目标 {stats.targetScore} 分</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Library size={13} /> 已掌握词汇</div>
          <div className="stat-value">{stats.words.mastered}<small>词</small></div>
          <div className="mt-1"><Bar value={stats.words.coreTotal ? stats.words.mastered / stats.words.coreTotal : 0} height={6} color="var(--green)" /></div>
          <div className="stat-foot">已追踪 {stats.words.tracked} 词 · 平均保持率 {pct(stats.words.avgRetention)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><TrendingUp size={13} /> 综合正确率</div>
          <div className="stat-value">{stats.accuracy === null ? '—' : `${Math.round(stats.accuracy * 100)}%`}</div>
          <div className="mt-1"><Bar value={stats.accuracy || 0} height={6} color="var(--violet)" /></div>
          <div className="stat-foot">来自单词复习评分（认识 / 秒懂算正确）</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Flame size={13} /> 连续学习</div>
          <div className="stat-value">{stats.streakDays}<small>天</small></div>
          <div className="mt-1"><Bar value={Math.min(1, stats.streakDays / 21)} height={6} color="var(--amber)" /></div>
          <div className="stat-foot">最长 {stats.bestStreak} 天 · 累计活跃 {stats.totalActiveDays} 天</div>
        </div>
      </div>

      {stats.recommendations?.length > 0 && (
        <div className="mt-4">
          <div className="card-title" style={{ marginBottom: 10 }}><Sparkles size={18} /> 系统建议你接下来做这几件事</div>
          <div className="rec-grid">
            {stats.recommendations.map((r: any, i: number) => (
              <button key={i} className={`rec-card ${TONE_CLASS[r.tone] || ''}`} onClick={() => nav(r.href)}>
                <div className="rec-title">{r.title}</div>
                <div className="rec-desc">{r.desc}</div>
                <div className="rec-cta">{r.cta} <ArrowRight size={14} /></div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="two-col mt-4">
        <div className="card">
          <div className="row between wrap">
            <div><div className="card-title">多维能力雷达</div><div className="card-sub">词汇 / 阅读 / 语法 / 句子 / 听说 / 速度 / 坚持，每项 0–100 分；没练过的维度为 0</div></div>
            <Badge tone="violet">Lv.{stats.level} · {totalXp} XP</Badge>
          </div>
          <div className="radar-chart">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="#e5ded1" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 12.5, fill: '#3c4a5a' }} />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 10, fill: '#9aa3ad' }} tickCount={5} />
                <Radar name="能力值" dataKey="value" stroke="#ff5b36" fill="#ff5b36" fillOpacity={0.24} strokeWidth={2.4} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} formatter={(v: any) => [`${v} / 100`, '能力值']} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="skill-legend">
            {stats.skills.map((s: any) => (
              <div key={s.key} className="skill-legend-row"><span>{s.name}</span><div style={{ flex: 1 }}><Bar value={s.value / 100} height={5} color="var(--coral)" /></div><b>{s.value}</b><i>{s.detail}</i></div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="row between wrap">
            <div><div className="card-title">近 14 天学习节奏</div><div className="card-sub">每天新词、复习与 XP：重点看“有没有持续出现”，而不是某一天爆量</div></div>
            <span className="badge badge-amber">今日 +{stats.todayXp} XP</span>
          </div>
          <div className="week-chart">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 14, right: 0, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee7da" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10.5, fill: '#7b8794' }} interval={1} />
                <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={{ fontSize: 10.5, fill: '#7b8794' }} allowDecimals={false} />
                <YAxis yAxisId="right" orientation="right" hide />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e7e2d5', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <RBar yAxisId="left" dataKey="新词" stackId="a" fill="#ff5b36" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <RBar yAxisId="left" dataKey="复习" stackId="a" fill="#6d5efc" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Line yAxisId="right" type="monotone" dataKey="XP" stroke="#e0a12e" strokeWidth={2.4} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="report-totals">
            <div><b>{stats.totals.readingAttempts}</b><span>精读检测</span></div>
            <div><b>{stats.totals.sentenceAttempts}</b><span>句子输出</span></div>
            <div><b>{stats.totals.grammarAttempts}</b><span>语法检测</span></div>
            <div><b>{stats.totals.examAttempts}</b><span>微模考</span></div>
            <div><b>{unlocked}</b><span>成就解锁</span></div>
          </div>
          <div className="mt-2 small muted">等级进度 Lv.{stats.level} → Lv.{stats.level + 1}：{totalXp} / {stats.nextLevelXp} XP</div>
          <div className="mt-1"><Bar value={lvProgress} height={6} color="var(--amber)" /></div>
        </div>
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="row between">
            <div className="card-title"><Brain size={17} /> 记忆健康与薄弱词</div>
            <button className="link-btn" onClick={() => nav('/memory')}>记忆实验室 <ArrowRight size={13} /></button>
          </div>
          <div className="mem-stat-grid mt-2" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
            <div><b>{pct(stats.words.avgRetention)}</b><span>平均保持率</span></div>
            <div><b>{stats.words.dueNow}</b><span>当前到期</span></div>
            <div><b>{stats.words.mastered}</b><span>已掌握</span></div>
            <div><b>{stats.words.review + stats.words.learning}</b><span>巩固中</span></div>
          </div>
          {stats.weakWords.length === 0 ? (
            <div className="small muted mt-3">还没有复习记录。学完第一组词后，这里会列出最需要回炉的词。</div>
          ) : (
            <div className="weak-list mt-2">
              {stats.weakWords.slice(0, 6).map((w: any) => (
                <div key={w.id} className="weak-row" onClick={() => nav(`/words/${w.id}`)}>
                  <div className="grow"><b>{w.w}</b><span>{w.zh.split(/[；;，,]/)[0]}</span></div>
                  <span className="tiny muted">S {w.progress.stability} 天{w.progress.lapses > 0 ? ` · 忘过 ${w.progress.lapses} 次` : ''}</span>
                  <div style={{ width: 54 }}><Bar value={w.progress.retrievability} height={5} color={w.progress.retrievability < 0.7 ? 'var(--red)' : 'var(--amber)'} /></div>
                  <b style={{ width: 38, textAlign: 'right' }}>{Math.round(w.progress.retrievability * 100)}%</b>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="row between">
            <div className="card-title"><Layers size={17} /> 语法模块掌握度</div>
            <button className="link-btn" onClick={() => nav('/grammar')}>语法图谱 <ArrowRight size={13} /></button>
          </div>
          <div className="grammar-report mt-2">
            {stats.grammarProgress.map((g: any) => (
              <div key={g.id} className="grammar-report-row" onClick={() => nav(`/grammar/${g.id}`)}>
                <span className="gr-name">{g.title}</span>
                <div style={{ flex: 1 }}><Bar value={g.attempts ? g.mastery : 0} height={5} color={g.mastery >= 0.85 ? 'var(--green)' : g.attempts ? 'var(--coral)' : '#e5ded1'} /></div>
                <b>{g.attempts ? `${Math.round(g.mastery * 100)}%` : '未测'}</b>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="row between wrap">
          <div>
            <div className="card-title"><Headphones size={17} /> 听说训练进展</div>
            <div className="card-sub">听力训练、口语跟读与 AI 语音陪练的真实练习记录；跟读分数是语音识别转写与目标句的文本匹配度，不是专业发音评分</div>
          </div>
          <button className="btn btn-soft btn-sm" onClick={() => nav('/listen')}>去听说训练 <ArrowRight size={14} /></button>
        </div>
        <div className="ls-report-grid mt-3">
          <div className="ls-report-col">
            <div className="row between wrap"><b><Headphones size={15} /> 听力训练</b><span className="small muted">完成 {stats.listeningStats?.itemsDone || 0}/{stats.listeningStats?.totalItems || 8} 篇 · {stats.listeningStats?.attempts || 0} 次练习</span></div>
            <div className="mt-1"><Bar value={stats.listeningStats?.avgAccuracy || 0} height={7} color="var(--teal)" /></div>
            <div className="small muted mt-1">平均正确率：{stats.listeningStats?.avgAccuracy === null || stats.listeningStats?.avgAccuracy === undefined ? '还没有练习' : `${Math.round(stats.listeningStats.avgAccuracy * 100)}%`}</div>
            <div className="row mt-2" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-soft btn-sm" onClick={() => nav('/listen?tab=listening')}>做一篇听力 <ArrowRight size={13} /></button>
              <span className="tiny muted" style={{ alignSelf: 'center' }}>精听 + 原文 + 错项解析</span>
            </div>
          </div>
          <div className="ls-report-col">
            <div className="row between wrap"><b><Mic size={15} /> 口语跟读与 AI 陪练</b><span className="small muted">已练 {stats.speakingStats?.sentencesTried || 0}/{stats.speakingStats?.totalSentences || 12} 句 · 跟读 {stats.speakingStats?.readAttempts || 0} 次 · 陪练 {stats.speakingStats?.roleplayAttempts || 0} 次</span></div>
            <div className="mt-1"><Bar value={(stats.speakingStats?.avgAccuracy || 0)} height={7} color="var(--violet)" /></div>
            <div className="small muted mt-1">{stats.speakingStats?.avgAccuracy === null || stats.speakingStats?.avgAccuracy === undefined ? '还没有跟读记录' : `平均匹配度 ${Math.round(stats.speakingStats.avgAccuracy * 100)}% · 最佳 ${stats.speakingStats.bestAccuracy === null || stats.speakingStats.bestAccuracy === undefined ? '—' : `${Math.round(stats.speakingStats.bestAccuracy)}%`}`}</div>
            <div className="row mt-2" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-soft btn-sm" onClick={() => nav('/listen?tab=read')}>去跟读训练 <ArrowRight size={13} /></button>
              <button className="btn btn-ghost btn-sm" onClick={() => nav('/listen?tab=roleplay')}>AI 语音陪练</button>
            </div>
          </div>
        </div>
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="row between">
            <div className="card-title"><BookOpen size={17} /> 最近精读记录</div>
            <button className="link-btn" onClick={() => nav('/reading')}>去精读 <ArrowRight size={13} /></button>
          </div>
          {stats.readingHistory.length === 0 ? <div className="small muted mt-2">还没有精读检测记录。建议从《大脑为什么会遗忘，又该如何记住》开始。</div> : (
            <div className="history-list">
              {stats.readingHistory.map((r: any) => (
                <div key={r.id} className="history-row" onClick={() => nav(`/reading/${r.readingId}`)}>
                  <div className="grow"><b>{r.title}</b><span>{new Date(r.finishedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
                  <div style={{ width: 80 }}><Bar value={r.total ? r.score / r.total : 0} height={5} color={r.score / r.total >= 0.8 ? 'var(--green)' : 'var(--amber)'} /></div>
                  <b>{r.score}/{r.total}</b>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <div className="row between">
            <div className="card-title"><Trophy size={17} /> 最近模考</div>
            <button className="link-btn" onClick={() => nav('/exam')}>去模考 <ArrowRight size={13} /></button>
          </div>
          {stats.examHistory.length === 0 ? <div className="small muted mt-2">还没有微模考记录。先做一套 15 分钟的「基础诊断卷」，让预估分有真实依据。</div> : (
            <div className="history-list">
              {stats.examHistory.map((h: any) => (
                <div key={h.id} className="history-row">
                  <div className="grow"><b>{h.title}</b><span>{new Date(h.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
                  <div style={{ width: 80 }}><Bar value={h.total ? h.score / h.total : 0} height={5} color={h.score / h.total >= 0.8 ? 'var(--green)' : 'var(--amber)'} /></div>
                  <b>{h.score}/{h.total}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card mt-4">
        <div className="row between wrap">
          <div><div className="card-title"><Award size={17} /> 成就墙 <span className="small muted" style={{ fontWeight: 400 }}>· 已解锁 {unlocked} / {stats.achievements.length}</span></div><div className="card-sub">奖励过程，不奖励天赋：每一个成就都对应一种可复制的学习行为</div></div>
          <div style={{ width: 170 }}><Bar value={stats.achievements.length ? unlocked / stats.achievements.length : 0} height={7} color="var(--amber)" /></div>
        </div>
        <div className="ach-grid">
          {stats.achievements.map((a: any) => {
            const Icon = ACH_ICON[a.id] || (a.unlocked ? Trophy : Lock);
            return (
              <div key={a.id} className={`ach-card ${a.unlocked ? 'on' : ''}`}>
                <div className="ach-icon"><Icon size={21} /></div>
                <div><div className="ach-title">{a.title} {a.unlocked && <CheckCircle2 size={13} />}</div><div className="ach-desc">{a.desc}</div></div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="report-note">
        <b>关于“预估分”：</b>它由词汇掌握、精读检测、语法检测、句子输出、模考与坚持度按权重合成，只是学习性参考，不等同于高考真实分数；随着你的练习数据增多，它会越来越贴近你的实际水平。所有计算都在本机完成，数据不离开这台电脑。
      </div>
      <AiExplainModal open={aiOpen} onClose={() => setAiOpen(false)} title="AI 学情教练 · 未来 7 天建议" intro="AI 会读取你的真实学习数据（词数、保持率、各模块练习量、多维能力），给出诊断与每天 30–45 分钟的具体安排。" body={aiOpen ? { kind: 'report' } : null} />
    </div>
  );
}
