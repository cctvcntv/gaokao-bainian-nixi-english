import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gamepad2, Play, Clock3, Trophy, Sparkles, ArrowRight, Brain, Package, Rocket, Gem, LayoutGrid, Circle, Bird, Sprout, Info, Gamepad, History, Plane, Zap, Swords, Shield,
} from 'lucide-react';
import { apiGet } from '../api';
import { Loading, PageHead, Badge, Bar } from '../components/ui';

const ICONS: Record<string, any> = { blocks: LayoutGrid, package: Package, rocket: Rocket, gem: Gem, brain: Brain, circle: Circle, bird: Bird, sprout: Sprout, plane: Plane, zap: Zap, swords: Swords, shield: Shield };

export default function RelaxPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { apiGet('/api/games').then(setData).catch((e) => setErr(e.message)); }, []);

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在摆放游戏机与单词卡…" /></div>;

  const { games, totals, recent } = data;
  const xpRatio = totals.dailyXpCap ? Math.min(1, totals.todayGameXp / totals.dailyXpCap) : 0;

  return (
    <div className="relax-page">
      <PageHead
        title="放松一下"
        sub="12 款完整可玩的单词益智游戏：经典益智 + 游戏大厅同款（词海战机 / 单词疾跑 / 拼词拳王 / 单词堡垒），每局 3–6 分钟，词包自动取自你当前最该复习 / 最该学的词。"
        actions={<button className="btn btn-primary" onClick={() => nav('/study?mode=mixed')}><Sparkles size={15} /> 学累了？先玩一局</button>}
      />

      <div className="relax-hero">
        <div className="hero-bgword" style={{ right: 16, top: -10, fontSize: 132 }}>PLAY</div>
        <div className="relax-hero-left">
          <Badge tone="coral"><Gamepad2 size={12} /> 单词游乐场</Badge>
          <div className="relax-title">学累了，就换个方式<br />让单词再出现一次。</div>
          <div className="relax-desc">俄罗斯方块、推箱子、雷电 2000、消消乐、英文脑筋急转弯、合成大西瓜、抓大鹅、我的农场，再加词海战机、单词疾跑、拼词拳王、单词堡垒——听音、拼写、格挡、守城，在游戏大厅同款玩法里反复辨认词形与词义。</div>
          <div className="hero-pills">
            <span className="hero-pill"><Sparkles size={13} /> 词包来自到期词 / 新词</span>
            <span className="hero-pill"><Clock3 size={13} /> 每局 3–6 分钟</span>
            <span className="hero-pill"><Trophy size={13} /> 每日游戏 XP 上限 {totals.dailyXpCap}</span>
          </div>
        </div>
        <div className="relax-hero-art">
          <div className="rha-tile rha-1">Aa</div>
          <div className="rha-tile rha-2">词</div>
          <div className="rha-tile rha-3">拼</div>
          <div className="rha-tile rha-4">抓</div>
        </div>
      </div>

      <div className="relax-stats">
        <div className="stat-card">
          <div className="stat-label"><Gamepad2 size={13} /> 今日游戏 XP</div>
          <div className="stat-value">{totals.todayGameXp}<small>/ {totals.dailyXpCap}</small></div>
          <div className="mt-1"><Bar value={xpRatio} height={6} color="var(--coral)" /></div>
          <div className="stat-foot">达到上限后仍可玩，只是不再加 XP；游戏不替代间隔复习</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Play size={13} /> 累计游玩</div>
          <div className="stat-value">{totals.plays}<small>局</small></div>
          <div className="stat-foot">每次结算都会记录成绩与练到的词</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Sparkles size={13} /> 游戏里遇见过的词</div>
          <div className="stat-value">{totals.wordsUnique}<small>个</small></div>
          <div className="stat-foot">同一词在多款游戏里复现，更容易形成长期记忆</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Info size={13} /> 游戏与记忆曲线</div>
          <div className="stat-value" style={{ fontSize: 21 }}>只强化，不改写</div>
          <div className="stat-foot">游戏成绩不计入遗忘曲线的 S / D，避免“刷游戏”虚高掌握度</div>
        </div>
      </div>

      <div className="game-grid mt-4">
        {games.map((g: any, i: number) => {
          const Icon = ICONS[g.icon] || Gamepad;
          return (
            <button key={g.id} className={`game-card tone-${g.tone}`} onClick={() => nav(`/relax/${g.id}`)}>
              <div className="game-card-art">
                <span className="gca-no">{String(i + 1).padStart(2, '0')}</span>
                <span className="gca-icon"><Icon size={34} /></span>
                <span className="gca-word">{g.id === 'tetris' ? 'BLOCKS' : g.id === 'sokoban' ? 'PUSH' : g.id === 'raiden' ? 'STRIKE' : g.id === 'match3' ? 'MATCH' : g.id === 'iq250' ? 'IQ 250' : g.id === 'watermelon' ? 'MERGE' : g.id === 'goose' ? 'CATCH' : 'FARM'}</span>
              </div>
              <div className="game-card-body">
                <div className="row between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <div className="game-card-title">{g.title}</div>
                    <div className="game-card-sub">{g.subtitle}</div>
                  </div>
                  {g.best !== null ? <Badge tone="amber"><Trophy size={11} /> {g.best}</Badge> : <Badge>未玩</Badge>}
                </div>
                <div className="game-card-desc">{g.desc}</div>
                <div className="game-card-meta">
                  <span><Clock3 size={12} /> 约 {g.minutes} 分钟</span>
                  <span>{g.plays} 次游玩</span>
                  <span>{g.skill}</span>
                </div>
                <div className="game-card-foot">
                  <span className="game-play-btn">开始游戏 <ArrowRight size={14} /></span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="card-title"><History size={17} /> 最近游戏记录</div>
          {recent.length === 0 ? <div className="small muted mt-2">还没有游戏记录。选一款看起来最顺眼的开始，第一局只要 3 分钟。</div> : (
            <div className="history-list mt-2">
              {recent.map((r: any) => (
                <div key={r.id} className="history-row" onClick={() => nav(`/relax/${r.gameId}`)}>
                  <div className="grow"><b>{r.title}</b><span>{new Date(r.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · 词义 {r.correct}/{r.total}</span></div>
                  <div style={{ width: 86 }}><Bar value={r.total ? r.correct / r.total : 0} height={5} color={r.total && r.correct / r.total >= 0.7 ? 'var(--green)' : 'var(--amber)'} /></div>
                  <b>{r.score}</b>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card card-soft">
          <div className="card-title"><Info size={17} /> 怎样玩才不白玩</div>
          <div className="relax-tips">
            <div><b>开局先扫一眼词包</b><span>先看英文猜一遍意思，再点“显示释义”核对；猜错的那个词，就是今天最该回词库看的。</span></div>
            <div><b>别跳过词义弹窗</b><span>答错时多停两秒，把正确释义和画面在脑中过一遍；答对比乱点更有价值。</span></div>
            <div><b>玩完回词库清到期</b><span>游戏只做额外复现，不改变记忆曲线。真正让词“留下来”的，仍是按到期复习。</span></div>
            <div><b>每天 1–2 局就够</b><span>把它当作学习间隙的休息，而不是新的任务；游戏 XP 每日最多计 {totals.dailyXpCap}。</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
