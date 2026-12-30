import { useEffect, useRef, useState } from 'react';
import { Pause, RotateCcw, ArrowLeft, ArrowRight, ArrowDown, Sparkles, Trophy } from 'lucide-react';
import { WordQuizModal, type GameProps, type GameWord, formatNum } from './shared';
import { audio } from '../audio';

const W = 380; const H = 580; const WALL_L = 16; const WALL_R = W - 16; const FLOOR = H - 16; const DROP_Y = 56; const LINE_Y = 108;
const R = [17, 23, 30, 38, 47, 58];
const C = ['#a78bfa', '#fb7185', '#fb923c', '#facc15', '#4ade80', '#22c55e'];
const MAX_TIER = 5;

export default function WatermelonGame({ pack, onFinish }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const actionsRef = useRef<any>({});
  const challengeRef = useRef(false);
  const finishSent = useRef(false);
  const packRef = useRef(pack); packRef.current = pack;
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;
  const [challenge, setChallenge] = useState<GameWord | null>(null);
  const [hud, setHud] = useState<any>({ score: 0, merges: 0, nextTier: 0, correct: 0, total: 0, paused: false, over: false, maxTier: 0, flash: '' });
  const wordFor = (i: number) => pack[Math.abs(i) % Math.max(1, pack.length)] || ({ id: `t${i}`, w: 'word', zh: '', zhShort: '' } as GameWord);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    let alive = true; let raf = 0;
    let g: any; let dropX = W / 2; let dropReadyAt = 0; let start = Date.now(); let idSeq = 1; let overTimer = 0;
    let flashText = ''; let flashT = 0;

    const fresh = () => ({
      bodies: [] as any[], floats: [] as any[], score: 0, merges: 0, nextTier: Math.floor(Math.random() * 3), drops: 0,
      paused: false, over: false, quizCorrect: 0, quizTotal: 0, seen: new Set<string>(), maxTier: 0, lastT: 0, lastQuizMerge: 0,
    });
    const sync = (force = false) => {
      if (!force && !g.over && !g.paused && g._lastSync && performance.now() - g._lastSync < 110) return;
      g._lastSync = performance.now();
      setHud({ score: Math.round(g.score), merges: g.merges, nextTier: g.nextTier, correct: g.quizCorrect, total: g.quizTotal, paused: g.paused, over: g.over, maxTier: g.maxTier, flash: flashT > 0 ? flashText : '' });
    };
    const addFloat = (x: number, y: number, text: string) => { g.floats.push({ x, y, text, life: 1.1 }); };
    const flash = (t: string) => { flashText = t; flashT = 1.6; };
    const finish = () => {
      if (finishSent.current) return; finishSent.current = true; g.over = true; g.paused = true; audio.sfx('lose'); sync(true); draw();
      setTimeout(() => onFinishRef.current({ score: Math.round(g.score), correct: g.quizCorrect, total: g.quizTotal, words: [...g.seen], durationMs: Date.now() - start }), 520);
    };
    const triggerQuiz = () => {
      if (challengeRef.current || g.over) return;
      const p = packRef.current; if (!p.length) return;
      const w = p[g.merges % p.length];
      challengeRef.current = true; g.paused = true; sync(true); draw(); setChallenge(w);
    };
    const resolveQuiz = (correct: boolean, w: GameWord) => {
      challengeRef.current = false; g.quizTotal += 1;
      if (correct) { g.quizCorrect += 1; g.score += 150; addFloat(W / 2, LINE_Y + 40, '词义答对 +150'); }
      if (w?.id) g.seen.add(w.id);
      if (!g.over) { g.paused = false; g._lastSync = 0; }
      sync(true); draw();
    };
    const applyMerge = (a: any, b: any) => {
      const nt = a.tier + 1;
      const wx = (a.x + b.x) / 2; const wy = (a.y + b.y) / 2;
      const wa = wordFor(a.tier); const wb = wordFor(b.tier);
      if (wa?.id) g.seen.add(wa.id); if (wb?.id) g.seen.add(wb.id);
      g.merges += 1;
      if (nt > MAX_TIER) {
        g.score += 500; addFloat(wx, wy - 20, '最大果实爆裂 +500'); flash('两个最大果实合体，直接爆裂 +500！');
        audio.sfx('explode', { vol: 0.8 });
        return null;
      }
      const nw = wordFor(nt); if (nw?.id) g.seen.add(nw.id);
      g.maxTier = Math.max(g.maxTier, nt);
      const gain = (nt + 1) * 30; g.score += gain;
      audio.sfx(nt >= 3 ? 'combo' : 'coin', { combo: nt + 1 });
      addFloat(wx, wy - 18, `合成 ${nw.w} +${gain}`);
      if (nt >= 4) flash(`合成「${nw.w}」！${nw.w} · ${nw.zhShort}`);
      return { id: idSeq++, x: Math.max(WALL_L + R[nt], Math.min(WALL_R - R[nt], wx)), y: Math.min(FLOOR - R[nt], wy), vx: (a.vx + b.vx) * 0.45, vy: Math.min(-40, (a.vy + b.vy) * 0.35), tier: nt, r: R[nt], age: 0 };
    };
    const stepPhysics = (dt: number) => {
      const bodies: any[] = g.bodies;
      // 积分
      for (const b of bodies) {
        b.age = (b.age || 0) + dt; b.vy = Math.min(820, b.vy + 1520 * dt); b.vx = Math.max(-420, Math.min(420, b.vx)); b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x - b.r < WALL_L) { b.x = WALL_L + b.r; if (b.vx < 0) b.vx = -b.vx * 0.22; }
        if (b.x + b.r > WALL_R) { b.x = WALL_R - b.r; if (b.vx > 0) b.vx = -b.vx * 0.22; }
        if (b.y + b.r > FLOOR) { b.y = FLOOR - b.r; if (b.vy > 0) b.vy = Math.abs(b.vy) < 55 ? 0 : -b.vy * 0.16; if (Math.abs(b.vy) < 22) b.vy = 0; b.vx *= 0.86; }
        if (b.y - b.r < 14) { b.y = 14 + b.r; if (b.vy < 0) b.vy = 0; }
      }
      // 碰撞与合成
      for (let iter = 0; iter < 5; iter += 1) {
        const cur: any[] = g.bodies; const mergedIds = new Set<number>(); const add: any[] = [];
        for (let i = 0; i < cur.length; i += 1) {
          const a = cur[i]; if (mergedIds.has(a.id)) continue;
          for (let j = i + 1; j < cur.length; j += 1) {
            const b = cur[j]; if (mergedIds.has(b.id) || mergedIds.has(a.id)) continue;
            const dx = b.x - a.x; const dy = b.y - a.y; const dist = Math.hypot(dx, dy); const minD = a.r + b.r;
            if (dist >= minD || dist === 0) continue;
            if (a.tier === b.tier && a.age > 0.06 && b.age > 0.06) {
              mergedIds.add(a.id); mergedIds.add(b.id);
              const nb = applyMerge(a, b); if (nb) add.push(nb);
              break;
            }
            // 分离不同等级
            const nx = dx / dist; const ny = dy / dist; const overlap = minD - dist;
            const m1 = a.r * a.r; const m2 = b.r * b.r; const tm = m1 + m2;
            a.x -= nx * overlap * (m2 / tm) * 0.82; a.y -= ny * overlap * (m2 / tm) * 0.82;
            b.x += nx * overlap * (m1 / tm) * 0.82; b.y += ny * overlap * (m1 / tm) * 0.82;
            const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rvn < 0) { const imp = -1.02 * rvn / (1 / m1 + 1 / m2); a.vx -= (imp * nx) / m1; a.vy -= (imp * ny) / m1; b.vx += (imp * nx) / m2; b.vy += (imp * ny) / m2; }
          }
        }
        if (mergedIds.size) { g.bodies = cur.filter((b) => !mergedIds.has(b.id)).concat(add); }
        else if (iter >= 1) break;
      }
      // 合成到阈值触发词义题
      if (!challengeRef.current && g.merges - (g.lastQuizMerge || 0) >= 3 && !g.over) { g.lastQuizMerge = g.merges; triggerQuiz(); }
      // 超过警戒线判定
      let danger = false;
      for (const b of g.bodies) if (b.age > 1.4 && b.y - b.r < LINE_Y && Math.abs(b.vy) < 42) { danger = true; break; }
      overTimer = danger ? overTimer + dt : Math.max(0, overTimer - dt * 0.7);
      if (overTimer > 0.95) finish();
      // 浮字
      for (let i = g.floats.length - 1; i >= 0; i -= 1) { const f = g.floats[i]; f.life -= dt; f.y -= 26 * dt; if (f.life <= 0) g.floats.splice(i, 1); }
    };
    const drop = () => {
      const now = performance.now(); if (g.over || g.paused || challengeRef.current || now < dropReadyAt) return;
      const tier = g.nextTier; const r = R[tier];
      g.bodies.push({ id: idSeq++, x: Math.max(WALL_L + r, Math.min(WALL_R - r, dropX)), y: DROP_Y, vx: (Math.random() - 0.5) * 12, vy: 30, tier, r, age: 0 });
      audio.sfx('tick', { vol: 0.4 });
      g.drops += 1; g.nextTier = Math.floor(Math.random() * 3); dropReadyAt = now + 480; g._lastSync = 0; sync(true);
    };
    const reset = () => {
      g = fresh(); dropX = W / 2; dropReadyAt = 0; start = Date.now(); idSeq = 1; overTimer = 0; flashText = ''; flashT = 0;
      challengeRef.current = false; finishSent.current = false; setChallenge(null); audio.sfx('click'); sync(true); draw();
    };
    const togglePause = () => { if (g.over || challengeRef.current) return; g.paused = !g.paused; g._lastSync = 0; sync(true); };

    const drawFruit = (x: number, y: number, r: number, tier: number, alpha = 1) => {
      const w = wordFor(tier); const label = String(w.w || '').length > 9 ? `${String(w.w).slice(0, 8)}…` : String(w.w || '');
      ctx.save(); ctx.globalAlpha = alpha;
      const grd = ctx.createRadialGradient(x - r * 0.32, y - r * 0.38, r * 0.12, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,.75)'); grd.addColorStop(0.22, C[tier]); grd.addColorStop(1, C[tier]);
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
      // 小表情
      const ey = y + r * 0.16; ctx.fillStyle = '#1a2033';
      ctx.beginPath(); ctx.arc(x - r * 0.28, ey, Math.max(1.6, r * 0.075), 0, Math.PI * 2); ctx.arc(x + r * 0.28, ey, Math.max(1.6, r * 0.075), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a2033'; ctx.lineWidth = Math.max(1.2, r * 0.05); ctx.beginPath(); ctx.arc(x, ey + r * 0.12, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      if (tier === MAX_TIER) { ctx.strokeStyle = '#14532d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x + 10, y - r - 14, x + 22, y - r - 8); ctx.stroke(); }
      // 单词
      const fs = r >= 50 ? 13.5 : r >= 36 ? 12 : r >= 27 ? 10.5 : r >= 20 ? 9 : 8;
      ctx.font = `bold ${fs}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width; const ty = y - r * 0.16;
      ctx.fillStyle = 'rgba(20,27,45,.62)'; ctx.beginPath(); ctx.roundRect(x - tw / 2 - 4, ty - fs * 0.72, tw + 8, fs * 1.45, 5); ctx.fill();
      ctx.fillStyle = '#fffdf8'; ctx.fillText(label, x, ty + 0.5);
      ctx.restore();
    };
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1730'); bg.addColorStop(1, '#14233a'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // 容器
      ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.beginPath(); ctx.roundRect(WALL_L, 16, WALL_R - WALL_L, FLOOR - 16, 20); ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,122,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(WALL_L, 26); ctx.lineTo(WALL_L, FLOOR); ctx.lineTo(WALL_R, FLOOR); ctx.lineTo(WALL_R, 26); ctx.stroke();
      // 警戒线
      ctx.setLineDash([8, 8]); ctx.strokeStyle = overTimer > 0.3 ? '#ff5b36' : 'rgba(255,91,54,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(WALL_L + 4, LINE_Y); ctx.lineTo(WALL_R - 4, LINE_Y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,91,54,.72)'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('警戒线 · 果实停留超过 1 秒即结束', WALL_L + 8, LINE_Y - 7);
      if (!g) return;
      // 落点参考线 + 预览
      if (!g.over) { ctx.setLineDash([4, 8]); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(dropX, DROP_Y + R[g.nextTier]); ctx.lineTo(dropX, FLOOR - 8); ctx.stroke(); ctx.setLineDash([]); drawFruit(dropX, DROP_Y, R[g.nextTier], g.nextTier, g.paused ? 0.35 : 0.95); }
      for (const b of g.bodies) drawFruit(b.x, b.y, b.r, b.tier, 1);
      for (const f of g.floats) { ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 0.8)); ctx.fillStyle = '#fff3c4'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.text, Math.max(70, Math.min(W - 70, f.x)), f.y); }
      ctx.globalAlpha = 1;
      if (g.paused && !g.over && !challengeRef.current) { ctx.fillStyle = 'rgba(7,11,24,.66)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff8ec'; ctx.textAlign = 'center'; ctx.font = 'bold 27px Georgia, serif'; ctx.fillText('已暂停', W / 2, H / 2 - 4); ctx.font = '14px sans-serif'; ctx.fillStyle = 'rgba(255,248,236,.72)'; ctx.fillText('按 P 或点击继续', W / 2, H / 2 + 26); }
      if (g.over) { ctx.fillStyle = 'rgba(7,11,24,.72)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#ffcf7a'; ctx.textAlign = 'center'; ctx.font = 'bold 29px Georgia, serif'; ctx.fillText('果实满出来了！', W / 2, H / 2); ctx.font = '14px sans-serif'; ctx.fillStyle = 'rgba(255,248,236,.8)'; ctx.fillText('本局结算中…', W / 2, H / 2 + 30); }
    };

    let prev = 0;
    const loop = (t: number) => {
      if (!alive) return;
      if (!prev) prev = t;
      const dt = Math.min(0.026, (t - prev) / 1000); prev = t;
      if (flashT > 0) flashT = Math.max(0, flashT - dt);
      if (g && !g.paused && !g.over) stepPhysics(dt);
      draw(); sync();
      raf = requestAnimationFrame(loop);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (challengeRef.current) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { dropX = Math.max(WALL_L + R[g.nextTier], dropX - 22); g._lastSync = 0; }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { dropX = Math.min(WALL_R - R[g.nextTier], dropX + 22); g._lastSync = 0; }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S' || e.key === ' ') { if (!e.repeat) drop(); }
      else if (e.key === 'p' || e.key === 'P') togglePause();
      else if (e.key === 'r' || e.key === 'R') reset();
    };
    const onPointer = (e: PointerEvent) => {
      if (!g || g.over || g.paused || challengeRef.current) return;
      const rect = canvas.getBoundingClientRect(); const x = ((e.clientX - rect.left) / rect.width) * W;
      dropX = Math.max(WALL_L + R[g.nextTier], Math.min(WALL_R - R[g.nextTier], x)); g._lastSync = 0;
      if (e.type === 'pointerdown') drop();
    };
    reset();
    raf = requestAnimationFrame(loop);
    window.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('pointermove', onPointer); canvas.addEventListener('pointerdown', onPointer);
    actionsRef.current = {
      left: () => { dropX = Math.max(WALL_L + R[g.nextTier], dropX - 24); g._lastSync = 0; },
      right: () => { dropX = Math.min(WALL_R - R[g.nextTier], dropX + 24); g._lastSync = 0; },
      drop, togglePause, restart: reset, quizDone: resolveQuiz,
    };
    return () => {
      alive = false; cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('pointermove', onPointer); canvas.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  const onQuizDone = (correct: boolean, w: GameWord) => { setChallenge(null); challengeRef.current = false; actionsRef.current.quizDone?.(correct, w); };
  const act = (name: string) => actionsRef.current[name]?.();
  const chain = [0, 1, 2, 3, 4, 5].map((i) => ({ tier: i, word: wordFor(i) }));

  return (
    <div className="wm-wrap">
      <div className="wm-stage">
        <canvas ref={canvasRef} width={W} height={H} className="wm-canvas" aria-label="合成大西瓜" />
      </div>
      <div className="wm-side">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="game-hud-card" style={{ flex: 1, minWidth: 100 }}><span>得分</span><b>{formatNum(hud.score)}</b></div>
          <div className="game-hud-card" style={{ flex: 1, minWidth: 100 }}><span>合成次数</span><b>{hud.merges}</b></div>
        </div>
        <div className="game-hud-card">
          <span><Sparkles size={12} /> 下一个果实</span>
          <div className="wm-next"><span className="wm-dot" style={{ background: C[hud.nextTier], width: R[hud.nextTier] * 0.72, height: R[hud.nextTier] * 0.72 }} /><b>{wordFor(hud.nextTier).w}</b><i>{wordFor(hud.nextTier).zhShort}</i></div>
        </div>
        <div className="game-hud-card">
          <span>合成链（相同词相遇 → 下一级）</span>
          <div className="wm-chain">
            {chain.map((c) => (
              <div key={c.tier} className="wm-chain-row">
                <span className="wm-chain-dot" style={{ background: C[c.tier], width: 12 + c.tier * 3.2, height: 12 + c.tier * 3.2 }} />
                <b>{c.word.w}</b><i>{c.word.zhShort}</i>
                {c.tier < 5 && <em>→</em>}
              </div>
            ))}
          </div>
        </div>
        <div className="game-hud-card">
          <span>本局词义</span>
          <b style={{ fontSize: 21 }}>{hud.correct}/{hud.total}</b>
          <div className="tiny muted">每合成 3 次触发一次词义配对；答对 +150 分</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-soft btn-sm" onClick={() => act('togglePause')}><Pause size={14} /> {hud.paused ? '继续' : '暂停'}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => act('restart')}><RotateCcw size={14} /> 重开</button>
        </div>
        {hud.flash && <div className="sok-flash"><Trophy size={15} /> {hud.flash}</div>}
        <div className="tiny muted" style={{ lineHeight: 1.65 }}>← → 移动落点，空格 / 点击投放；手机点下方按钮。两个同级水果相撞会合成下一级单词果实；水果停在警戒线上方超过 1 秒即结束。</div>
      </div>
      <div className="game-mobile-controls wm-controls">
        <button onClick={() => act('left')} aria-label="左移"><ArrowLeft size={22} /></button>
        <button onClick={() => act('drop')} aria-label="投放" className="wm-drop-btn"><ArrowDown size={22} /> 投放</button>
        <button onClick={() => act('right')} aria-label="右移"><ArrowRight size={22} /></button>
      </div>
      <WordQuizModal word={challenge} pack={pack} title="合成词义配对" hint="答对 +150 分；答错只展示正确释义" onDone={onQuizDone} />
    </div>
  );
}
