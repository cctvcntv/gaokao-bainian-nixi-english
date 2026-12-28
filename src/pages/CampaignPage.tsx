import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flag, ArrowRight, Trophy, Lock, CheckCircle2, Sparkles, BookOpen, PenLine, Timer, Shield, Target, Flame } from 'lucide-react';
import { apiGet } from '../api';
import { Loading, PageHead, Ring, Bar, Badge } from '../components/ui';

const PHASE_ICON: Record<string, any> = { foundation: Sparkles, reading: BookOpen, sprint: Timer };
const PHASE_CTA: Record<string, { label: string; href: string }> = {
  foundation: { label: '去学图景新词', href: '/study?mode=new' },
  reading: { label: '去做精读与句子', href: '/reading' },
  sprint: { label: '去挑战微模考', href: '/exam' },
};

export default function CampaignPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { apiGet('/api/campaign').then(setData).catch((e) => setErr(e.message)); }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在生成百日作战地图…" /></div>;

  const { phases, totalProgress, daysLeft, stage, stats } = data;
  const activePhase = phases.find((p: any) => p.active) || phases[0];

  return (
    <div>
      <PageHead title="百日作战" sub="词汇筑基 → 阅读爆破 → 输出冲刺：不是熬过一百天，而是让每一天都有可验证的推进" />

      <div className="campaign-hero">
        <div className="hero-bgword" style={{ right: 10, left: 'auto' }}>100</div>
        <div className="campaign-hero-left">
          <div className="badge badge-coral">当前阶段 · {activePhase.en}</div>
          <div className="campaign-title">{activePhase.name}</div>
          <div className="campaign-desc">{activePhase.desc}</div>
          <div className="hero-pills">
            <span className="hero-pill"><Flame size={13} /> 距高考 {daysLeft} 天</span>
            <span className="hero-pill"><Target size={13} /> 已掌握 {stats.mastered} 个精讲词</span>
            <span className="hero-pill"><Trophy size={13} /> 预估 {stats.estimated || '—'} 分 · {stats.scoreLabel}</span>
          </div>
          <div className="hero-cta">
            <button className="btn btn-light btn-lg" onClick={() => nav(PHASE_CTA[activePhase.id].href)}>{PHASE_CTA[activePhase.id].label} <ArrowRight size={16} /></button>
            <button className="btn btn-outline-light" onClick={() => nav('/plan')}><Flag size={15} /> 查看 7 天计划</button>
          </div>
        </div>
        <div className="campaign-hero-ring">
          <Ring value={totalProgress / 100} size={154} stroke={12} color="#ffb703" track="rgba(255,255,255,.14)">
            <div><div className="ring-num" style={{ fontSize: 34 }}>{totalProgress}%</div><div className="ring-cap">总战役进度</div></div>
          </Ring>
        </div>
      </div>

      <div className="campaign-roadmap mt-4">
        <div className="roadmap-line"><div style={{ width: `${totalProgress}%` }} /></div>
        {['第 1 天', '第 30 天', '第 70 天', '第 100 天'].map((m, i) => <span key={i} className="roadmap-mark" style={{ left: `${[0, 33, 70, 99][i]}%` }}>{m}</span>)}
      </div>

      <div className="campaign-phases mt-4">
        {phases.map((p: any, pi: number) => {
          const Icon = PHASE_ICON[p.id] || Flag;
          return (
            <div key={p.id} className={`campaign-phase ${p.active ? 'active' : ''} ${p.progress >= 100 ? 'done' : ''}`}>
              <div className="cp-head">
                <div className={`cp-icon cp-${p.id}`}><Icon size={22} /></div>
                <div className="grow">
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="cp-name">{p.name}</span>
                    {p.active && <Badge tone="coral">当前阶段</Badge>}
                    {p.progress >= 100 && <Badge tone="green"><CheckCircle2 size={12} /> 已达成</Badge>}
                  </div>
                  <div className="cp-en">{p.en} · {p.range}</div>
                </div>
                <div className="cp-percent">{p.progress}%</div>
              </div>
              <div className="mt-2"><Bar value={p.progress / 100} height={9} color={p.active ? 'var(--coral)' : p.progress >= 100 ? 'var(--green)' : 'var(--violet)'} /></div>
              <div className="cp-desc">{p.desc}</div>
              <div className="cp-metrics">
                {p.metrics.map((m: any) => (
                  <div key={m.label} className="cp-metric">
                    <div className="row between"><span>{m.label}</span><b>{m.value}<small> / {m.target} {m.unit}</small></b></div>
                    <Bar value={m.progress} height={5} color="var(--ink-2)" track="#ede7db" />
                  </div>
                ))}
              </div>
              <div className="cp-boss">
                <div className="cp-boss-icon"><Shield size={17} /></div>
                <div className="grow"><div className="cp-boss-label">阶段 Boss 关</div><div className="cp-boss-text">{p.boss}</div></div>
              </div>
              <div className="row between mt-2 wrap" style={{ gap: 8 }}>
                <span className={`cp-badge ${p.unlocked ? 'on' : ''}`}>{p.unlocked ? <Trophy size={14} /> : <Lock size={14} />} {p.badge}{p.unlocked ? ' · 已解锁' : ' · 待解锁'}</span>
                <button className="btn btn-ghost btn-sm" onClick={() => nav(PHASE_CTA[p.id].href)}>进入这一营 <ArrowRight size={13} /></button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="card mt-4 card-soft">
        <div className="card-title"><PenLine size={17} /> 作战原则</div>
        <div className="campaign-rules">
          <div><b>1. 先复习，再新词</b><span>到期词没清完就猛学新词，新词会和老词一起塌方。</span></div>
          <div><b>2. 每天必须有输出</b><span>精读 1 篇 + 句子 3 句，让“认得”变成“写得出”。</span></div>
          <div><b>3. 用微模考核对</b><span>每 5–7 天做一套 15–20 分钟微模考，按错题回炉，不按心情刷题。</span></div>
          <div><b>4. 允许计划弹性</b><span>某天只完成一半，也比断掉强；第二天重新规划，不要“补债式”熬夜。</span></div>
        </div>
      </div>
    </div>
  );
}
