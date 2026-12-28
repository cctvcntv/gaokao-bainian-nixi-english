import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Sparkles, RotateCcw, Library, ArrowRight, Filter, SlidersHorizontal } from 'lucide-react';
import { apiGet } from '../api';
import { Loading, StateBadge, PageHead, Bar, useToast } from '../components/ui';
import WordArt from '../components/WordArt';
import { artFor } from '../art';

const STATUS = [
  { id: 'all', label: '全部' }, { id: 'due', label: '待复习' }, { id: 'new', label: '未学' },
  { id: 'learning', label: '学习中' }, { id: 'review', label: '复习中' }, { id: 'mastered', label: '已掌握' },
];

export default function WordsPage() {
  const nav = useNavigate();
  const toast = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [counts, setCounts] = useState<any>({});
  const [tags, setTags] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [bankTotal, setBankTotal] = useState(0);
  const [status, setStatus] = useState('all');
  const [scope, setScope] = useState('all');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState('default');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const reqId = useRef(0);

  const load = useCallback(async (offset = 0, append = false) => {
    const id = ++reqId.current;
    if (!append) setLoading(true);
    try {
      const params = new URLSearchParams({ status, scope, sort, limit: '48', offset: String(offset) });
      if (q.trim()) params.set('q', q.trim());
      if (tag) params.set('tag', tag);
      const d = await apiGet(`/api/words?${params.toString()}`);
      if (id !== reqId.current) return;
      setItems((prev) => (append ? [...prev, ...d.items] : d.items));
      setCounts(d.counts || {}); setTags(d.tags || []); setTotal(d.total || 0); setBankTotal(d.bankTotal || 0); setErr('');
    } catch (e: any) { setErr(e.message); } finally { if (id === reqId.current) setLoading(false); }
  }, [status, scope, tag, sort, q]);

  useEffect(() => {
    const t = setTimeout(() => { load(0, false); }, 260);
    return () => clearTimeout(t);
  }, [load]);

  const resetFilter = (fn: () => void) => { fn(); };

  return (
    <div>
      <PageHead
        title="图景词库"
        sub={`${counts.core || 59} 个图景精讲词 + ${bankTotal || 3707} 个高考词库词条；精讲词配冲击力画面与谐音 / 词根 / 故事记忆法`}
        actions={(
          <>
            <button className="btn btn-ghost" onClick={() => nav('/memory')}><RotateCcw size={15} /> 复习队列</button>
            <button className="btn btn-primary" onClick={() => nav('/study?mode=mixed')}><Sparkles size={15} /> 开始今日背词</button>
          </>
        )}
      />

      <div className="word-banner">
        <div className="word-banner-art"><WordArt word="abundant" scene="sea" palette={['#052e2b', '#14b8a6', '#fde047']} caption="一网拉起，整片海都在发光" showLabel={false} /></div>
        <div className="word-banner-body">
          <div className="badge badge-coral">先看画面，再记词义</div>
          <div className="word-banner-title">为什么图景记得更久？</div>
          <div className="word-banner-text">大脑对“不寻常的画面”更敏感：把 abandon 记成“站台上被留下的行李箱”，比抄十遍“放弃”多一条提取线索。精讲词条同时给出谐音、词根、故事和对比，换着角度找到属于你的那条钩子。</div>
          <div className="word-banner-stats">
            <span><b>{counts.due || 0}</b> 待复习</span>
            <span><b>{counts.learning || 0}</b> 学习中</span>
            <span><b>{counts.review || 0}</b> 复习中</span>
            <span><b>{counts.mastered || 0}</b> 已掌握</span>
            <span><b>{counts.new || 0}</b> 未学</span>
          </div>
        </div>
      </div>

      <div className="filter-panel mt-4">
        <div className="search-box">
          <Search size={17} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索单词或释义，例如 abandon / 放弃 / 适应" />
          {q && <button className="link-btn" onClick={() => setQ('')}>清空</button>}
        </div>
        <div className="filter-row">
          <span className="filter-label"><Filter size={13} /> 状态</span>
          <div className="chip-row">
            {STATUS.map((s) => (
              <button key={s.id} className={`chip chip-btn ${status === s.id ? 'chip-active' : ''}`} onClick={() => { resetFilter(() => setStatus(s.id)); }}>
                {s.label}{s.id !== 'all' && counts[s.id] !== undefined ? ` ${counts[s.id]}` : ''}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label"><Library size={13} /> 范围</span>
          <div className="chip-row">
            <button className={`chip chip-btn ${scope === 'all' ? 'chip-active' : ''}`} onClick={() => setScope('all')}>全部词库</button>
            <button className={`chip chip-btn ${scope === 'core' ? 'chip-active' : ''}`} onClick={() => setScope('core')}>精讲图景词</button>
            <button className={`chip chip-btn ${scope === 'bank' ? 'chip-active' : ''}`} onClick={() => { setScope('bank'); setTag(''); }}>词库速刷</button>
          </div>
          {scope !== 'bank' && tags.length > 0 && (
            <>
              <span className="filter-label" style={{ marginLeft: 10 }}><SlidersHorizontal size={13} /> 标签</span>
              <select className="input filter-select" value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="">全部标签</option>
                {tags.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </>
          )}
          <span className="filter-label" style={{ marginLeft: 'auto' }}>排序</span>
          <select className="input filter-select" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="default">精讲优先</option>
            <option value="alpha">字母顺序</option>
            <option value="weak">保持率最低</option>
          </select>
        </div>
      </div>

      {err && <div className="card mt-3">加载失败：{err}</div>}
      {loading && items.length === 0 ? <div className="card mt-3"><Loading text="正在翻词库…" /></div> : (
        <>
          <div className="row between mt-3" style={{ marginBottom: 10 }}>
            <div className="small muted">共 {total} 个词条{tag ? ` · 标签「${tag}」` : ''}{q ? ` · 搜索「${q}」` : ''}</div>
            <div className="small muted">点击卡片进入词条详情，或直接去背词</div>
          </div>
          {items.length === 0 ? (
            <div className="card empty">
              <div className="empty-title">没有找到匹配的词条</div>
              <div className="empty-desc">试试清空搜索词或切换状态筛选。</div>
              <button className="btn btn-soft mt-2" onClick={() => { setQ(''); setStatus('all'); setTag(''); setScope('all'); }}>重置筛选</button>
            </div>
          ) : (
            <div className="word-grid">
              {items.map((w) => {
                const art = artFor(w);
                return (
                  <button key={w.id} className={`word-card ${w.due ? 'is-due' : ''}`} onClick={() => nav(`/words/${w.id}`)}>
                    <div className="word-card-art"><WordArt word={w.w} scene={art.scene} palette={art.palette} caption={art.caption} showLabel={false} /></div>
                    <div className="word-card-body">
                      <div className="row between" style={{ alignItems: 'flex-start' }}>
                        <div className="grow">
                          <div className="word-card-word">{w.w}</div>
                          <div className="word-card-ph">{w.phonetic || '—'}</div>
                        </div>
                        <StateBadge state={w.state} due={w.due} />
                      </div>
                      <div className="word-card-zh"><span className="pos">{w.pos}</span>{w.zh}</div>
                      {w.core && <div className="word-card-core">{w.core}</div>}
                      <div className="word-card-foot">
                        <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
                          {w.isCore ? <span className="badge badge-coral">图景精讲</span> : <span className="badge">词库速刷</span>}
                          {(w.tags || []).slice(0, 1).map((t: string) => <span key={t} className="badge badge-violet">{t}</span>)}
                        </div>
                        {w.retrievability !== null && w.retrievability !== undefined && w.state !== 'new' ? (
                          <div className="word-card-r"><span>保持率 {Math.round(w.retrievability * 100)}%</span><div style={{ width: 42 }}><Bar value={w.retrievability} height={5} color={w.retrievability < 0.7 ? 'var(--red)' : 'var(--green)'} /></div></div>
                        ) : <ArrowRight size={15} color="var(--muted)" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {items.length < total && (
            <div style={{ textAlign: 'center', marginTop: 18 }}>
              <button className="btn btn-ghost btn-lg" disabled={loading} onClick={() => load(items.length, true)}>{loading ? '加载中…' : `加载更多（已显示 ${items.length} / ${total}）`}</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
