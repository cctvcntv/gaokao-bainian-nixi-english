import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, ArrowRight, Eye, Columns3, LayoutList, PencilLine, Mail, Feather, Lightbulb, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Target } from 'lucide-react';
import { apiGet } from '../api';
import { Loading, PageHead, Badge, Bar } from '../components/ui';

const SKILL_ICONS: Record<string, any> = { eye: Eye, columns: Columns3, layout: LayoutList, pencil: PencilLine, mail: Mail, feather: Feather };

export default function GrammarPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'grammar' | 'skills'>('grammar');
  const [open, setOpen] = useState<string>('');
  const [err, setErr] = useState('');
  useEffect(() => { apiGet('/api/grammar').then((d) => setData(d)).catch((e) => setErr(e.message)); }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在展开语法图谱…" /></div>;

  const modules = data.modules as any[];
  const skills = data.skills as any[];
  const avgMastery = modules.length ? modules.reduce((a, m) => a + (m.attempts ? m.mastery : 0), 0) / modules.length : 0;
  const tested = modules.filter((m) => m.attempts > 0).length;

  return (
    <div>
      <PageHead
        title="语法图谱与题型攻略"
        sub="语法不背整本书：8 个高考高频模块，每个 4 条规则 + 3 道当堂检测；再配 6 类题型的可执行步骤"
        actions={<div className="grammar-summary"><span>已测 <b>{tested}</b>/{modules.length} 个模块</span><span>平均掌握 <b>{Math.round(avgMastery * 100)}%</b></span></div>}
      />

      <div className="grammar-tabs">
        <button className={tab === 'grammar' ? 'active' : ''} onClick={() => setTab('grammar')}><Layers size={16} /> 语法图谱 <small>8 个模块 · 24 题</small></button>
        <button className={tab === 'skills' ? 'active' : ''} onClick={() => setTab('skills')}><Target size={16} /> 题型攻略 <small>6 类题型 · 可直接照做</small></button>
      </div>

      {tab === 'grammar' ? (
        <>
          <div className="tip-banner mt-3">
            <Lightbulb size={18} />
            <div><b>怎么学最省时间：</b>先读“口诀”和“易错点”，再做题；做错的题回到对应规则，用自己的话解释一遍。每个模块掌握度 ≥ 85% 才算通关，系统会自动加重复习。</div>
          </div>
          <div className="grammar-grid mt-3">
            {modules.map((m, i) => (
              <button key={m.id} className={`grammar-card ${m.mastery >= 0.85 ? 'is-mastered' : ''}`} onClick={() => nav(`/grammar/${m.id}`)}>
                <div className="gc-top">
                  <span className="gc-no">{String(i + 1).padStart(2, '0')}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Badge tone={m.level === '基础' ? 'green' : 'violet'}>{m.level}</Badge>
                    {m.mastery >= 0.85 && <Badge tone="green"><CheckCircle2 size={12} /> 已通关</Badge>}
                  </div>
                </div>
                <div className="gc-title">{m.title}</div>
                <div className="gc-en">{m.en}</div>
                <div className="gc-tagline">{m.tagline}</div>
                <div className="gc-hook">{m.hook}</div>
                <div className="gc-progress">
                  <div className="row between"><span className="tiny muted">掌握度</span><b>{m.attempts ? Math.round(m.mastery * 100) : 0}%</b></div>
                  <Bar value={m.mastery} height={6} color={m.mastery >= 0.85 ? 'var(--green)' : 'var(--coral)'} />
                </div>
                <div className="gc-foot">
                  <span>{m.attempts ? `已测 ${m.attempts} 次 · ${m.quizTotal} 题/次` : `未测 · ${m.quizTotal} 题`}</span>
                  <span className="link-btn">去学习 <ArrowRight size={14} /></span>
                </div>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="skill-list mt-3">
          {skills.map((s, i) => {
            const Icon = SKILL_ICONS[s.icon] || Target;
            const isOpen = open === s.id;
            return (
              <div key={s.id} className={`skill-card ${isOpen ? 'open' : ''}`}>
                <button className="skill-head" onClick={() => setOpen(isOpen ? '' : s.id)}>
                  <span className="skill-icon"><Icon size={20} /></span>
                  <span className="grow">
                    <span className="skill-title">{s.title} <i>{s.en}</i></span>
                    <span className="skill-summary">{s.summary}</span>
                  </span>
                  <span className="skill-no">{String(i + 1).padStart(2, '0')}</span>
                  {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </button>
                {isOpen && (
                  <div className="skill-body">
                    <div className="skill-steps">
                      {s.steps.map((st: string, k: number) => <div key={k} className="skill-step"><span>{k + 1}</span><p>{st}</p></div>)}
                    </div>
                    <div className="skill-traps">
                      <div className="row" style={{ gap: 6, marginBottom: 6 }}><AlertTriangle size={15} color="var(--red)" /><b>常见失分点</b></div>
                      {s.traps.map((t: string, k: number) => <div key={k} className="skill-trap"><span>×</span>{t}</div>)}
                    </div>
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                      {s.id === 'reading' && <button className="btn btn-primary btn-sm" onClick={() => nav('/reading')}>去练一篇精读 <ArrowRight size={13} /></button>}
                      {s.id === 'sevenfive' && <button className="btn btn-primary btn-sm" onClick={() => nav('/exam/paper-reading')}>做七选五专项卷 <ArrowRight size={13} /></button>}
                      {s.id === 'cloze' && <button className="btn btn-primary btn-sm" onClick={() => nav('/exam/paper-sprint')}>做微完形 <ArrowRight size={13} /></button>}
                      {s.id === 'grammarfill' && <button className="btn btn-primary btn-sm" onClick={() => nav('/exam/paper-sprint')}>练语法填空 <ArrowRight size={13} /></button>}
                      {s.id === 'writing' && <button className="btn btn-primary btn-sm" onClick={() => nav('/sentences')}>用句子工坊练输出 <ArrowRight size={13} /></button>}
                      {s.id === 'continuation' && <button className="btn btn-primary btn-sm" onClick={() => nav('/reading/storm-boy')}>精读读后续写范文 <ArrowRight size={13} /></button>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
