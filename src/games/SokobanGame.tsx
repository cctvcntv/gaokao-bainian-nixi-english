import { useEffect, useMemo, useRef, useState } from 'react';
import { Undo2, RotateCcw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Trophy, Footprints } from 'lucide-react';
import { WordQuizModal, type GameProps, type GameWord } from './shared';
import { audio } from '../audio';

const LEVELS = [
  { name: '热身 · 2 对', tip: '把中文箱子推到匹配的英文点上', rows: ['#######', '#..T..#', '#.....#', '#.B@B.#', '#.....#', '#..T..#', '#######'] },
  { name: '进阶 · 3 对', tip: '三个箱子各有一个英文目标，位置走对才算过关', rows: ['########', '#.T.TT.#', '#......#', '#.BB.B.#', '#..@...#', '#......#', '########'] },
  { name: '挑战 · 绕过障碍', tip: '中间有墙挡路，先绕到箱子背后再推', rows: ['########', '#..TTT.#', '#......#', '#.B.B..#', '#.#...##', '#...B..#', '#...@..#', '########'] },
  { name: '终章 · 四对词箱', tip: '四组词箱一次配对：先规划推箱路线，再逐个送到对应英文点上', rows: ['########', '#.TTTT.#', '#......#', '#.BBBB.#', '#......#', '#..#.@.#', '#......#', '########'] },
];
const key = (x: number, y: number) => `${x},${y}`;

function parseLevel(idx: number, pack: GameWord[]) {
  const level = LEVELS[idx];
  const walls = new Set<string>(); const targets: any[] = []; const boxes: any[] = []; let player = { x: 1, y: 1 };
  level.rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '#') walls.add(key(x, y));
    if (ch === 'T') { const pair = targets.length; targets.push({ x, y, pair, word: pack[pair % pack.length] }); }
    if (ch === 'B') { const pair = boxes.length; boxes.push({ x, y, pair, word: pack[pair % pack.length] }); }
    if (ch === '@') player = { x, y };
  }));
  return { walls, targets, boxes, player, w: level.rows[0].length, h: level.rows.length };
}

