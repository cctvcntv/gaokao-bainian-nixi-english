import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, ChevronLeft, ChevronRight, ChevronDown, ChevronsDown, RotateCw, Volume2, Layers } from 'lucide-react';
import { WordQuizModal, type GameProps, type GameWord, formatNum } from './shared';
import { audio } from '../audio';

const COLS = 10; const ROWS = 20; const CELL = 30;
const SHAPES: number[][][] = [
  [[1, 1, 1, 1]],
  [[1, 1], [1, 1]],
  [[0, 1, 0], [1, 1, 1]],
  [[1, 0, 0], [1, 1, 1]],
  [[0, 0, 1], [1, 1, 1]],
  [[0, 1, 1], [1, 1, 0]],
  [[1, 1, 0], [0, 1, 1]],
];
const COLORS = ['#22d3ee', '#facc15', '#a78bfa', '#60a5fa', '#fb923c', '#4ade80', '#f472b6'];

function rotate(m: number[][]): number[][] {
  const h = m.length; const w = m[0].length;
  const out = Array.from({ length: w }, () => Array(h).fill(0));
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) out[x][h - 1 - y] = m[y][x];
  return out;
}
function emptyBoard() { return Array.from({ length: ROWS }, () => Array(COLS).fill(-1)); }
function fresh() {
  return {
    board: emptyBoard(), cur: null as any, next: null as any, hold: null as any, holdUsed: false, score: 0, lines: 0, level: 1, pieces: 0,
    over: false, paused: false, acc: 0, last: 0, sinceQuiz: 0, clearedFlag: false,
    quizCorrect: 0, quizTotal: 0, seen: [] as string[],
  };
}

