import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Sparkles, Target, Footprints, Trophy } from 'lucide-react';
import { WordQuizModal, type GameProps, type GameWord, formatNum } from './shared';
import { audio } from '../audio';

const N = 8; const TARGET = 1000; const START_MOVES = 20;
const COLORS = ['#ff5b36', '#facc15', '#4ade80', '#38bdf8', '#a78bfa', '#f472b6'];
const SYMBOLS = ['A', 'B', 'C', 'D', 'E', 'F'];
const rnd = () => Math.floor(Math.random() * 6);

function findMatches(g: number[]): Set<number> {
  const m = new Set<number>();
  for (let y = 0; y < N; y += 1) {
    let run = 1;
    for (let x = 1; x <= N; x += 1) {
      if (x < N && g[y * N + x] === g[y * N + x - 1]) run += 1;
      else { if (run >= 3) for (let k = x - run; k < x; k += 1) m.add(y * N + k); run = 1; }
    }
  }
  for (let x = 0; x < N; x += 1) {
    let run = 1;
    for (let y = 1; y <= N; y += 1) {
      if (y < N && g[y * N + x] === g[(y - 1) * N + x]) run += 1;
      else { if (run >= 3) for (let k = y - run; k < y; k += 1) m.add(k * N + x); run = 1; }
    }
  }
  return m;
}
function collapse(g: number[], matched: Set<number>): number[] {
  const next = [...g];
  for (let x = 0; x < N; x += 1) {
    let write = N - 1;
    for (let y = N - 1; y >= 0; y -= 1) { const idx = y * N + x; if (!matched.has(idx)) { next[write * N + x] = g[idx]; write -= 1; } }
    for (let y = write; y >= 0; y -= 1) next[y * N + x] = rnd();
  }
  return next;
}
function hasMove(g: number[]): boolean {
  for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
    const i = y * N + x;
    if (x + 1 < N) { const s = [...g]; [s[i], s[i + 1]] = [s[i + 1], s[i]]; if (findMatches(s).size) return true; }
    if (y + 1 < N) { const s = [...g]; [s[i], s[i + N]] = [s[i + N], s[i]]; if (findMatches(s).size) return true; }
  }
  return false;
}
function makeBoard(): number[] {
  let g = Array.from({ length: N * N }, rnd); let guard = 0;
  while (guard++ < 60) { const m = findMatches(g); if (!m.size) break; g = collapse(g, m); }
  guard = 0;
  while (!hasMove(g) && guard++ < 30) { g = Array.from({ length: N * N }, rnd); let k = 0; while (findMatches(g).size && k++ < 40) g = collapse(g, findMatches(g)); }
  return g;
}
function resolve(g: number[]) {
  let cur = [...g]; let chain = 0; let gained = 0; let cleared = 0;
  while (chain < 20) {
    const m = findMatches(cur); if (!m.size) break;
    chain += 1; cleared += m.size; gained += m.size * 10 * chain; cur = collapse(cur, m);
  }
  if (!hasMove(cur)) cur = makeBoard();
  return { grid: cur, gained, chain, cleared };
}

