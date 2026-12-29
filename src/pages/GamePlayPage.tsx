import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Eye, EyeOff, Clock3, Trophy, Sparkles, ArrowRight, RotateCcw, Gamepad2, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { apiGet, apiPost, refreshShell, fmtClock } from '../api';
import { Loading, Badge, useToast, Ring } from '../components/ui';
import { ensurePack, type GameWord, type GameResult } from '../games/shared';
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

export default function GamePlayPage() {
  const { gameId } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [meta, setMeta] = useState<any>(null);
  const [pack, setPack] = useState<GameWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [showZh, setShowZh] = useState(false);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [packFetching, setPackFetching] = useState(false);
  const finishLock = useRef(false);

  const loadPack = useCallback(async (resetResult = true) => {
    setPackFetching(true);
    try {
      const d = await apiGet('/api/games/wordpack?count=14');
      setPack(ensurePack(d.words || [], 8));
      if (resetResult) { finishLock.current = false; setResult(null); }
      setRoundKey((k) => k + 1);
    } catch (e: any) { toast(e.message || '词包加载失败'); } finally { setPackFetching(false); }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setErr('');
    Promise.all([apiGet('/api/games'), apiGet('/api/games/wordpack?count=14')]).then(([overview, wp]) => {
      if (cancelled) return;
      const m = overview.games.find((g: any) => g.id === gameId);
      if (!m) { setErr('游戏不存在'); return; }
      setMeta(m); setPack(ensurePack(wp.words || [], 8));
      finishLock.current = false; setResult(null); setRoundKey((k) => k + 1);
    }).catch((e) => { if (!cancelled) setErr(e.message); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [gameId]);

  const handleFinish = useCallback(async (r: GameResult) => {
    if (finishLock.current) return;
    finishLock.current = true;
    setSubmitting(true);
    try {
      const res = await apiPost('/api/games/result', { gameId, ...r });
      setResult({ ...r, xpEarned: res.xpEarned, todayGameXp: res.todayGameXp, dailyXpCap: res.dailyXpCap, capReached: res.dailyCapReached });
      refreshShell();
    } catch (e: any) {
      setResult({ ...r, xpEarned: 0, error: e.message || '成绩记录失败' });
      toast(e.message || '成绩记录失败，本局仍可查看');
    } finally { setSubmitting(false); }
  }, [gameId, toast]);

  const replay = () => { finishLock.current = false; setResult(null); setRoundKey((k) => k + 1); };
  const changeWords = async () => { await loadPack(true); };

  if (loading) return <div className="card"><Loading text="正在装载游戏与词包…" /></div>;
  if (err || !meta) return <div className="card">加载失败：{err || '游戏不存在'} <button className="btn btn-soft btn-sm" onClick={() => nav('/relax')}>返回放松一下</button></div>;

  const Game = GAME_COMPONENTS[meta.id];
  const packMap = new Map(pack.map((w) => [w.id, w]));
  const practiced = (result?.words || []).map((id: string) => packMap.get(id) || { id, w: id, zh: '', zhShort: '' });

  return (
    <div className="game-play-page">
      <div className="row between wrap" style={{ marginBottom: 12 }}>
        <button className="link-btn" onClick={() => nav('/relax')}><ArrowLeft size={15} /> 返回放松一下</button>
        <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
          <Badge tone="violet">{meta.skill}</Badge>
          <Badge><Clock3 size={12} /> 约 {meta.minutes} 分钟</Badge>
          {meta.best !== null && <Badge tone="amber"><Trophy size={12} /> 历史最佳 {meta.best}</Badge>}
        </div>
      </div>

      <div className="game-head">
        <div>
          <div className="game-title">{meta.title} <span>· {meta.subtitle}</span></div>
          <div className="game-desc">{meta.desc}</div>
          <div className="game-how"><b>操作：</b>{meta.how}</div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={changeWords} disabled={packFetching || submitting}>
          <RefreshCw size={14} className={packFetching ? 'spin' : ''} /> {packFetching ? '换词中…' : '换一批词'}
        </button>
      </div>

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
        <div className="tiny muted" style={{ marginTop: 6 }}>词包按「到期词 → 巩固中 → 未学精讲词 → 优先词库」自动抽取；先自己猜一遍意思，再点“显示释义”核对。游戏只做复现强化，不会改动记忆曲线的稳定性与到期时间。</div>
      </div>

      <div className="game-stage">
        {Game ? <Game key={roundKey} pack={pack} onFinish={handleFinish} /> : <div className="card">该游戏暂不可用</div>}
      </div>

      {submitting && !result && <div className="game-saving"><Loader2 size={16} className="spin" /> 正在记录本局成绩…</div>}

      {result && (
        <div className="game-result-mask">
          <div className="game-result-card">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <Badge tone="coral"><Gamepad2 size={12} /> {meta.title}</Badge>
              <Badge tone="green"><CheckCircle2 size={12} /> 本局结算</Badge>
            </div>
            <div className="gr-score-row">
              <div>
                <div className="gr-score-label">本局得分</div>
                <div className="gr-score">{Math.round(result.score || 0)}</div>
                <div className="small muted">答对 {result.correct}/{result.total}{result.total === 0 ? '（本局未触发检测题）' : ''} · 用时 {fmtClock(Math.round((result.durationMs || 0) / 1000))}</div>
              </div>
              <Ring value={result.total ? result.correct / result.total : 1} size={104} stroke={9} color="#ffb703" track="#eee7da">
                <div><div className="ring-num" style={{ fontSize: 26 }}>{result.total ? `${Math.round((result.correct / result.total) * 100)}%` : '—'}</div><div className="ring-cap">词义正确率</div></div>
              </Ring>
            </div>

            {practiced.length > 0 && (
              <div className="gr-words">
                <div className="tiny muted strong" style={{ marginBottom: 6 }}>本局遇到并处理的词</div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {practiced.map((w: any) => <span key={w.id} className="gr-word-chip"><b>{w.w}</b>{w.zhShort && <i>{w.zhShort}</i>}</span>)}
                </div>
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
