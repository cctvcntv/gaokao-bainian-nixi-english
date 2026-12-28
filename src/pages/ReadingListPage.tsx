import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Clock3, ArrowRight, Sparkles, CheckCircle2, Eye, Layers, PenLine, Star } from 'lucide-react';
import { apiGet } from '../api';
import { Loading, PageHead, Badge, Bar } from '../components/ui';

function CoverMark({ palette, symbol, big = false }: { palette?: string[]; symbol?: string; big?: boolean }) {
  const bg = palette?.[0] || '#12172b'; const a = palette?.[1] || '#ff5b36'; const l = palette?.[2] || '#ffd166';
  return (
    <div className={`reading-cover ${big ? 'big' : ''}`} style={{ background: `linear-gradient(145deg, ${bg} 0%, #050810 100%)` }}>
      <span className="rc-orb" style={{ background: a }} />
      <span className="rc-ring" style={{ borderColor: l }} />
      <span className="rc-glyph" style={{ color: l }}>{symbol || 'Aa'}</span>
      <span className="rc-line" style={{ background: a }} />
    </div>
  );
}

export default function ReadingListPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { apiGet('/api/readings').then(setData).catch((e) => setErr(e.message)); }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在挑选今日精读…" /></div>;

  const list = data.readings as any[];
  const rec = list.find((r) => r.recommended) || list[0];
  const others = list.filter((r) => r.id !== rec.id);
  const totalCore = list.reduce((a, r) => a + (r.featuredCount || 0), 0);

  return (
    <div>
      <PageHead
        title="精读训练"
        sub={`${list.length} 篇精选文章 · 每日推荐 1 篇 · 点词即查、长难句提示、读后 5 题检测；覆盖 ${totalCore} 次精讲词复现`}
        actions={<button className="btn btn-primary" onClick={() => nav(`/reading/${rec.id}`)}><BookOpen size={15} /> 开始今日精读</button>}
      />

      <div className="reading-rec">
        <div className="reading-rec-cover"><CoverMark palette={rec.palette} symbol="R" big /></div>
        <div className="reading-rec-body">
          <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
            <Badge tone="coral">今日推荐</Badge>
            <Badge tone="violet">{rec.category}</Badge>
            <Badge>{rec.level}</Badge>
            {rec.bestScore !== null && <Badge tone="green"><CheckCircle2 size={12} /> 最佳 {rec.bestScore}/{rec.quizTotal}</Badge>}
          </div>
          <div className="reading-rec-title">{rec.title}</div>
          <div className="reading-rec-zh">{rec.titleZh}</div>
          <div className="reading-rec-lead">“{rec.lead}”</div>
          <div className="reading-rec-meta">
            <span><Clock3 size={14} /> 约 {rec.minutes} 分钟</span>
            <span><BookOpen size={14} /> {rec.words} 词</span>
            <span><Sparkles size={14} /> 复现 {rec.featuredCount} 个精讲词</span>
            <span><Layers size={14} /> 读后 {rec.quizTotal} 题</span>
          </div>
          <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
            {rec.featured.slice(0, 8).map((w: any) => <span key={w.id} className="chip">{w.w}</span>)}
            {rec.featured.length > 8 && <span className="chip">+{rec.featured.length - 8}</span>}
          </div>
          <div className="row mt-3" style={{ gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-lg" onClick={() => nav(`/reading/${rec.id}`)}>{rec.attempts > 0 ? '再读一遍' : '开始精读'} <ArrowRight size={16} /></button>
            <span className="small muted">建议先不看翻译：靠上下文猜词，读完再对照。</span>
          </div>
        </div>
      </div>

      <div className="reading-method mt-4">
        {[
          { n: '01', icon: Eye, t: '看标题与首段', d: '先预测文章在讲什么、作者大概持什么态度。' },
          { n: '02', icon: BookOpen, t: '段落首句抓主旨', d: '每段第一句往往是主题句；转折词后常有考点。' },
          { n: '03', icon: PenLine, t: '点词即查，顺手收词', d: '遇到高亮精讲词，点一下看释义和记忆法，不打断阅读。' },
          { n: '04', icon: Layers, t: '读后 5 题检测', d: '用题目暴露“看懂但选错”，错题回看定位句。' },
        ].map((s) => (
          <div key={s.n} className="reading-method-item">
            <div className="rm-icon"><s.icon size={18} /></div>
            <div><div className="rm-title"><span>{s.n}</span>{s.t}</div><div className="rm-desc">{s.d}</div></div>
          </div>
        ))}
      </div>

      <div className="row between mt-4" style={{ marginBottom: 10 }}>
        <div className="card-title">更多精选 <span className="small muted" style={{ fontWeight: 400 }}>· 按主题与难度挑选</span></div>
        <div className="small muted">已完成 {list.filter((r) => r.attempts > 0).length} / {list.length} 篇</div>
      </div>
      <div className="reading-grid">
        {others.map((r) => (
          <button key={r.id} className="reading-card" onClick={() => nav(`/reading/${r.id}`)}>
            <div className="reading-card-cover"><CoverMark palette={r.palette} symbol={r.category.slice(0, 1)} /></div>
            <div className="reading-card-body">
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <Badge tone={r.category === '全景长文' ? 'coral' : 'violet'}>{r.category}</Badge>
                <Badge>{r.level}</Badge>
                {r.bestScore !== null && <Badge tone="green"><Star size={11} /> {r.bestScore}/{r.quizTotal}</Badge>}
              </div>
              <div className="reading-card-title">{r.title}</div>
              <div className="reading-card-zh">{r.titleZh}</div>
              <div className="reading-card-sub">{r.subtitle}</div>
              <div className="reading-card-meta">
                <span><Clock3 size={13} /> {r.minutes} 分钟</span>
                <span>{r.words} 词</span>
                <span>复现 {r.featuredCount} 词</span>
              </div>
              <div className="reading-card-foot">
                <div style={{ flex: 1 }}><Bar value={r.bestScore !== null ? r.bestScore / r.quizTotal : 0} height={5} color={r.bestScore !== null ? 'var(--green)' : '#e5ded1'} /></div>
                <span className="link-btn">去精读 <ArrowRight size={13} /></span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