export default function Match3Game({ pack, onFinish }: GameProps) {
  const [grid, setGrid] = useState<number[]>(() => makeBoard());
  const gridRef = useRef(grid);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0); const scoreRef = useRef(0);
  const [moves, setMoves] = useState(START_MOVES); const movesRef = useRef(START_MOVES);
  const usedRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false); const overRef = useRef(false);
  const [flash, setFlash] = useState('');
  const [challenge, setChallenge] = useState<GameWord | null>(null);
  const [hud, setHud] = useState({ correct: 0, total: 0, seen: 0, maxChain: 0 });
  const statsRef = useRef({ correct: 0, total: 0, seen: new Set<string>() });
  const finishSent = useRef(false); const startRef = useRef(Date.now());
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;
  const packRef = useRef(pack); packRef.current = pack;
  const wordCursor = useRef(0);
  const timers = useRef<any[]>([]);

  useEffect(() => () => { timers.current.forEach((t) => clearTimeout(t)); }, []);
  const flashMsg = (msg: string, ms = 1500) => { setFlash(msg); const t = setTimeout(() => setFlash(''), ms); timers.current.push(t); };

  const finish = (won: boolean) => {
    if (finishSent.current) return; finishSent.current = true; overRef.current = true; setOver(true); setBusy(false);
    if (won) { scoreRef.current += 300; setScore(scoreRef.current); }
    setFlash(won ? '目标达成！' : '步数用完了');
    const s = statsRef.current;
    const t = setTimeout(() => onFinishRef.current({ score: scoreRef.current, correct: s.correct, total: s.total, words: [...s.seen], durationMs: Date.now() - startRef.current }), 650);
    timers.current.push(t);
  };

  const triggerQuiz = () => {
    const p = packRef.current; if (!p.length) return;
    const w = p[wordCursor.current % p.length]; wordCursor.current += 1; setChallenge(w);
  };

  const trySwap = (a: number, b: number) => {
    if (busy || challenge || overRef.current) return;
    const cur = gridRef.current;
    const swapped = [...cur]; [swapped[a], swapped[b]] = [swapped[b], swapped[a]];
    if (!findMatches(swapped).size) {
      setSelected(null); setBusy(true); audio.sfx('wrong', { vol: 0.4 }); flashMsg('这样交换不能形成三连，已自动换回');
      const t = setTimeout(() => { setBusy(false); setSelected(b); }, 260); timers.current.push(t); return;
    }
    setBusy(true); setSelected(null); audio.sfx('flip', { vol: 0.5 });
    gridRef.current = swapped; setGrid(swapped);
    const t = setTimeout(() => {
      const res = resolve(swapped);
      gridRef.current = res.grid; setGrid(res.grid);
      scoreRef.current += res.gained; setScore(scoreRef.current);
      movesRef.current -= 1; setMoves(movesRef.current);
      usedRef.current += 1;
      audio.sfx(res.chain >= 2 ? 'combo' : 'coin', { combo: res.chain });
      if (res.chain >= 2) flashMsg(`连锁 ×${res.chain}！+${res.gained} 分`);
      else if (!hasMove(swapped)) flashMsg('已无可消组合，自动洗牌');
      setHud((h) => ({ ...h, maxChain: Math.max(h.maxChain, res.chain) }));
      setBusy(false);
      if (scoreRef.current >= TARGET) { finish(true); return; }
      if (movesRef.current <= 0) { finish(false); return; }
      if (usedRef.current % 4 === 0) triggerQuiz();
    }, 170);
    timers.current.push(t);
  };

  const clickTile = (idx: number) => {
    if (busy || challenge || overRef.current) return;
    if (selected === null) { setSelected(idx); audio.sfx('tick', { vol: 0.4 }); return; }
    if (selected === idx) { setSelected(null); return; }
    const sr = Math.floor(selected / N); const sc = selected % N; const tr = Math.floor(idx / N); const tc = idx % N;
    if (Math.abs(sr - tr) + Math.abs(sc - tc) === 1) trySwap(selected, idx);
    else { setSelected(idx); audio.sfx('tick', { vol: 0.4 }); }
  };

  const onQuizDone = (correct: boolean, w: GameWord) => {
    setChallenge(null);
    const s = statsRef.current; s.total += 1;
    if (correct) {
      s.correct += 1; scoreRef.current += 150; setScore(scoreRef.current);
      movesRef.current += 1; setMoves(movesRef.current);
      flashMsg('词义答对：+150 分，+1 步');
    } else flashMsg('没关系，记住正确释义，继续消除');
    if (w?.id) s.seen.add(w.id);
    setHud((prev) => ({ ...prev, correct: s.correct, total: s.total, seen: s.seen.size }));
    if (scoreRef.current >= TARGET) { const t = setTimeout(() => finish(true), 200); timers.current.push(t); }
  };

  const restart = () => {
    timers.current.forEach((t) => clearTimeout(t)); timers.current = [];
    finishSent.current = false; overRef.current = false; setOver(false);
    const g = makeBoard(); gridRef.current = g; setGrid(g); setSelected(null);
    scoreRef.current = 0; setScore(0); movesRef.current = START_MOVES; setMoves(START_MOVES); usedRef.current = 0;
    statsRef.current = { correct: 0, total: 0, seen: new Set() }; wordCursor.current = 0; setHud({ correct: 0, total: 0, seen: 0, maxChain: 0 });
    setChallenge(null); setFlash(''); setBusy(false); startRef.current = Date.now(); audio.sfx('click');
  };

  return (
    <div className="match3-wrap">
      <div className="match3-stage">
        <div className="m3-hud">
          <div className="game-hud-card">
            <span><Target size={12} /> 目标 {TARGET} 分</span>
            <b>{formatNum(score)}</b>
            <div className="mt-1"><div className="bar" style={{ height: 7 }}><div className="bar-fill" style={{ width: `${Math.min(100, (score / TARGET) * 100)}%`, background: 'linear-gradient(90deg,#ff5b36,#ffb703)' }} /></div></div>
          </div>
          <div className="game-hud-card"><span><Footprints size={12} /> 剩余步数</span><b>{moves}</b><div className="tiny muted">答对词义 +1 步</div></div>
          <div className="game-hud-card"><span><Sparkles size={12} /> 词义配对</span><b style={{ fontSize: 21 }}>{hud.correct}/{hud.total}</b><div className="tiny muted">每 4 步触发一次</div></div>
          <button className="btn btn-ghost btn-sm" onClick={restart}><RotateCcw size={14} /> 重开</button>
        </div>
        {over && (
          <div className={`m3-banner ${scoreRef.current >= TARGET ? 'win' : 'lose'}`}>
            <Trophy size={16} /> {scoreRef.current >= TARGET ? '目标达成！本局结算中…' : '步数用完，本局结算中…'}
          </div>
        )}
        <div className={`m3-board ${busy ? 'is-busy' : ''}`}>
          {grid.map((v, idx) => {
            const sel = selected === idx;
            return (
              <button key={idx} className={`m3-tile ${sel ? 'selected' : ''}`} disabled={over || !!challenge} onClick={() => clickTile(idx)} aria-label={`方块 ${SYMBOLS[v]}`}
                style={{ background: `linear-gradient(145deg, ${COLORS[v]}, ${COLORS[v]}cc)`, boxShadow: sel ? `0 0 0 3px #fff, 0 0 0 6px ${COLORS[v]}, 0 8px 18px -6px ${COLORS[v]}` : `inset 0 2px 0 rgba(255,255,255,.35), 0 4px 10px -4px rgba(20,27,45,.35)` }}>
                <span>{SYMBOLS[v]}</span>
              </button>
            );
          })}
        </div>
        {flash && <div className="m3-flash">{flash}</div>}
        <div className="m3-legend">
          {COLORS.map((c, i) => <span key={i} style={{ background: c }}>{SYMBOLS[i]}</span>)}
          <em>交换相邻方块，三连及以上消除；连锁得分成倍增长。</em>
        </div>
      </div>
      <div className="match3-side">
        <div className="game-hud-card">
          <span>怎么玩</span>
          <div className="raiden-rule">先点一个方块，再点它上下左右相邻的方块。能三连就交换并消除；不能三连会自动换回，不扣步数。</div>
        </div>
        <div className="game-hud-card">
          <span>单词在哪里</span>
          <div className="raiden-rule">每成功消除 4 步，弹出一题本局词包词义。答对 <b>+150 分并 +1 步</b>，答错只展示正确释义、不扣步数。目标 <b>{TARGET} 分</b>，20 步起步。</div>
        </div>
        <div className="game-hud-card">
          <span>本局最佳连锁</span>
          <b style={{ fontSize: 22 }}>×{hud.maxChain || 0}</b>
          <div className="tiny muted">一次交换引发多次掉落消除即连锁，得分按 10 × 数量 × 连锁层数计算。</div>
        </div>
      </div>
      <WordQuizModal word={challenge} pack={pack} title="消除词义配对" hint="答对 +150 分并 +1 步；答错只展示正确释义" onDone={onQuizDone} />
    </div>
  );
}