export default function TetrisGame({ pack, onFinish }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gRef = useRef<any>(null);
  const actionsRef = useRef<any>({});
  const challengeRef = useRef(false);
  const finishSent = useRef(false);
  const packRef = useRef(pack); packRef.current = pack;
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;
  const [challenge, setChallenge] = useState<GameWord | null>(null);
  const [hud, setHud] = useState<any>({ score: 0, lines: 0, level: 1, next: null, nextColor: 0, hold: null, holdColor: 0, paused: false, over: false, correct: 0, total: 0, seen: 0 });

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const g = fresh(); gRef.current = g;
    challengeRef.current = false; finishSent.current = false;
    const start = Date.now(); let raf = 0; let wordIdx = Math.floor(Math.random() * Math.max(1, packRef.current.length));
    let alive = true;

    const sync = () => setHud({ score: g.score, lines: g.lines, level: g.level, next: g.next?.shape || null, nextColor: g.next?.color || 0, hold: g.hold?.shape || null, holdColor: g.hold?.color || 0, paused: g.paused, over: g.over, correct: g.quizCorrect, total: g.quizTotal, seen: g.seen.length });
    const rr = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    const collide = (shape: number[][], x: number, y: number) => {
      for (let j = 0; j < shape.length; j += 1) for (let i = 0; i < shape[j].length; i += 1) {
        if (!shape[j][i]) continue;
        const bx = x + i; const by = y + j;
        if (bx < 0 || bx >= COLS || by >= ROWS) return true;
        if (by >= 0 && g.board[by][bx] !== -1) return true;
      }
      return false;
    };
    const pieceFrom = (color: number) => ({ shape: SHAPES[color].map((r) => [...r]), color, x: Math.floor((COLS - SHAPES[color][0].length) / 2), y: 0 });
    const newPiece = () => pieceFrom(Math.floor(Math.random() * SHAPES.length));
    const drawCell = (x: number, y: number, colorIdx: number, alpha = 1, ghost = false) => {
      const px = x * CELL; const py = y * CELL;
      ctx.save(); ctx.globalAlpha = alpha;
      if (ghost) { ctx.strokeStyle = COLORS[colorIdx]; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py + 2, CELL - 4, CELL - 4); ctx.restore(); return; }
      const c = COLORS[colorIdx];
      ctx.fillStyle = c; rr(px + 1.5, py + 1.5, CELL - 3, CELL - 3, 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.28)'; rr(px + 4, py + 4, CELL - 8, 5, 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(px + 4, py + CELL - 9, CELL - 8, 5, 2); ctx.fill();
      ctx.restore();
    };
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(255,255,255,.055)'; ctx.lineWidth = 1;
      for (let x = 1; x < COLS; x += 1) { ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, ROWS * CELL); ctx.stroke(); }
      for (let y = 1; y < ROWS; y += 1) { ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(COLS * CELL, y * CELL); ctx.stroke(); }
      for (let y = 0; y < ROWS; y += 1) for (let x = 0; x < COLS; x += 1) if (g.board[y][x] !== -1) drawCell(x, y, g.board[y][x]);
      if (g.cur) {
        let gy = g.cur.y; while (!collide(g.cur.shape, g.cur.x, gy + 1)) gy += 1;
        for (let j = 0; j < g.cur.shape.length; j += 1) for (let i = 0; i < g.cur.shape[j].length; i += 1) if (g.cur.shape[j][i] && gy + j >= 0) drawCell(g.cur.x + i, gy + j, g.cur.color, 0.38, true);
        for (let j = 0; j < g.cur.shape.length; j += 1) for (let i = 0; i < g.cur.shape[j].length; i += 1) if (g.cur.shape[j][i] && g.cur.y + j >= 0) drawCell(g.cur.x + i, g.cur.y + j, g.cur.color);
      }
      if (g.paused && !g.over && !challengeRef.current) {
        ctx.fillStyle = 'rgba(8,12,25,.72)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff8ec'; ctx.textAlign = 'center'; ctx.font = 'bold 28px Georgia, serif'; ctx.fillText('已暂停', canvas.width / 2, canvas.height / 2 - 8);
        ctx.font = '14px sans-serif'; ctx.fillStyle = 'rgba(255,248,236,.7)'; ctx.fillText('按 P 或点击继续', canvas.width / 2, canvas.height / 2 + 24);
      }
      if (g.over) {
        ctx.fillStyle = 'rgba(8,12,25,.78)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffcf7a'; ctx.textAlign = 'center'; ctx.font = 'bold 30px Georgia, serif'; ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2);
        ctx.font = '15px sans-serif'; ctx.fillStyle = 'rgba(255,248,236,.8)'; ctx.fillText('本局结算中…', canvas.width / 2, canvas.height / 2 + 30);
      }
    };
    const endGame = () => {
      if (finishSent.current) return; finishSent.current = true; g.over = true; g.paused = true; audio.sfx('lose'); sync(); draw();
      setTimeout(() => onFinishRef.current({ score: Math.round(g.score), correct: g.quizCorrect, total: g.quizTotal, words: [...g.seen], durationMs: Date.now() - start }), 450);
    };
    const pickWord = () => {
      const p = packRef.current; if (!p.length) return null;
      const w = p[wordIdx % p.length]; wordIdx += 1; return w;
    };
    const triggerQuiz = () => {
      if (challengeRef.current || g.over) return;
      const w = pickWord(); if (!w) return;
      challengeRef.current = true; g.paused = true; sync(); draw(); setChallenge(w);
    };
    const spawn = () => {
      g.cur = g.next || newPiece(); g.next = newPiece(); g.holdUsed = false;
      if (collide(g.cur.shape, g.cur.x, g.cur.y)) { endGame(); return; }
      sync();
    };
    const holdPiece = () => {
      if (!g.cur || g.over || g.paused || challengeRef.current || g.holdUsed) return;
      if (!g.hold) {
        g.hold = { shape: g.cur.shape.map((r: number[]) => [...r]), color: g.cur.color };
        g.cur = g.next || newPiece();
        g.next = newPiece();
      } else {
        const held = g.hold;
        g.hold = { shape: g.cur.shape.map((r: number[]) => [...r]), color: g.cur.color };
        g.cur = pieceFrom(held.color);
      }
      g.holdUsed = true;
      if (collide(g.cur.shape, g.cur.x, g.cur.y)) { endGame(); return; }
      audio.sfx('flip', { vol: 0.6 });
      sync(); draw();
    };
    const lock = () => {
      const { shape, x, y, color } = g.cur;
      for (let j = 0; j < shape.length; j += 1) for (let i = 0; i < shape[j].length; i += 1) if (shape[j][i] && y + j >= 0) g.board[y + j][x + i] = color;
      let cleared = 0;
      for (let row = ROWS - 1; row >= 0; row -= 1) {
        if (g.board[row].every((v: number) => v !== -1)) { g.board.splice(row, 1); g.board.unshift(Array(COLS).fill(-1)); cleared += 1; row += 1; }
      }
      if (cleared > 0) {
        g.lines += cleared; g.level = Math.floor(g.lines / 10) + 1;
        g.score += [0, 100, 300, 500, 800][Math.min(4, cleared)] * g.level;
        audio.sfx(cleared >= 2 ? 'combo' : 'coin', { combo: cleared });
      }
      g.pieces += 1; g.sinceQuiz += 1; g.cur = null;
      spawn();
      if (g.over) return;
      if (cleared > 0 || g.sinceQuiz >= 5) { g.sinceQuiz = 0; triggerQuiz(); }
    };
    const move = (dx: number) => { if (!g.cur || g.over || g.paused) return; if (!collide(g.cur.shape, g.cur.x + dx, g.cur.y)) { g.cur.x += dx; audio.sfx('tick', { vol: 0.3 }); draw(); } };
    const softDrop = () => {
      if (!g.cur || g.over || g.paused) return;
      if (!collide(g.cur.shape, g.cur.x, g.cur.y + 1)) { g.cur.y += 1; g.score += 1; audio.sfx('tick', { vol: 0.25 }); } else lock();
      sync(); draw();
    };
    const rot = () => {
      if (!g.cur || g.over || g.paused) return;
      const ns = rotate(g.cur.shape);
      for (const k of [0, -1, 1, -2, 2]) { if (!collide(ns, g.cur.x + k, g.cur.y)) { g.cur.shape = ns; g.cur.x += k; audio.sfx('flip', { vol: 0.5 }); draw(); return; } }
    };
    const hardDrop = () => {
      if (!g.cur || g.over || g.paused) return;
      let d = 0; while (!collide(g.cur.shape, g.cur.x, g.cur.y + 1)) { g.cur.y += 1; d += 1; }
      g.score += d * 2; audio.sfx('explode', { vol: 0.3 }); lock(); sync(); draw();
    };
    const togglePause = () => { if (g.over || challengeRef.current) return; g.paused = !g.paused; sync(); draw(); };
    const restart = () => {
      const n = fresh(); Object.assign(g, n); g.last = 0; g.acc = 0; g.cur = null; g.next = null; challengeRef.current = false; finishSent.current = false;
      setChallenge(null); (start as any); audio.sfx('click'); spawn(); sync(); draw();
    };
    spawn(); sync(); draw();
    actionsRef.current = { left: () => move(-1), right: () => move(1), down: softDrop, rotate: rot, hardDrop, hold: holdPiece, togglePause, restart, sync };

    let prev = 0;
    const loop = (t: number) => {
      if (!alive) return;
      if (!g.over && !g.paused) {
        if (!prev) prev = t;
        const dt = Math.min(80, t - prev); prev = t; g.acc += dt;
        const interval = Math.max(95, 720 - (g.level - 1) * 55);
        while (g.acc >= interval && !g.paused && !g.over) {
          g.acc -= interval;
          if (g.cur && !collide(g.cur.shape, g.cur.x, g.cur.y + 1)) { g.cur.y += 1; } else if (g.cur) { lock(); sync(); }
        }
        draw();
      } else prev = t;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (challengeRef.current) return;
      const k = e.key;
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' '].includes(k)) e.preventDefault();
      if (k === 'ArrowLeft') move(-1);
      else if (k === 'ArrowRight') move(1);
      else if (k === 'ArrowDown') { g.acc = 0; softDrop(); }
      else if (k === 'ArrowUp') { if (!e.repeat) rot(); }
      else if (k === ' ') { if (!e.repeat) hardDrop(); }
      else if (k === 'c' || k === 'C' || k === 'Shift') { if (!e.repeat) holdPiece(); }
      else if (k === 'p' || k === 'P') togglePause();
      else if (k === 'r' || k === 'R') restart();
    };
    window.addEventListener('keydown', onKey);
    return () => { alive = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); };
  }, []);

  const onQuizDone = (correct: boolean, w: GameWord) => {
    const g = gRef.current; setChallenge(null);
    if (g) {
      g.quizTotal += 1;
      if (correct) { g.quizCorrect += 1; g.score += 150 + g.level * 30; }
      if (w && !g.seen.includes(w.id)) g.seen.push(w.id);
      challengeRef.current = false;
      if (!g.over) g.paused = false;
      actionsRef.current.sync?.();
    }
    challengeRef.current = false;
  };
  const act = (name: string) => actionsRef.current[name]?.();

  return (
    <div className="tetris-wrap">
      <div className="tetris-main">
        <canvas ref={canvasRef} width={COLS * CELL} height={ROWS * CELL} className="tetris-canvas" aria-label="俄罗斯方块" />
        <div className="tetris-side">
          <div className="game-hud-card"><span>得分</span><b>{formatNum(hud.score)}</b></div>
          <div className="game-hud-row">
            <div className="game-hud-card"><span>消行</span><b>{hud.lines}</b></div>
            <div className="game-hud-card"><span>等级</span><b>{hud.level}</b></div>
          </div>
          <div className="game-hud-card">
            <span>下一个</span>
            <div className="tetris-next">
              {hud.next ? hud.next.map((row: number[], j: number) => row.map((v: number, i: number) => <i key={`${j}-${i}`} className={v ? 'on' : ''} style={{ background: v ? COLORS[hud.nextColor] : 'transparent' }} />)) : null}
            </div>
          </div>
          <div className="game-hud-card">
            <span><Layers size={12} style={{ verticalAlign: -1 }} /> 暂存 (C / Shift)</span>
            <div className="tetris-next">
              {hud.hold ? hud.hold.map((row: number[], j: number) => row.map((v: number, i: number) => <i key={`${j}-${i}`} className={v ? 'on' : ''} style={{ background: v ? COLORS[hud.holdColor] : 'transparent' }} />)) : <small className="tiny muted">每块落地前可暂存一次</small>}
            </div>
          </div>
          <div className="game-hud-card">
            <span>本局词义</span>
            <b style={{ fontSize: 21 }}>{hud.correct}/{hud.total}</b>
            <div className="tiny muted">遇到 {hud.seen} / {pack.length} 个词</div>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-soft btn-sm" onClick={() => act('togglePause')}><Pause size={14} /> {hud.paused ? '继续' : '暂停'}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => act('restart')}><RotateCcw size={14} /> 重开</button>
            <button className="btn btn-ghost btn-sm" onClick={() => act('hold')}><Layers size={14} /> 暂存 (C)</button>
          </div>
          <div className="tetris-tip tiny muted">每消行或每落 5 块触发词义题；答对 +150 分并随等级加成，答错只展示正确释义，不扣分。键盘 C / Shift 可暂存方块（每块落地前一次）。</div>
        </div>
      </div>
      <div className="game-mobile-controls tetris-controls">
        <button onClick={() => act('left')} aria-label="左移"><ChevronLeft size={22} /></button>
        <button onClick={() => act('rotate')} aria-label="旋转"><RotateCw size={20} /></button>
        <button onClick={() => act('right')} aria-label="右移"><ChevronRight size={22} /></button>
        <button onClick={() => act('down')} aria-label="下移"><ChevronDown size={22} /></button>
        <button onClick={() => act('hardDrop')} aria-label="直落"><ChevronsDown size={22} /></button>
      </div>
      <WordQuizModal word={challenge} pack={pack} title="方块词义空投" hint="答对立即加分；答错也没关系，记住正确释义" onDone={onQuizDone} />
    </div>
  );
}
