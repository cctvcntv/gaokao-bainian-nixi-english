import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, RefreshCw, Eye, EyeOff, Clock3, Trophy, Sparkles, ArrowRight, RotateCcw, Gamepad2, CheckCircle2, Info, Loader2,
  Maximize2, Minimize2, Volume2, VolumeX, Music, Star, Download, Play,
} from 'lucide-react';
import { apiGet, apiPost, refreshShell, fmtClock } from '../api';
import { audio } from '../audio';
import { Loading, Badge, useToast, Ring } from '../components/ui';
import { ensurePack, resetGameMistakes, drainGameMistakes, type GameWord, type GameResult } from '../games/shared';
import GameCover, { GAME_BGM, GAME_CATEGORY } from '../games/art';
import TetrisGame from '../games/TetrisGame';
import SokobanGame from '../games/SokobanGame';
import RaidenGame from '../games/RaidenGame';
import Match3Game from '../games/Match3Game';
import Iq250Game from '../games/Iq250Game';
import WatermelonGame from '../games/WatermelonGame';
import GooseGame from '../games/GooseGame';
import FarmGame from '../games/FarmGame';
import JetGame from '../games/JetGame';
import DashGame from '../games/DashGame';
import ClashGame from '../games/ClashGame';
import KeepGame from '../games/KeepGame';

const GAME_COMPONENTS: Record<string, any> = {
  tetris: TetrisGame, sokoban: SokobanGame, raiden: RaidenGame, match3: Match3Game,
  iq250: Iq250Game, watermelon: WatermelonGame, goose: GooseGame, farm: FarmGame,
  jet: JetGame, dash: DashGame, clash: ClashGame, keep: KeepGame,
};
const GAME_EMOJI: Record<string, string> = {
  tetris: '🧩', sokoban: '📦', raiden: '⚡', match3: '💎', iq250: '🧠', watermelon: '🍉', goose: '🪿', farm: '🌱',
  jet: '🚀', dash: '🏎️', clash: '🥊', keep: '🏰',
};

/** 根据得分与正确率计算 1–3 星 */
function starsOf(r: { score: number; correct: number; total: number }): number {
  const acc = r.total > 0 ? r.correct / r.total : 0;
  if (r.score >= 800 || (acc >= 0.8 && r.score >= 300)) return 3;
  if (acc >= 0.6 || r.score >= 150) return 2;
  return 1;
}

/** 生成并下载本局战绩卡（本地 Canvas 绘制，无外部依赖） */
function downloadShareCard(meta: any, result: any, practiced: any[]) {
  try {
    const c = document.createElement('canvas'); c.width = 720; c.height = 960;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, 720, 960);
    grad.addColorStop(0, '#0b1a44'); grad.addColorStop(0.55, '#211a5e'); grad.addColorStop(1, '#3b1d5e');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 720, 960);
    // 装饰光斑
    const glow = (x: number, y: number, r: number, color: string) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    glow(620, 120, 240, 'rgba(56,189,248,.28)'); glow(90, 820, 260, 'rgba(244,114,182,.22)');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(224,242,254,.82)'; ctx.font = '600 24px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText('百日逆袭 · 高考英语 · 单词游乐场', 360, 78);
    ctx.fillStyle = '#fff'; ctx.font = '800 64px Georgia, "Microsoft YaHei", serif';
    ctx.fillText(`${GAME_EMOJI[meta.id] || '🎮'} ${meta.title}`, 360, 176);
    ctx.fillStyle = 'rgba(253,230,138,.95)'; ctx.font = '600 26px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(`本局战绩 · ${new Date().toLocaleDateString('zh-CN')}`, 360, 224);
    // 星星
    const n = result.stars || 1;
    for (let i = 0; i < 3; i += 1) {
      ctx.font = '64px "Segoe UI Symbol", sans-serif'; ctx.fillStyle = i < n ? '#fde047' : 'rgba(255,255,255,.22)';
      ctx.fillText('★', 360 + (i - 1) * 86, 330);
    }
    // 得分
    ctx.fillStyle = '#fde68a'; ctx.font = '800 128px Georgia, serif'; ctx.fillText(String(Math.round(result.score || 0)), 360, 488);
    ctx.fillStyle = 'rgba(224,242,254,.85)'; ctx.font = '600 30px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(`得分 · 答对 ${result.correct}/${result.total} · 用时 ${fmtClock(Math.round((result.durationMs || 0) / 1000))}`, 360, 548);
    // 词卡
    const words = practiced.slice(0, 12);
    ctx.font = '600 24px "Segoe UI", "Microsoft YaHei", sans-serif';
    let cx = 360; let cy = 620;
    ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.strokeStyle = 'rgba(147,197,253,.35)'; ctx.lineWidth = 2;
    for (const w of words) {
      const text = `${w.w}`; const tw = ctx.measureText(text).width + 36;
      if (cx + tw / 2 > 670) { cx = 360; cy += 56; }
      if (cy > 760) break;
      ctx.beginPath(); ctx.roundRect(cx - tw / 2, cy - 32, tw, 46, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.fillText(text, cx, cy);
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      cx += tw + 12;
    }
    ctx.fillStyle = 'rgba(224,242,254,.78)'; ctx.font = '500 24px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(`今日游戏 XP ${result.todayGameXp ?? '—'}/${result.dailyXpCap ?? 60} · 游戏只做复现，不改写记忆曲线`, 360, 846);
    ctx.fillStyle = 'rgba(191,219,254,.55)'; ctx.font = '500 20px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText('每天 3 分钟，让单词再出现一次。', 360, 898);
    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = `百日逆袭-${meta.title}-战绩.png`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    }, 'image/png');
  } catch { /* 忽略导出失败 */ }
}

