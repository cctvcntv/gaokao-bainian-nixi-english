import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gamepad2, Play, Clock3, Trophy, Sparkles, ArrowRight, Info, History, Shuffle, Music, Volume2, VolumeX, Lock, Star, CheckCircle2, Flame, Medal,
  BookMarked, ListOrdered, Trash2, Crown,
} from 'lucide-react';
import { apiGet, apiPost, speakText } from '../api';
import { audio } from '../audio';
import { Loading, PageHead, Badge, Bar, useToast } from '../components/ui';
import { PetAvatar } from '../components/PetDock';
import GameCover, { GAME_CATEGORY } from '../games/art';

const CATS = ['全部', '经典益智', '听音竞技', '拼写对战', '动作闯关', '收集经营'];
const EMOJI: Record<string, string> = { tetris: '🧩', sokoban: '📦', raiden: '⚡', match3: '💎', iq250: '🧠', watermelon: '🍉', goose: '🪿', farm: '🌱', jet: '🚀', dash: '🏎️', clash: '🥊', keep: '🏰' };

interface Challenge { id: string; emoji: string; title: string; sub: string; done: number; goal: number }

export default function RelaxPage() {
  const nav = useNavigate();
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState('');
  const [cat, setCat] = useState('全部');
  const [au, setAu] = useState(audio.getState());
  const [clearing, setClearing] = useState(false);
  const toast = useToast();

  useEffect(() => {
    apiGet('/api/games').then(setData).catch((e) => setErr(e.message));
    audio.setBgm('lobby');
    const unsub = audio.subscribe(setAu);
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); unsub(); audio.setBgm('none'); };
  }, []);

  const games = data?.games || [];
  const totals = data?.totals || { todayGameXp: 0, dailyXpCap: 60, plays: 0, wordsUnique: 0, todayPlays: 0, todayCorrect: 0, todayGames: 0 };
  const recent = data?.recent || [];
  const mistakes = data?.mistakes || [];
  const weeklyBoard = data?.weeklyBoard || [];
  const myWeek = data?.myWeek || null;

  const challenges: Challenge[] = useMemo(() => [
    { id: 'plays', emoji: '🎮', title: '今日玩满 3 局', sub: '学累了就玩一局，3 分钟换个脑子', done: Math.min(3, totals.todayPlays || 0), goal: 3 },
    { id: 'correct', emoji: '🎯', title: '今日答对 10 个单词', sub: '听音、词义、拼写都算', done: Math.min(10, totals.todayCorrect || 0), goal: 10 },
    { id: 'games', emoji: '🎡', title: '今日体验 2 款不同游戏', sub: '换一种玩法，单词换个方式出现', done: Math.min(2, totals.todayGames || 0), goal: 2 },
  ], [totals.todayPlays, totals.todayCorrect, totals.todayGames]);

  const badges = useMemo(() => {
    const played = games.filter((g: any) => g.plays > 0).length;
    const bestMax = Math.max(0, ...games.map((g: any) => Number(g.best) || 0));
    const accBest = Math.max(0, ...games.map((g: any) => (g.total > 0 ? g.correct / g.total : 0)));
    const allToday = challenges.every((c) => c.done >= c.goal);
    const bestOf = (id: string) => Number(games.find((g: any) => g.id === id)?.best) || 0;
    return [
      { id: 'first', emoji: '🌟', name: '初来乍到', desc: '完成第一局游戏', ok: (totals.plays || 0) >= 1 },
      { id: 'collector', emoji: '🎠', name: '游乐场常客', desc: '玩过 6 款不同游戏', ok: played >= 6 },
      { id: 'all', emoji: '🏆', name: '全能玩家', desc: '12 款游戏全部体验过', ok: played >= 12 },
      { id: 'score', emoji: '💯', name: '千分达人', desc: '任意游戏单局达到 1000 分', ok: bestMax >= 1000 },
      { id: 'aim', emoji: '🎯', name: '神射手', desc: '任意游戏最佳正确率 ≥ 80%', ok: accBest >= 0.8 && played > 0 },
      { id: 'daily', emoji: '📅', name: '今日全勤', desc: '完成全部今日挑战', ok: allToday && (totals.todayPlays || 0) > 0 },
      { id: 'jet', emoji: '🛸', name: '母舰猎手', desc: '词海战机单局最佳 ≥ 1800 分', ok: bestOf('jet') >= 1800 },
      { id: 'keep', emoji: '🏰', name: '炮塔大师', desc: '单词堡垒单局最佳 ≥ 1200 分', ok: bestOf('keep') >= 1200 },
      { id: 'dash', emoji: '🏎️', name: '疾跑车神', desc: '单词疾跑单局最佳 ≥ 1200 分', ok: bestOf('dash') >= 1200 },
      { id: 'clash', emoji: '🥊', name: '拳王克星', desc: '拼词拳王单局最佳 ≥ 900 分', ok: bestOf('clash') >= 900 },
    ];
  }, [games, totals, challenges]);
  const badgeCount = badges.filter((b) => b.ok).length;

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!data) return <div className="card"><Loading text="正在摆放游戏机与单词卡…" /></div>;

  const xpRatio = totals.dailyXpCap ? Math.min(1, totals.todayGameXp / totals.dailyXpCap) : 0;
  const shown = cat === '全部' ? games : games.filter((g: any) => (GAME_CATEGORY[g.id] || '经典益智') === cat);
  const randomPlay = () => { audio.unlock(); audio.sfx('click'); const pool = shown.length ? shown : games; if (pool.length) nav(`/relax/${pool[Math.floor(Math.random() * pool.length)].id}`); };
  const openGame = (id: string) => { audio.unlock(); audio.sfx('click'); nav(`/relax/${id}`); };
  const clearMistakes = async () => {
    if (clearing) return;
    setClearing(true); audio.sfx('click');
    try {
      await apiPost('/api/games/mistakes/clear');
      setData((d: any) => ({ ...d, mistakes: [] }));
      toast('游戏错词本已清空');
    } catch (e: any) { toast(e.message || '清空失败'); } finally { setClearing(false); }
  };

  return (
    <div className="relax-page">
      <PageHead
        title="单词游乐场"
        sub="12 款原创单词小游戏：经典益智 + 听音竞技 + 拼写对战 + 城堡守城。每局 3–6 分钟，词包自动取自你当前最该复习 / 最该学的词；支持全屏与原创 8-bit 音乐。"
        actions={<button className="btn btn-primary" onClick={randomPlay}><Shuffle size={15} /> 随机来一局</button>}
      />

      <div className="relax-hero">
        <div className="hero-bgword" style={{ right: 16, top: -10, fontSize: 132 }}>PLAY</div>
        <div className="relax-hero-left">
          <Badge tone="coral"><Gamepad2 size={12} /> 单词游乐场 · Word Arcade</Badge>
          <div className="relax-title">学累了，就换个方式<br />让单词再出现一次。</div>
          <div className="relax-desc">跟着小E 走进单词游乐场：听音击落敌机、换道冲过单词门、格挡拳王的出拳再把他拼回去、守住城堡轰掉小怪——还有方块、推箱子、三消、合成大西瓜和农场等你来收菜。</div>
          <div className="hero-pills">
            <span className="hero-pill"><Sparkles size={13} /> 词包来自到期词 / 新词</span>
            <span className="hero-pill"><Clock3 size={13} /> 每局 3–6 分钟</span>
            <span className="hero-pill"><Trophy size={13} /> 每日游戏 XP 上限 {totals.dailyXpCap}</span>
            <span className="hero-pill"><Medal size={13} /> 已解锁 {badgeCount}/{badges.length} 枚徽章</span>
          </div>
          <div className="hero-btns">
            <button className="btn btn-primary" onClick={randomPlay}><Shuffle size={15} /> 随机开玩</button>
            <button className="btn btn-ghost" onClick={() => nav('/study?mode=mixed')}><Sparkles size={15} /> 去背词收心</button>
          </div>
        </div>
        <div className="relax-hero-art">
          <div className="rha-pet"><PetAvatar stage={1} mood="happy" size={112} animate /></div>
          <div className="rha-tile rha-1">Aa</div>
          <div className="rha-tile rha-2">词</div>
          <div className="rha-tile rha-3">拼</div>
          <div className="rha-tile rha-4">抓</div>
          <div className="rha-bubble">今天想玩哪一款？<br />我陪你把单词玩明白～</div>
        </div>
      </div>

      <div className="relax-audio-row">
        <div className="relax-audio-tools">
          <button className={`ra-btn ${au.music ? 'on' : ''}`} onClick={() => { audio.unlock(); audio.toggleMusic(); }}>
            {au.music ? <Music size={14} /> : <VolumeX size={14} />} 8-bit 音乐 {au.music ? '开' : '关'}
          </button>
          <button className={`ra-btn ${au.sfx ? 'on' : ''}`} onClick={() => { audio.unlock(); audio.toggleSfx(); }}>
            {au.sfx ? <Volume2 size={14} /> : <VolumeX size={14} />} 音效 {au.sfx ? '开' : '关'}
          </button>
          <span className="tiny muted">点击任意按钮后开始播放原创 8-bit 轻快循环；设置会记住你的选择。</span>
        </div>
      </div>

      <div className="relax-challenge">
        <div className="rc-head">
          <div className="rc-title"><Flame size={17} /> 今日挑战 <small>每天 3 个小目标，给玩加一点“完成感”</small></div>
          <Badge tone="amber">游戏 XP {totals.todayGameXp}/{totals.dailyXpCap}</Badge>
        </div>
        <div className="rc-grid">
          {challenges.map((c) => {
            const done = c.done >= c.goal;
            return (
              <div key={c.id} className={`rc-card ${done ? 'done' : ''}`}>
                <span className="rc-emoji">{done ? '✅' : c.emoji}</span>
                <div className="rc-body">
                  <div className="rc-name">{c.title}</div>
                  <div className="rc-sub">{c.sub}</div>
                  <div className="rc-progress"><Bar value={c.done / c.goal} height={6} color={done ? 'var(--green)' : 'var(--amber)'} /><span>{c.done}/{c.goal}</span></div>
                </div>
                {done && <span className="rc-done-tag"><CheckCircle2 size={13} /> 完成</span>}
              </div>
            );
          })}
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
          <div className="stat-foot">每次结算都会记录成绩、星级与练到的词</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Sparkles size={13} /> 游戏里遇见过的词</div>
          <div className="stat-value">{totals.wordsUnique}<small>个</small></div>
          <div className="stat-foot">同一词在多款游戏里复现，更容易形成长期记忆</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Medal size={13} /> 游乐场徽章</div>
          <div className="stat-value">{badgeCount}<small>/ {badges.length}</small></div>
          <div className="stat-foot">纯成就型收集：无内购、无抽卡、不增加额外 XP</div>
        </div>
      </div>

      <div className="relax-games-head">
        <div className="rgh-title"><Gamepad2 size={18} /> 选择你的游戏 <small>{games.length} 款 · 每款都有专属封面与玩法</small></div>
        <div className="relax-cats" role="tablist" aria-label="游戏分类">
          {CATS.map((c) => (
            <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? 'active' : ''} onClick={() => { audio.sfx('click'); setCat(c); }}>{c}</button>
          ))}
        </div>
      </div>

      <div className="game-grid">
        {shown.map((g: any, i: number) => (
          <button key={g.id} className={`game-card tone-${g.tone}`} onClick={() => openGame(g.id)}>
            <div className="game-card-cover">
              <GameCover id={g.id} />
              <span className="gcc-emoji">{EMOJI[g.id] || '🎮'}</span>
              <span className="gcc-cat">{GAME_CATEGORY[g.id] || '经典益智'}</span>
              {g.plays === 0 && <span className="gcc-new">新</span>}
              {g.best !== null && <span className="gcc-best"><Trophy size={11} /> {g.best}</span>}
              <span className="gcc-no">{String(i + 1).padStart(2, '0')}</span>
            </div>
            <div className="game-card-body">
              <div className="row between" style={{ alignItems: 'flex-start', gap: 6 }}>
                <div>
                  <div className="game-card-title">{g.title}</div>
                  <div className="game-card-sub">{g.subtitle}</div>
                </div>
                {g.plays > 0 ? <Badge tone="amber"><Star size={11} /> {g.plays} 次</Badge> : <Badge>未玩</Badge>}
              </div>
              <div className="game-card-desc">{g.desc}</div>
              <div className="game-card-meta">
                <span><Clock3 size={12} /> 约 {g.minutes} 分钟</span>
                <span>{g.skill}</span>
                {g.plays > 0 && <span>最佳 {g.best}</span>}
              </div>
              <div className="game-card-foot">
                <span className="game-play-btn">开始游戏 <ArrowRight size={14} /></span>
              </div>
            </div>
          </button>
        ))}
      </div>

      <div className="relax-badges card mt-4">
        <div className="card-title"><Medal size={17} /> 游乐场徽章册 <span className="small muted" style={{ fontWeight: 400 }}>· 已解锁 {badgeCount}/{badges.length} 枚</span></div>
        <div className="badge-grid">
          {badges.map((b) => (
            <div key={b.id} className={`badge-item ${b.ok ? 'ok' : ''}`} title={b.desc}>
              <span className="bi-emoji">{b.ok ? b.emoji : <Lock size={18} />}</span>
              <div className="bi-body"><b>{b.name}</b><small>{b.desc}</small></div>
            </div>
          ))}
        </div>
      </div>

      <div className="two-col mt-4 relax-extra">
        <div className="card relax-mistakes">
          <div className="card-title between">
            <span className="row" style={{ gap: 7, alignItems: 'center' }}><BookMarked size={17} /> 游戏错词本 <span className="small muted" style={{ fontWeight: 400 }}>· 各游戏答错的词会自动收集</span></span>
            <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {mistakes.length > 0 && (
                <button className="btn btn-primary btn-sm" onClick={() => { audio.unlock(); audio.sfx('click'); nav('/mistake-drill'); }}><Sparkles size={13} /> 错词特训</button>
              )}
              {mistakes.length > 0 && (
                <button className="btn btn-ghost btn-sm" onClick={clearMistakes} disabled={clearing}><Trash2 size={13} /> {clearing ? '清空中…' : '清空'}</button>
              )}
            </span>
          </div>
          {mistakes.length > 0 && <div className="tiny muted mt-1">答错的词可点「错词特训」集中复看：答对减少错误次数并逐步移出错词本。</div>}
          {mistakes.length === 0 ? (
            <div className="small muted mt-2">还没有错词。玩游戏时听错、认错或拼错的单词会记到这里，按错误次数排序，方便集中复看与朗读。</div>
          ) : (
            <div className="mistake-list mt-2">
              {mistakes.map((m: any) => (
                <div key={m.id} className="mistake-row">
                  <div className="grow">
                    <b>{m.w}</b>
                    <span>{m.phonetic ? `${m.phonetic} ` : ''}{m.zhShort}</span>
                  </div>
                  <Badge tone="coral">错 {m.count} 次</Badge>
                  <button className="icon-btn" title="朗读" aria-label={`朗读 ${m.w}`} onClick={() => { audio.unlock(); speakText(m.w); }}><Volume2 size={15} /></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => { audio.sfx('click'); nav(`/words/${m.id}`); }}>查看</button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card relax-weekly">
          <div className="card-title between">
            <span className="row" style={{ gap: 7, alignItems: 'center' }}><ListOrdered size={17} /> 本周同机榜 <span className="small muted" style={{ fontWeight: 400 }}>· 同一台设备全部账号</span></span>
            {myWeek && <Badge tone="amber"><Crown size={11} /> 我第 {myWeek.rank} 名</Badge>}
          </div>
          {weeklyBoard.length === 0 ? (
            <div className="small muted mt-2">本周还没有人开玩。完成任意一局，就能在这里留下本周的第一份成绩。</div>
          ) : (
            <div className="weekly-list mt-2">
              {weeklyBoard.map((r: any) => (
                <div key={`${r.rank}-${r.name}`} className={`weekly-row ${r.isMe ? 'me' : ''}`}>
                  <span className={`wr-rank r${r.rank}`}>{r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span>
                  <div className="grow"><b>{r.name}{r.isMe ? '（我）' : ''}</b><span>{r.plays} 局 · 答对 {r.correct}/{r.total}</span></div>
                  <b className="wr-score">{Math.round(r.scoreSum)}</b>
                </div>
              ))}
            </div>
          )}
          <div className="tiny muted" style={{ marginTop: 8, lineHeight: 1.6 }}>只统计本周一 00:00 起的游戏得分；同一台设备上的多个账号各自独立记录，用于互相鼓劲，不上传云端。</div>
        </div>
      </div>

      <div className="two-col mt-4">
        <div className="card">
          <div className="card-title"><History size={17} /> 最近游戏记录</div>
          {recent.length === 0 ? <div className="small muted mt-2">还没有游戏记录。点「随机开玩」或挑一款封面最顺眼的开始，第一局只要 3 分钟。</div> : (
            <div className="history-list mt-2">
              {recent.map((r: any) => (
                <div key={r.id} className="history-row" onClick={() => openGame(r.gameId)}>
                  <div className="grow"><b>{EMOJI[r.gameId] || '🎮'} {r.title}</b><span>{new Date(r.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · 答对 {r.correct}/{r.total}</span></div>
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
            <div><b>全屏更沉浸，但别贪杯</b><span>进入游戏点「全屏游戏」，右上角可随时静音；游戏 XP 每日最多计 {totals.dailyXpCap}。</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
