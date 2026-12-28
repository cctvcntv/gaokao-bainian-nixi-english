import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Volume2, Sparkles, RotateCcw, BookOpen, Brain, Quote, AlertTriangle, Target } from 'lucide-react';
import { apiGet, speakText, stopSpeak } from '../api';
import { Loading, Badge, StateBadge, Bar, PageHead } from '../components/ui';
import AiExplainModal from '../components/AiExplainModal';
import WordArt from '../components/WordArt';
import { artFor } from '../art';

const METHOD_META: Record<string, { label: string; hint: string }> = {
  homophone: { label: '谐音记忆', hint: '把读音变成一句有画面的中文' },
  root: { label: '词根词缀', hint: '拆开看构造，一次记一串' },
  story: { label: '故事联想', hint: '把词放进一个有人物、有冲突的小场景' },
  image: { label: '画面定格', hint: '闭上眼，把这张图再放大一次' },
};

export default function WordDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [method, setMethod] = useState('homophone');
  const [aiOpen, setAiOpen] = useState(false);

  useEffect(() => {
    setData(null);
    apiGet(`/api/words/${encodeURIComponent(String(id || ''))}`).then((d) => {
      setData(d);
      const m = d.word?.memory || d.word?.fallback || {};
      setMethod(m.homophone ? 'homophone' : 'root');
    }).catch((e) => setErr(e.message));
    return () => stopSpeak();
  }, [id]);

  if (err) return <div className="card">加载失败：{err} <button className="btn btn-soft btn-sm" onClick={() => nav('/words')}>返回词库</button></div>;
  if (!data) return <div className="card"><Loading text="正在打开词条…" /></div>;

  const { word, isCore, memory: progress, preview } = data;
  const art = artFor(word);
  const mnemonic = word.memory || word.fallback || {};
  const methods = Object.keys(METHOD_META).filter((k) => mnemonic[k]);
  const dueLabel = progress?.dueAt ? new Date(progress.dueAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <div>
      <button className="link-btn" onClick={() => nav('/words')} style={{ marginBottom: 12 }}><ArrowLeft size={15} /> 返回图景词库</button>
      <div className="word-detail-grid">
        <div>
          <div className="word-detail-art">
            <WordArt word={word.w} scene={art.scene} palette={art.palette} caption={art.caption} />
          </div>
          <div className="card mt-3">
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="word-detail-word">{word.w}</div>
                <div className="row" style={{ gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                  <span className="word-detail-ph">{word.phonetic || '—'}</span>
                  <button className="btn btn-soft btn-sm" onClick={() => speakText(word.w)}><Volume2 size={14} /> 朗读</button>
                  {isCore ? <Badge tone="coral">图景精讲</Badge> : <Badge>词库速刷</Badge>}
                  <StateBadge state={progress?.state || 'new'} />
                </div>
              </div>
            </div>
            <div className="word-detail-zh"><span className="pos">{word.pos}</span>{word.zh}</div>
            {word.core && <div className="word-detail-core">核心画面：{word.core}</div>}
            {(word.tags || []).length > 0 && <div className="row mt-2" style={{ gap: 6, flexWrap: 'wrap' }}>{word.tags.map((t: string) => <Badge key={t} tone="violet">{t}</Badge>)}</div>}
            <div className="row mt-3" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={() => nav('/study?mode=mixed')}><Sparkles size={15} /> 去背词（更新记忆状态）</button>
              <button className="btn btn-soft" onClick={() => setAiOpen(true)}><Sparkles size={15} /> AI 生成助记</button>
              <button className="btn btn-ghost" onClick={() => nav('/memory')}><Brain size={15} /> 在记忆实验室查看</button>
            </div>
          </div>
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-title"><Sparkles size={17} /> 多维记忆法</div>
            <div className="card-sub">同一张图，换四种角度挂钩子；找到最让你“咯噔一下”的那一种</div>
            <div className="method-tabs mt-2">
              {methods.map((k) => (
                <button key={k} className={`method-tab ${method === k ? 'active' : ''}`} onClick={() => setMethod(k)}>
                  {METHOD_META[k].label}
                </button>
              ))}
            </div>
            {methods.includes(method) && (
              <div className="method-panel">
                <div className="method-hint">{METHOD_META[method].hint}</div>
                {method === 'homophone' ? (
                  <div className="method-big">{mnemonic.homophone}</div>
                ) : (
                  <div className="method-text">{mnemonic[method]}</div>
                )}
              </div>
            )}
            {!isCore && <div className="tiny muted mt-2">该词为词库速刷词条，记忆提示由词形与核心义自动生成；想获得完整谐音/故事图景，可优先学习 59 个精讲词。</div>}
          </div>

          {(word.collocations || []).length > 0 && (
            <div className="card">
              <div className="card-title"><Quote size={17} /> 高频搭配</div>
              <div className="colloc-list mt-2">
                {word.collocations.map((c: any) => (
                  <div key={c.en} className="colloc-row">
                    <div><div className="colloc-en" onClick={() => speakText(c.en)}>{c.en} <Volume2 size={12} /></div><div className="colloc-zh">{c.zh}</div></div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(word.examples || []).length > 0 && (
            <div className="card">
              <div className="card-title"><BookOpen size={17} /> 高考语境例句</div>
              <div className="example-list mt-2">
                {word.examples.map((e: any, i: number) => (
                  <div key={i} className="example-row">
                    <div className="example-en">{e.en} <button className="icon-btn" style={{ width: 26, height: 26, verticalAlign: 'middle' }} onClick={() => speakText(e.en)}><Volume2 size={13} /></button></div>
                    <div className="example-zh">{e.zh}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {word.compare && (
            <div className="card card-soft">
              <div className="card-title"><AlertTriangle size={16} /> 易混辨析</div>
              <div className="method-text mt-1">{word.compare}</div>
            </div>
          )}
          {word.examTip && (
            <div className="card card-soft">
              <div className="card-title"><Target size={16} /> 考点提示</div>
              <div className="method-text mt-1">{word.examTip}</div>
            </div>
          )}

          {progress && (
            <div className="card">
              <div className="row between">
                <div className="card-title"><Brain size={17} /> 你的记忆状态</div>
                <span className="small muted">下次复习：{dueLabel}</span>
              </div>
              <div className="mem-stat-grid mt-2">
                <div><b>{Math.round(progress.retrievability * 100)}%</b><span>当前保持率</span></div>
                <div><b>{progress.stability} 天</b><span>稳定性 S</span></div>
                <div><b>{progress.difficulty}</b><span>难度 D</span></div>
                <div><b>{progress.reps}</b><span>复习次数</span></div>
              </div>
              <div className="mt-2"><Bar value={progress.retrievability} height={8} color={progress.retrievability < 0.7 ? 'var(--red)' : progress.retrievability < 0.9 ? 'var(--amber)' : 'var(--green)'} /></div>
              {preview && (
                <div className="preview-row mt-3">
                  <div><b>忘记</b><span>{preview[1].label}后</span></div>
                  <div><b>模糊</b><span>{preview[2].label}后</span></div>
                  <div><b>认识</b><span>{preview[3].label}后</span></div>
                  <div><b>秒懂</b><span>{preview[4].label}后</span></div>
                </div>
              )}
              <div className="tiny muted mt-2">如果现在评分：1 忘记 / 2 模糊 / 3 认识 / 4 秒懂；系统会按遗忘曲线重新安排下次复习。</div>
            </div>
          )}
        </div>
      </div>
      <AiExplainModal open={aiOpen} onClose={() => setAiOpen(false)} title={`AI 助记 · ${word.w}`} intro="AI 会结合词根词缀、联想钩子、高考搭配与易混词，给这个词换一个更好记的角度；联想部分会明确标注，避免把假词源当真。" body={aiOpen ? { kind: 'word', word: word.w } : null} />
    </div>
  );
}
