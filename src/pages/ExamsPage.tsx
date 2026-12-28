import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Timer, ArrowRight, CheckCircle2, Trophy, Target, ListChecks, Sparkles, BarChart3 } from 'lucide-react';
import { apiGet } from '../api';
import { Loading, PageHead, Badge, Bar } from '../components/ui';

export default function ExamsPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { Promise.all([apiGet('/api/exams'), apiGet('/api/stats').catch(() => null)]).then(([d, s]) => { setData(d); setStats(s); }).catch((e) => setErr(e.message)); }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在准备微模考…" /></div>;

  const exams = data.exams as any[];
  const history = stats?.examHistory || [];

  return (
    <div>
      <PageHead title="微模考" sub="15–20 分钟一套，覆盖词汇、语法、阅读、七选五、完形、语法填空；考完即出分、逐题解析与薄弱技能" />

      <div className="tip-banner">
        <Target size={18} />
        <div><b>为什么做“微模考”而不是一上来刷整套卷：</b>整套卷反馈太慢，错题来不及消化。微模考把一套卷拆成 10 道高信息量题，15–20 分钟就能完成“限时 → 判分 → 看解析 → 回炉”的闭环；每 5–7 天做一套，既能查漏，也不会挤占背词和精读时间。</div>
      </div>

      <div className="exam-grid mt-4">
        {exams.map((e, i) => (
          <div key={e.id} className={`exam-card exam-card-${i % 3}`}>
            <div className="exam-card-top">
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <Badge tone={e.level === '基础' ? 'green' : e.level === '适中' ? 'amber' : 'red'}>{e.level}</Badge>
                {e.focus.map((f: string) => <Badge key={f} tone="violet">{f}</Badge>)}
              </div>
              {e.best !== null && <Badge tone="green"><CheckCircle2 size={12} /> 最佳 {e.best}/{e.total}</Badge>}
            </div>
            <div className="exam-card-title">{e.title}</div>
            <div className="exam-card-sub">{e.subtitle}</div>
            <div className="exam-card-meta">
              <span><Timer size={14} /> {e.minutes} 分钟</span>
              <span><ListChecks size={14} /> {e.questionCount} 题</span>
              <span><Trophy size={14} /> 满分 {e.total}</span>
            </div>
            <div className="exam-card-progress">
              <div className="row between"><span className="tiny muted">历史最佳</span><b>{e.best !== null ? `${e.best}/${e.total}` : '未考'}</b></div>
              <Bar value={e.best !== null ? e.best / e.total : 0} height={6} color={e.best !== null && e.best / e.total >= 0.8 ? 'var(--green)' : 'var(--coral)'} />
            </div>
            <button className="btn btn-primary btn-block" onClick={() => nav(`/exam/${e.id}`)}>{e.attempts > 0 ? '再考一次' : '开始模考'} <ArrowRight size={15} /></button>
            {e.attempts > 0 && <div className="tiny muted" style={{ textAlign: 'center', marginTop: 6 }}>已考 {e.attempts} 次 · 最近 {new Date(e.lastAt).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}</div>}
          </div>
        ))}
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="card-title"><BarChart3 size={17} /> 最近模考记录</div>
          {history.length === 0 ? (
            <div className="small muted mt-2">还没有模考记录。建议先从「基础诊断卷」开始，15 分钟摸清当前起点。</div>
          ) : (
            <div className="exam-history">
              {history.map((h: any) => (
                <div key={h.id} className="exam-history-row">
                  <div className="grow"><b>{h.title}</b><span>{new Date(h.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
                  <div style={{ width: 110 }}><Bar value={h.total ? h.score / h.total : 0} height={6} color={h.score / h.total >= 0.8 ? 'var(--green)' : h.score / h.total >= 0.6 ? 'var(--amber)' : 'var(--red)'} /></div>
                  <b>{h.score}/{h.total}</b>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card card-soft">
          <div className="card-title"><Sparkles size={17} /> 考场时间分配建议</div>
          <div className="exam-tips">
            <div><b>先做有把握的</b><span>词汇/语法题 30 秒内定答案，不确定先标记，别在一道题上耗两分钟。</span></div>
            <div><b>阅读先题干后原文</b><span>圈定位词，回原文找同义替换；选项里的 all / never / only 先打问号。</span></div>
            <div><b>语法填空看结构</b><span>有提示词先判谓语/非谓语；无提示词优先想冠词、介词、连词、关系词。</span></div>
            <div><b>七选五看代词与路标</b><span>this / they / such / however / for example 都是解题线索。</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