export default function GamePlayPage() {
  const { gameId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [meta, setMeta] = useState<any>(null);
  const [pack, setPack] = useState<GameWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [showZh, setShowZh] = useState(false);
  const [started, setStarted] = useState(false);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [packFetching, setPackFetching] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const [au, setAu] = useState(audio.getState());
  const finishLock = useRef(false);
  const fsRef = useRef<HTMLDivElement>(null);

  useEffect(() => audio.subscribe(setAu), []);

  const loadPack = useCallback(async (resetResult = true) => {
    setPackFetching(true);
    try {
      const d = await apiGet('/api/games/wordpack?count=14');
      setPack(ensurePack(d.words || [], 8));
      if (resetResult) { finishLock.current = false; setResult(null); }
      resetGameMistakes();
      setRoundKey((k) => k + 1);
      audio.unlock(); audio.sfx('flip');
    } catch (e: any) { toast(e.message || '词包加载失败'); } finally { setPackFetching(false); }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setErr(''); setStarted(false); setResult(null); setPseudoFs(false);
    Promise.all([apiGet('/api/games'), apiGet('/api/games/wordpack?count=14')]).then(([overview, wp]) => {
      if (cancelled) return;
      const m = overview.games.find((g: any) => g.id === gameId);
      if (!m) { setErr('游戏不存在'); return; }
      setMeta(m); setPack(ensurePack(wp.words || [], 8));
      resetGameMistakes();
      finishLock.current = false; setRoundKey((k) => k + 1);
    }).catch((e) => { if (!cancelled) setErr(e.message); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [gameId]);

  /* 全屏状态同步与离开清理 */
  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement && document.fullscreenElement === fsRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => { document.removeEventListener('fullscreenchange', onFs); audio.setBgm('none'); };
  }, []);

  useEffect(() => {
    if (!pseudoFs) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPseudoFs(false); };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow; };
  }, [pseudoFs]);

  const full = isFs || pseudoFs;
  const toggleFs = async () => {
    audio.sfx('click');
    if (pseudoFs) { setPseudoFs(false); return; }
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    const el = fsRef.current;
    if (el && el.requestFullscreen) {
      try { await el.requestFullscreen(); return; } catch { /* iOS Safari 等降级为伪全屏 */ }
    }
    setPseudoFs(true);
  };

  const beginGame = () => {
    audio.unlock(); audio.sfx('start');
    audio.setBgm(GAME_BGM[meta.id] || 'arcade');
    finishLock.current = false; setResult(null); resetGameMistakes();
    setStarted(true); setRoundKey((k) => k + 1);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };

  const handleFinish = useCallback(async (r: GameResult) => {
    if (finishLock.current) return;
    finishLock.current = true;
    setSubmitting(true);
    const wrongWords = [...new Set([...(r.wrongWords || []), ...drainGameMistakes()])];
    const payload = { ...r, wrongWords };
    const stars = starsOf(r);
    try {
      const res = await apiPost('/api/games/result', { gameId, ...payload });
      setResult({ ...payload, stars, xpEarned: res.xpEarned, todayGameXp: res.todayGameXp, dailyXpCap: res.dailyXpCap, capReached: res.dailyCapReached });
      audio.sfx(stars >= 2 ? 'win' : 'lose');
      if (stars >= 2) window.dispatchEvent(new CustomEvent('pet:cheer'));
      refreshShell();
    } catch (e: any) {
      setResult({ ...payload, stars, xpEarned: 0, error: e.message || '成绩记录失败' });
      toast(e.message || '成绩记录失败，本局仍可查看');
    } finally { setSubmitting(false); }
  }, [gameId, toast]);

  const replay = () => {
    finishLock.current = false; setResult(null); resetGameMistakes(); setRoundKey((k) => k + 1);
    audio.unlock(); audio.sfx('start'); audio.setBgm(GAME_BGM[meta?.id] || 'arcade');
  };
  const changeWords = async () => { await loadPack(true); };

  const practiced = useMemo(() => {
    const packMap = new Map(pack.map((w) => [w.id, w]));
    return (result?.words || []).map((id: string) => packMap.get(id) || { id, w: id, zh: '', zhShort: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, pack]);
  const wrongSet = useMemo(() => new Set<string>((result?.wrongWords || []).map((x: string) => String(x).toLowerCase())), [result]);

  if (loading) return <div className="card"><Loading text="正在装载游戏与词包…" /></div>;
  if (err || !meta) return <div className="card">加载失败：{err || '游戏不存在'} <button className="btn btn-soft btn-sm" onClick={() => nav('/relax')}>返回单词游乐场</button></div>;

  const Game = GAME_COMPONENTS[meta.id];
  const emoji = GAME_EMOJI[meta.id] || '🎮';

  const audioTools = (
    <div className="gp-audio-tools">
      <button className={`gp-icon-btn ${au.music ? 'on' : ''}`} onClick={() => { audio.unlock(); audio.toggleMusic(); }} title={au.music ? '关闭背景音乐' : '开启背景音乐'} aria-label="背景音乐开关">
        {au.music ? <Music size={15} /> : <VolumeX size={15} />}
      </button>
      <button className={`gp-icon-btn ${au.sfx ? 'on' : ''}`} onClick={() => { audio.unlock(); audio.toggleSfx(); }} title={au.sfx ? '关闭音效' : '开启音效'} aria-label="音效开关">
        {au.sfx ? <Volume2 size={15} /> : <VolumeX size={15} />}
      </button>
    </div>
  );

  return (
    <div className="game-play-page">
      <div className="row between wrap" style={{ marginBottom: 12 }}>
        <button className="link-btn" onClick={() => { audio.sfx('click'); nav('/relax'); }}><ArrowLeft size={15} /> 返回单词游乐场</button>
        <div className="row" style={{ gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
          {audioTools}
          <Badge tone="violet">{GAME_CATEGORY[meta.id] || meta.skill}</Badge>
          <Badge><Clock3 size={12} /> 约 {meta.minutes} 分钟</Badge>
          {meta.best !== null && <Badge tone="amber"><Trophy size={12} /> 历史最佳 {meta.best}</Badge>}
        </div>
      </div>

      {!started ? (
        <div className="gp-intro">
          <div className="gp-intro-cover"><GameCover id={meta.id} /></div>
          <div className="gp-intro-main">
            <Badge tone="coral"><Gamepad2 size={12} /> {GAME_CATEGORY[meta.id] || '单词游乐场'}</Badge>
            <div className="gp-intro-title">{emoji} {meta.title} <span>· {meta.subtitle}</span></div>
            <div className="gp-intro-desc">{meta.desc}</div>
            <div className="gp-intro-how"><b>怎么玩：</b>{meta.how}</div>
            <div className="gp-intro-pack">
              <span className="game-pack-label"><Sparkles size={13} /> 本局词包</span>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {pack.map((w) => (
                  <span key={w.id} className={`game-word-chip ${w.source === 'due' ? 'due' : w.source === 'new' ? 'new' : ''}`}>
                    <b>{w.w}</b>{showZh && <i>{w.zhShort}</i>}
                  </span>
                ))}
              </div>
              <div className="row between wrap" style={{ marginTop: 8, gap: 8 }}>
                <span className="tiny muted">词包按「到期词 → 巩固中 → 未学精讲词 → 优先词库」自动抽取；游戏只做复现强化，不改写记忆曲线。</span>
                <button className="btn btn-ghost btn-sm" onClick={() => setShowZh((v) => !v)}>{showZh ? <EyeOff size={14} /> : <Eye size={14} />} {showZh ? '隐藏释义' : '显示释义'}</button>
              </div>
            </div>
            <div className="gp-intro-actions">
              <button className="btn btn-primary gp-start-btn" onClick={beginGame}><Play size={17} /> 开始游戏</button>
              <button className="btn btn-soft" onClick={() => loadPack()} disabled={packFetching}><RefreshCw size={15} className={packFetching ? 'spin' : ''} /> 换一批词</button>
              {meta.best !== null && <span className="tiny muted">历史最佳 {meta.best} 分</span>}
            </div>
            <div className="gp-intro-note"><Info size={12} /> 开始后会播放原创 8-bit 音乐与音效，右上角可随时静音；进入游戏后支持一键全屏。</div>
          </div>
        </div>
      ) : (
        <>
          <div className="game-head">
            <div>
              <div className="game-title">{emoji} {meta.title} <span>· {meta.subtitle}</span></div>
              <div className="game-how"><b>操作：</b>{meta.how}</div>
            </div>
            <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
              <button className="btn btn-soft btn-sm" onClick={toggleFs}>{full ? <Minimize2 size={14} /> : <Maximize2 size={14} />} {full ? '退出全屏' : '全屏游戏'}</button>
              <button className="btn btn-ghost btn-sm" onClick={changeWords} disabled={packFetching || submitting}>
                <RefreshCw size={14} className={packFetching ? 'spin' : ''} /> {packFetching ? '换词中…' : '换一批词'}
              </button>
            </div>
          </div>

          <div ref={fsRef} className={`gp-fs-shell ${full ? 'is-fs' : ''} ${pseudoFs ? 'is-pseudo' : ''}`}>
            {full && (
              <div className="gp-fs-bar">
                <div className="gp-fs-title">{emoji} {meta.title} <small>· {meta.subtitle}</small></div>
                <div className="gp-fs-tools">
                  {audioTools}
                  <button className="btn btn-ghost btn-sm" onClick={() => { audio.sfx('click'); setStarted(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); setPseudoFs(false); }}>重新开始</button>
                  <button className="btn btn-primary btn-sm" onClick={toggleFs}><Minimize2 size={14} /> 退出全屏</button>
                </div>
              </div>
            )}

            {!full && (
              <div className="game-pack">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                    <span className="game-pack-label"><Sparkles size={13} /> 本局词包</span>
                    {pack.map((w) => (
                      <span key={w.id} className={`game-word-chip ${w.source === 'due' ? 'due' : w.source === 'new' ? 'new' : ''}`} title={w.source === 'due' ? '来自到期复习词' : w.source === 'new' ? '来自未学新词' : '来自巩固/优先词'}>
                        <b>{w.w}</b>{showZh && <i>{w.zhShort}</i>}
                      </span>
                    ))}
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => setShowZh((v) => !v)}>{showZh ? <EyeOff size={14} /> : <Eye size={14} />} {showZh ? '隐藏释义' : '显示释义'}</button>
                </div>
              </div>
            )}

            <div className="game-stage">
              {Game ? <Game key={roundKey} pack={pack} onFinish={handleFinish} /> : <div className="card">该游戏暂不可用</div>}
            </div>
          </div>

          {submitting && !result && <div className="game-saving"><Loader2 size={16} className="spin" /> 正在记录本局成绩…</div>}
        </>
      )}

      {result && (
        <div className="game-result-mask">
          {result.stars === 3 && (
            <div className="gr-celebrate" aria-hidden="true">
              {Array.from({ length: 18 }).map((_, i) => (
                <i key={i} className={`gr-cf c${i % 6}`} style={{ left: `${(i * 53 + 7) % 96}%`, animationDelay: `${(i % 6) * 0.18}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
              ))}
            </div>
          )}
          <div className="game-result-card">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Badge tone="coral"><Gamepad2 size={12} /> {meta.title}</Badge>
              <Badge tone="green"><CheckCircle2 size={12} /> 本局结算</Badge>
            </div>
            <div className="gr-stars" aria-label={`本局评级 ${result.stars || 1} 星`}>
              {[1, 2, 3].map((i) => (
                <Star key={i} size={34} className={`gr-star ${i <= (result.stars || 1) ? 'on' : ''} d${i}`} fill={i <= (result.stars || 1) ? '#fbbf24' : 'none'} />
              ))}
            </div>
            {result.stars === 3 && <div className="gr-perfect">✨ 完美通关 · 三星评价</div>}
            <div className="gr-score-row">
              <div>
                <div className="gr-score-label">本局得分</div>
                <div className="gr-score">{Math.round(result.score || 0)}</div>
                <div className="small muted">答对 {result.correct}/{result.total}{result.total === 0 ? '（本局未触发检测题）' : ''} · 用时 {fmtClock(Math.round((result.durationMs || 0) / 1000))}</div>
              </div>
              <Ring value={result.total ? result.correct / result.total : 1} size={104} stroke={9} color="#ffb703" track="#eee7da">
                <div><div className="ring-num" style={{ fontSize: 26 }}>{result.total ? `${Math.round((result.correct / result.total) * 100)}%` : '—'}</div><div className="ring-cap">正确率</div></div>
              </Ring>
            </div>

            {practiced.length > 0 && (
              <div className="gr-words">
                <div className="tiny muted strong" style={{ marginBottom: 6 }}>本局遇到并处理的词</div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {practiced.map((w: any) => <span key={w.id} className={`gr-word-chip ${wrongSet.has(String(w.id).toLowerCase()) ? 'wrong' : ''}`}><b>{w.w}</b>{w.zhShort && <i>{w.zhShort}</i>}</span>)}
                </div>
                {result.wrongWords?.length > 0 && (
                  <div className="tiny" style={{ marginTop: 8, color: '#c2410c' }}>本局答错的 {result.wrongWords.length} 个词已记入「游戏错词本」，可在单词游乐场首页随时复看或朗读。</div>
                )}
              </div>
            )}

            <div className="gr-xp">
              <Sparkles size={16} />
              <span>
                {result.error ? `本局成绩未能同步：${result.error}`
                  : result.xpEarned > 0 ? `获得 +${result.xpEarned} XP（今日游戏 XP ${result.todayGameXp}/${result.dailyXpCap}）`
                    : `今日游戏 XP 已达 ${result.dailyXpCap || 60} 上限，本局不计 XP；仍可继续玩，但别让游戏挤占复习。`}
              </span>
            </div>

            <div className="gr-actions">
              <button className="btn btn-primary" onClick={replay}><RotateCcw size={15} /> 再来一局（同词包）</button>
              <button className="btn btn-soft" onClick={changeWords} disabled={packFetching}><RefreshCw size={15} className={packFetching ? 'spin' : ''} /> 换词再来</button>
              <button className="btn btn-soft" onClick={() => downloadShareCard(meta, result, practiced)}><Download size={15} /> 保存战绩卡</button>
              <button className="btn btn-ghost" onClick={() => nav('/relax')}>换个游戏</button>
              <button className="btn btn-ghost" onClick={() => nav('/study?mode=review')}>回去复习 <ArrowRight size={14} /></button>
            </div>
            <div className="tiny muted" style={{ marginTop: 10, lineHeight: 1.65 }}><Info size={12} style={{ verticalAlign: -2 }} /> 游戏只做词义/拼写的额外复现，不改变记忆曲线的 D、S 与到期时间；想真正掌握这些词，记得回到到期复习队列。</div>
          </div>
        </div>
      )}
    </div>
  );
}