export default function SokobanGame({ pack, onFinish }: GameProps) {
  const levels = useMemo(() => LEVELS.map((_, i) => parseLevel(i, pack)), [pack]);
  const [levelIdx, setLevelIdx] = useState(0);
  const [st, setSt] = useState<any>(() => ({ player: { ...levels[0].player }, boxes: levels[0].boxes.map((b) => ({ ...b })) }));
  const stRef = useRef(st); stRef.current = st;
  const [history, setHistory] = useState<any[]>([]);
  const histRef = useRef<any[]>([]); histRef.current = history;
  const [moves, setMoves] = useState(0);
  const movesRef = useRef(0);
  const [matched, setMatched] = useState(0);
  const [challenge, setChallenge] = useState<GameWord | null>(null);
  const [flash, setFlash] = useState('');
  const pendingAdvance = useRef(false);
  const finishSent = useRef(false);
  const startRef = useRef(Date.now());
  const statsRef = useRef({ matchedAll: 0, quizCorrect: 0, quizTotal: 0, levelsDone: 0, totalMoves: 0, seen: new Set<string>() });
  const levelRef = useRef(0); levelRef.current = levelIdx;
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;
  const packRef = useRef(pack); packRef.current = pack;
  const levelsRef = useRef(levels); levelsRef.current = levels;

  const loadLevel = (idx: number) => {
    const lv = levelsRef.current[idx];
    const next = { player: { ...lv.player }, boxes: lv.boxes.map((b: any) => ({ ...b })) };
    stRef.current = next; setSt(next); histRef.current = []; setHistory([]); movesRef.current = 0; setMoves(0); setMatched(0); setFlash('');
    setChallenge(null); pendingAdvance.current = false; levelRef.current = idx; setLevelIdx(idx);
  };

  const finishGame = () => {
    if (finishSent.current) return; finishSent.current = true;
    const s = statsRef.current;
    const score = Math.max(0, s.levelsDone * 500 + s.quizCorrect * 150 - s.totalMoves * 2);
    onFinishRef.current({ score, correct: s.matchedAll + s.quizCorrect, total: s.matchedAll + s.quizTotal, words: [...s.seen], durationMs: Date.now() - startRef.current });
  };

  const checkComplete = (next: any) => {
    const lv = levelsRef.current[levelRef.current];
    const ok = lv.targets.every((t: any) => next.boxes.some((b: any) => b.x === t.x && b.y === t.y && b.pair === t.pair));
    if (!ok) return;
    const s = statsRef.current;
    s.matchedAll += lv.targets.length; s.levelsDone += 1;
    lv.targets.forEach((t: any) => { if (t.word?.id) s.seen.add(t.word.id); });
    pendingAdvance.current = true;
    const quizWord = lv.targets[Math.floor(Math.random() * lv.targets.length)]?.word || packRef.current[0];
    setFlash('全部配对成功！');
    audio.sfx('correct');
    setChallenge(quizWord || null);
  };

  const move = (dx: number, dy: number) => {
    if (challenge || finishSent.current) return;
    const cur = stRef.current; const lv = levelsRef.current[levelRef.current];
    const nx = cur.player.x + dx; const ny = cur.player.y + dy;
    if (lv.walls.has(key(nx, ny)) || nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) return;
    const bi = cur.boxes.findIndex((b: any) => b.x === nx && b.y === ny);
    let boxes = cur.boxes;
    if (bi >= 0) {
      const bx = nx + dx; const by = ny + dy;
      if (lv.walls.has(key(bx, by)) || bx < 0 || by < 0 || bx >= lv.w || by >= lv.h) return;
      if (cur.boxes.some((b: any, i: number) => i !== bi && b.x === bx && b.y === by)) return;
      boxes = cur.boxes.map((b: any, i: number) => (i === bi ? { ...b, x: bx, y: by } : b));
      audio.sfx('flip', { vol: 0.7 });
    } else {
      audio.sfx('tick', { vol: 0.45 });
    }
    const prev = { player: { ...cur.player }, boxes: cur.boxes.map((b: any) => ({ ...b })) };
    const nh = [...histRef.current.slice(-80), prev]; histRef.current = nh; setHistory(nh);
    const next = { player: { x: nx, y: ny }, boxes };
    stRef.current = next; setSt(next); movesRef.current += 1; setMoves(movesRef.current);
    setFlash('');
    checkComplete(next);
  };

  const undo = () => {
    if (challenge || finishSent.current) return;
    const h = histRef.current;
    if (!h.length) return;
    const prev = h[h.length - 1];
    histRef.current = h.slice(0, -1); setHistory(histRef.current.slice());
    const next = { player: { ...prev.player }, boxes: prev.boxes.map((b: any) => ({ ...b })) };
    stRef.current = next; setSt(next); movesRef.current += 1; setMoves(movesRef.current); setFlash(''); audio.sfx('click', { vol: 0.5 });
  };

  const resetLevel = () => { if (challenge) return; loadLevel(levelRef.current); audio.sfx('click'); };

  const actionsRef = useRef<any>({});
  actionsRef.current = { move, undo, resetLevel };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (k === 'arrowup' || k === 'w') actionsRef.current.move(0, -1);
      else if (k === 'arrowdown' || k === 's') actionsRef.current.move(0, 1);
      else if (k === 'arrowleft' || k === 'a') actionsRef.current.move(-1, 0);
      else if (k === 'arrowright' || k === 'd') actionsRef.current.move(1, 0);
      else if (k === 'z') actionsRef.current.undo();
      else if (k === 'r') actionsRef.current.resetLevel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onQuizDone = (correct: boolean, w: GameWord) => {
    const s = statsRef.current; s.quizTotal += 1;
    if (correct) s.quizCorrect += 1;
    if (w?.id) s.seen.add(w.id);
    s.totalMoves += movesRef.current;
    setChallenge(null);
    if (pendingAdvance.current) {
      pendingAdvance.current = false;
      if (levelRef.current + 1 < levelsRef.current.length) {
        loadLevel(levelRef.current + 1);
      } else {
        setFlash('全部关卡完成！');
        setTimeout(finishGame, 250);
      }
    }
  };

  const lv = levels[levelIdx];
  const boxAt = new Map<string, any>(st.boxes.map((b: any) => [key(b.x, b.y), b]));
  const targetAt = new Map<string, any>(lv.targets.map((t: any) => [key(t.x, t.y), t]));
  const matchedNow = lv.targets.filter((t: any) => st.boxes.some((b: any) => b.x === t.x && b.y === t.y && b.pair === t.pair)).length;
  const grid = [];
  for (let y = 0; y < lv.h; y += 1) for (let x = 0; x < lv.w; x += 1) {
    const k = key(x, y); const wall = lv.walls.has(k); const target = targetAt.get(k); const box = boxAt.get(k); const player = st.player.x === x && st.player.y === y;
    grid.push(
      <div key={k} className={`sk-cell ${wall ? 'sk-wall' : ''} ${target ? 'sk-target' : ''}`}>
        {target && <span className="sk-target-word">{target.word.w}</span>}
        {box && <div className={`sk-box ${target ? (target.pair === box.pair ? 'correct' : 'wrong') : ''}`}><b>{box.word.zhShort}</b></div>}
        {player && <div className="sk-player" aria-label="玩家"><i /><i /></div>}
      </div>,
    );
  }

  return (
    <div className="sokoban-wrap">
      <div className="sokoban-hud">
        <div className="game-hud-card"><span>关卡</span><b>{levelIdx + 1} / {levels.length}</b><div className="tiny muted">{LEVELS[levelIdx].name}</div></div>
        <div className="game-hud-card"><span>已配对</span><b>{matchedNow} / {lv.targets.length}</b><div className="tiny muted">箱子中文 ↔ 目标英文</div></div>
        <div className="game-hud-card"><span>本关步数</span><b>{moves}</b><div className="tiny muted">步数越少，结算分越高</div></div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-soft btn-sm" onClick={undo} disabled={!history.length || !!challenge}><Undo2 size={14} /> 撤销 (Z)</button>
          <button className="btn btn-ghost btn-sm" onClick={resetLevel} disabled={!!challenge}><RotateCcw size={14} /> 重来 (R)</button>
        </div>
      </div>

      <div className="sokoban-stage">
        <div className="sokoban-board" style={{ gridTemplateColumns: `repeat(${lv.w}, 1fr)`, aspectRatio: `${lv.w} / ${lv.h}` }}>{grid}</div>
        <div className="sokoban-legend">
          <div className="sok-legend-item"><div className="sk-box correct" style={{ width: 58, height: 34, fontSize: 11 }}>放弃</div><span>箱子：中文释义，可推动</span></div>
          <div className="sok-legend-item"><div className="sk-target-legend">abandon</div><span>目标点：匹配的英文单词</span></div>
          <div className="sok-legend-item"><div className="sk-player" style={{ position: 'static', width: 26, height: 30 }}><i /><i /></div><span>你：站在箱子背后推</span></div>
          <div className="tiny muted" style={{ lineHeight: 1.7 }}><b>提示：</b>{LEVELS[levelIdx].tip}。箱子推到不匹配的英文点上不会过关，但可以再推开；全部匹配后再答一道词义题进入下一关。</div>
          {flash && <div className="sok-flash"><Trophy size={15} /> {flash}</div>}
          <div className="tiny muted">本局已答词义 {statsRef.current.quizCorrect}/{statsRef.current.quizTotal} · 已配对 {statsRef.current.matchedAll} 组</div>
        </div>
      </div>

      <div className="game-mobile-controls sokoban-controls">
        <button onClick={() => actionsRef.current.move(-1, 0)} aria-label="左"><ArrowLeft size={22} /></button>
        <div className="dpad-col">
          <button onClick={() => actionsRef.current.move(0, -1)} aria-label="上"><ArrowUp size={22} /></button>
          <button onClick={() => actionsRef.current.move(0, 1)} aria-label="下"><ArrowDown size={22} /></button>
        </div>
        <button onClick={() => actionsRef.current.move(1, 0)} aria-label="右"><ArrowRight size={22} /></button>
        <button onClick={() => actionsRef.current.undo()} aria-label="撤销"><Undo2 size={20} /></button>
      </div>
      <div className="tiny muted" style={{ textAlign: 'center', marginTop: 8 }}><Footprints size={13} style={{ verticalAlign: -2 }} /> 方向键 / WASD 移动，Z 撤销，R 重来；手机可用下方方向键。</div>

      <WordQuizModal word={challenge} pack={pack} title="过关词义确认" hint="答对 +150 分；答错也会展示正确释义，然后进入下一关" onDone={onQuizDone} />
    </div>
  );
}
