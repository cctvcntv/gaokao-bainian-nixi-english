import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Heart } from 'lucide-react';
import { recordGameMistake, type GameProps, type GameWord } from './shared';
import { audio } from '../audio';
import { ModePicker, WgHud, lettersOf, letterOptions, playTone, speakWord, useElapsed, useRaf, wordOptions } from './wordGameKit';
import { fmtClock, shuffle } from '../api';

type GMode = 'listen' | 'spell';
const W = 720; const H = 440;
const LANES = [185, 360, 535];
const MAX_HEARTS = 3;
const MAX_NITRO = 2;
const PLAYER_Y = 330;
const ROUNDS_LISTEN = 10;
const ROUNDS_SPELL = 6;

interface Gate { x: number; y: number; text: string; correct: boolean; flash: '' | 'ok' | 'bad' }
interface Row { word: GameWord; gates: Gate[]; resolved: boolean; resultShown: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; size: number }
interface RoundInfo { word: GameWord; typed: number; hadError: boolean }

export default function DashGame({ pack, onFinish }: GameProps) {
  const [mode, setMode] = useState<GMode | null>(null);
  const [phase, setPhase] = useState<'pick' | 'playing' | 'over'>('pick');
  const [runKey, setRunKey] = useState(0);
  const [hud, setHud] = useState({ score: 0, combo: 0, hearts: MAX_HEARTS, nitro: 0, round: 0, totalRounds: 0, correct: 0, total: 0, speed: 1 });
  const [prompt, setPrompt] = useState<{ w: string; zh: string } | null>(null);
  const [spellProgress, setSpellProgress] = useState<{ typed: string; length: number } | null>(null);
  const [banner, setBanner] = useState('');
  const [result, setResult] = useState<any>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const modeRef = useRef<GMode | null>(null);
  const queueRef = useRef<GameWord[]>([]);
  const idxRef = useRef(0);
  const rowRef = useRef<Row | null>(null);
  const roundRef = useRef<RoundInfo | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const laneRef = useRef(0);
  const carXRef = useRef(LANES[0]);
  const scrollRef = useRef(0);
  const lockRef = useRef(false);
  const stateRef = useRef({ score: 0, combo: 0, hearts: MAX_HEARTS, nitro: 0, correct: 0, total: 0, round: 0, totalRounds: 0, speed: 1 });
  const touchedRef = useRef<string[]>([]);
  const timersRef = useRef<number[]>([]);
  const aliveRef = useRef(true);
  const bannerTimer = useRef<number | null>(null);
  const { sec, elapsedMs } = useElapsed(phase === 'playing', runKey);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      timersRef.current.forEach((t) => window.clearTimeout(t)); timersRef.current = [];
      if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    };
  }, []);

  const later = (fn: () => void, ms: number) => { const t = window.setTimeout(() => { if (aliveRef.current) fn(); }, ms); timersRef.current.push(t); };
  const flashBanner = (text: string, ms = 900) => {
    setBanner(text);
    if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => { if (aliveRef.current) setBanner(''); }, ms);
  };
  const syncHud = () => { const s = stateRef.current; setHud({ score: s.score, combo: s.combo, hearts: s.hearts, nitro: s.nitro, round: s.round, totalRounds: s.totalRounds, correct: s.correct, total: s.total, speed: s.speed }); };
  const boom = (x: number, y: number, color: string, n = 14) => {
    for (let i = 0; i < n; i += 1) { const a = Math.random() * Math.PI * 2; const sp = 50 + Math.random() * 170; particlesRef.current.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, maxLife: 0.35 + Math.random() * 0.4, color, size: 2 + Math.random() * 3 }); }
  };

  const finishGame = useCallback(() => {
    if (phaseRef.current === 'over') return;
    phaseRef.current = 'over';
    const s = stateRef.current;
    const r = { score: Math.round(s.score), correct: s.correct, total: s.total, words: [...new Set(touchedRef.current)], durationMs: elapsedMs(), hearts: s.hearts };
    setPhase('over'); setResult(r);
    onFinish(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onFinish]);

  const makeGates = (opts: { text: string; correct: boolean }[]): Gate[] => LANES.map((x, i) => ({ x, y: -64, text: opts[i]?.text || '', correct: !!opts[i]?.correct, flash: '' }));

  const startRound = useCallback((idx: number) => {
    const list = queueRef.current;
    if (idx >= list.length) { finishGame(); return; }
    idxRef.current = idx;
    const word = list[idx];
    roundRef.current = { word, typed: 0, hadError: false };
    touchedRef.current.push(word.id);
    const s = stateRef.current; s.round = idx + 1; s.speed = 1 + Math.min(0.6, idx * 0.05);
    syncHud();
    setPrompt({ w: word.w, zh: word.zhShort || word.zh });
    lockRef.current = false;
    if (modeRef.current === 'listen') {
      rowRef.current = { word, gates: makeGates(wordOptions(pack, word, 3)), resolved: false, resultShown: false };
      setSpellProgress(null);
    } else {
      rowRef.current = { word, gates: makeGates(letterOptions(word.w, 0, 3)), resolved: false, resultShown: false };
      setSpellProgress({ typed: '', length: lettersOf(word.w).length });
    }
    // 把车预置到安全的中道，避免上一轮车道惯性导致误撞
    laneRef.current = 1;
    later(() => speakWord(word.w), 220);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, finishGame]);

  const startWithMode = (m: GMode) => {
    timersRef.current.forEach((t) => window.clearTimeout(t)); timersRef.current = [];
    modeRef.current = m;
    const totalRounds = m === 'listen' ? ROUNDS_LISTEN : ROUNDS_SPELL;
    queueRef.current = shuffle(pack).slice(0, totalRounds);
    stateRef.current = { score: 0, combo: 0, hearts: MAX_HEARTS, nitro: 0, correct: 0, total: 0, round: 0, totalRounds, speed: 1 };
    rowRef.current = null; roundRef.current = null; particlesRef.current = []; touchedRef.current = [];
    laneRef.current = 1; carXRef.current = LANES[1]; scrollRef.current = 0; lockRef.current = false;
    setMode(m); setResult(null); setBanner(''); setSpellProgress(null);
    setPhase('playing'); setRunKey((k) => k + 1);
    window.setTimeout(() => { if (aliveRef.current) startRound(0); }, 120);
    audio.sfx('start');
  };

  /** 结算当前这一排门：以玩家所在车道为准 */
  const resolveRow = useCallback(() => {
    const row = rowRef.current; const info = roundRef.current;
    if (!row || !info || row.resolved) return;
    row.resolved = true;
    const s = stateRef.current;
    const lane = laneRef.current;
    const gate = row.gates[lane];
    s.total += 1;
    if (gate && gate.correct) {
      gate.flash = 'ok';
      s.combo += 1; const streakBonus = s.combo > 0 && s.combo % 5 === 0 ? 50 : 0;
      const gotNitro = streakBonus > 0 && s.nitro < MAX_NITRO;
      if (gotNitro) s.nitro += 1;
      const bonus = 100 + Math.min(100, (s.combo - 1) * 10) + streakBonus; s.score += bonus;
      boom(gate.x, gate.y, '#4ade80', 18);
      audio.sfx('correct'); audio.sfx(s.combo > 1 ? 'combo' : 'coin', { combo: s.combo });
      if (gotNitro) audio.sfx('shield');
      if (modeRef.current === 'listen') {
        if (!info.hadError) s.correct += 1;
        syncHud(); flashBanner(`冲门成功 +${bonus}${streakBonus ? ' · 5连击奖励' : ''}${gotNitro ? ' · 氮气护盾 +1' : ''}`, 850);
        lockRef.current = true;
        later(() => startRound(idxRef.current + 1), 420);
      } else {
        info.typed += 1;
        const ls = lettersOf(row.word.w);
        const typedStr = ls.slice(0, info.typed).join('');
        setSpellProgress({ typed: typedStr, length: ls.length });
        if (info.typed >= ls.length) {
          if (!info.hadError) s.correct += 1;
          s.score += 80; syncHud(); flashBanner(`拼写完成 +${bonus + 80}${gotNitro ? ' · 氮气护盾 +1' : ''}`, 900);
          lockRef.current = true;
          later(() => startRound(idxRef.current + 1), 480);
        } else {
          syncHud(); laneRef.current = 1;
          rowRef.current = { word: row.word, gates: makeGates(letterOptions(row.word.w, info.typed, 3)), resolved: false, resultShown: false };
        }
      }
    } else {
      gate && (gate.flash = 'bad');
      info.hadError = true;
      recordGameMistake(row.word.id);
      s.combo = 0;
      if (s.nitro > 0) {
        s.nitro -= 1;
        boom(LANES[lane], 330, '#fbbf24', 16);
        audio.sfx('shield'); audio.sfx('wrong', { vol: 0.5 });
        syncHud();
        if (modeRef.current === 'listen') {
          lockRef.current = true;
          flashBanner(`氮气护盾抵消撞击！正确是「${row.word.w}」`, 1050);
          later(() => startRound(idxRef.current + 1), 780);
        } else {
          flashBanner(`氮气护盾抵消！剩余 ⚡x${s.nitro}，再试一次`, 850);
          laneRef.current = 1;
          rowRef.current = { word: row.word, gates: makeGates(letterOptions(row.word.w, info.typed, 3)), resolved: false, resultShown: false };
        }
        return;
      }
      s.hearts = Math.max(0, s.hearts - 1);
      boom(LANES[lane], 330, '#ff6b6b', 14);
      audio.sfx('wrong'); audio.sfx('hit', { vol: 0.6 });
      syncHud();
      if (s.hearts <= 0) { lockRef.current = true; flashBanner('护盾耗尽', 800); later(() => finishGame(), 600); return; }
      if (modeRef.current === 'listen') {
        lockRef.current = true; flashBanner(`撞错门了，正确是「${row.word.w}」`, 1000);
        later(() => startRound(idxRef.current + 1), 720);
      } else {
        flashBanner('字母不对，再试一次', 650);
        laneRef.current = 1;
        rowRef.current = { word: row.word, gates: makeGates(letterOptions(row.word.w, info.typed, 3)), resolved: false, resultShown: false };
      }
    }
  }, [finishGame, startRound]);

  /* rAF 渲染 */
  useRaf((dt, now) => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const running = phaseRef.current === 'playing';
    const speed = stateRef.current.speed;

    // 黄昏天空 + 远山 + 草地
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#13233f'); sky.addColorStop(0.42, '#1c3a5e'); sky.addColorStop(1, '#0f2c22');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, 108, H); ctx.fillRect(612, 0, 108, H);
    // 草地条纹
    if (running) scrollRef.current = (scrollRef.current + 240 * speed * dt) % 80;
    ctx.fillStyle = 'rgba(134,239,172,.14)';
    for (let y = -80 + scrollRef.current; y < H; y += 80) { ctx.fillRect(16, y, 58, 26); ctx.fillRect(646, y + 14, 58, 26); }
    // 路灯
    for (let y = -80 + scrollRef.current; y < H + 80; y += 160) {
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(74, y, 5, 44); ctx.fillRect(641, y + 20, 5, 44);
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(76, y, 7, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(643, y + 20, 7, 0, Math.PI * 2); ctx.fill();
    }
    // 公路
    ctx.fillStyle = '#1e293b'; ctx.fillRect(100, 0, 520, H);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(100, 0, 8, H); ctx.fillRect(612, 0, 8, H);
    ctx.strokeStyle = 'rgba(250,204,21,.85)'; ctx.lineWidth = 6; ctx.setLineDash([34, 30]); ctx.lineDashOffset = -scrollRef.current * 1.6;
    ctx.beginPath(); ctx.moveTo(LANES[0] + 88, 0); ctx.lineTo(LANES[0] + 88, H); ctx.moveTo(LANES[1] + 88, 0); ctx.lineTo(LANES[1] + 88, H); ctx.stroke();
    ctx.setLineDash([]);

    // 速度线
    if (running) {
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const x = 120 + ((i * 97 + now / 8) % 480); const y = (i * 71 + now / 3 * speed) % H;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 26); ctx.stroke();
      }
    }

    // 玩家目标车道高亮
    const targetLane = laneRef.current;
    ctx.fillStyle = 'rgba(56,189,248,.08)';
    ctx.fillRect(LANES[targetLane] - 82, 0, 164, H);

    // 玩家赛车
    carXRef.current += (LANES[targetLane] - carXRef.current) * Math.min(1, dt * 12);
    const cx = carXRef.current; const cy = PLAYER_Y;
    // 车影
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(cx, cy + 44, 36, 9, 0, 0, Math.PI * 2); ctx.fill();
    // 尾焰
    ctx.fillStyle = 'rgba(251,146,60,.85)';
    ctx.beginPath(); ctx.moveTo(cx - 16, cy + 34); ctx.lineTo(cx - 8, cy + 54 + Math.random() * 8); ctx.lineTo(cx, cy + 34); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + 16, cy + 34); ctx.lineTo(cx + 8, cy + 54 + Math.random() * 8); ctx.lineTo(cx, cy + 34); ctx.closePath(); ctx.fill();
    // 氮气护盾光环
    if (stateRef.current.nitro > 0) {
      const pulse = 0.55 + Math.sin(now / 180) * 0.25;
      ctx.save();
      ctx.strokeStyle = `rgba(250,204,21,${pulse})`; ctx.lineWidth = 4;
      ctx.shadowColor = '#facc15'; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.ellipse(cx, cy, 50, 62, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // 车身
    const body = ctx.createLinearGradient(cx - 30, cy - 40, cx + 30, cy + 34);
    body.addColorStop(0, '#fb923c'); body.addColorStop(0.55, '#f43f5e'); body.addColorStop(1, '#be123c');
    ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(cx - 27, cy - 38, 54, 72, 14); ctx.fill();
    // 轮胎
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.roundRect(cx - 34, cy - 24, 10, 22, 4); ctx.fill(); ctx.beginPath(); ctx.roundRect(cx + 24, cy - 24, 10, 22, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(cx - 34, cy + 12, 10, 22, 4); ctx.fill(); ctx.beginPath(); ctx.roundRect(cx + 24, cy + 12, 10, 22, 4); ctx.fill();
    // 挡风与条纹
    ctx.fillStyle = '#bae6fd'; ctx.beginPath(); ctx.roundRect(cx - 17, cy - 22, 34, 20, 7); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.roundRect(cx - 5, cy + 2, 10, 26, 4); ctx.fill();
    ctx.fillStyle = '#fff7ed'; ctx.beginPath(); ctx.arc(cx - 17, cy + 30, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(cx + 17, cy + 30, 5, 0, Math.PI * 2); ctx.fill();

    // 门与前进
    const row = rowRef.current;
    if (row && running) {
      if (!row.resolved) {
        const first = row.gates[0]; first.y += 178 * speed * dt;
        for (const g of row.gates) g.y = first.y;
      }
      for (const g of row.gates) {
        if (g.y < -80) continue;
        // 门柱
        ctx.fillStyle = 'rgba(148,163,184,.55)'; ctx.fillRect(g.x - 68, g.y - 34, 6, 78); ctx.fillRect(g.x + 62, g.y - 34, 6, 78);
        // 门牌
        const gw = g.text.length > 8 ? 132 : 116; const gh = 46;
        const grad = ctx.createLinearGradient(g.x - gw / 2, g.y - gh / 2, g.x + gw / 2, g.y + gh / 2);
        if (g.flash === 'ok') { grad.addColorStop(0, '#34d399'); grad.addColorStop(1, '#059669'); }
        else if (g.flash === 'bad') { grad.addColorStop(0, '#f87171'); grad.addColorStop(1, '#b91c1c'); }
        else { grad.addColorStop(0, '#2563eb'); grad.addColorStop(1, '#0891b2'); }
        ctx.fillStyle = grad; ctx.strokeStyle = g.flash === 'bad' ? '#fecaca' : '#93c5fd'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.roundRect(g.x - gw / 2, g.y - gh / 2, gw, gh, 14); ctx.fill(); ctx.stroke();
        // 车道高亮标记
        if (LANES[targetLane] === g.x && !row.resolved) {
          ctx.strokeStyle = 'rgba(250,204,21,.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 6]);
          ctx.strokeRect(g.x - gw / 2 - 6, g.y - gh / 2 - 6, gw + 12, gh + 12); ctx.setLineDash([]);
        }
        ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${g.text.length > 8 ? 18 : 22}px "Segoe UI", "PingFang SC", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(g.text, g.x, g.y + 1);
      }
      if (!row.resolved && row.gates[0].y >= PLAYER_Y - 8) resolveRow();
      if (row.resolved && row.gates[0].flash && row.gates[0].y < H + 90) {
        for (const g of row.gates) g.y += 200 * dt;
      }
    }

    // 粒子
    particlesRef.current = particlesRef.current.filter((pt) => {
      pt.life += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 100 * dt;
      if (pt.life >= pt.maxLife) return false;
      ctx.globalAlpha = Math.max(0, 1 - pt.life / pt.maxLife); ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill(); return true;
    });
    ctx.globalAlpha = 1;
    // 玩家线
    ctx.strokeStyle = 'rgba(250,204,21,.45)'; ctx.lineWidth = 2; ctx.setLineDash([8, 7]); ctx.beginPath(); ctx.moveTo(100, PLAYER_Y + 44); ctx.lineTo(620, PLAYER_Y + 44); ctx.stroke(); ctx.setLineDash([]);
  }, phase === 'playing');

  /* 输入 */
  useEffect(() => {
    if (phase !== 'playing') return;
    const down = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) { e.preventDefault(); laneRef.current = Math.max(0, laneRef.current - 1); playTone(440, 0.04, 'triangle', 0.03); }
      if (['ArrowRight', 'd', 'D'].includes(e.key)) { e.preventDefault(); laneRef.current = Math.min(2, laneRef.current + 1); playTone(440, 0.04, 'triangle', 0.03); }
      if (['1', '2', '3'].includes(e.key)) { e.preventDefault(); laneRef.current = Number(e.key) - 1; playTone(440, 0.04, 'triangle', 0.03); }
      if (e.key === ' ') { e.preventDefault(); speakWord(prompt?.w || ''); }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [phase, prompt?.w]);

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing') return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0; let dist = Infinity;
    LANES.forEach((lx, i) => { const d = Math.abs(x - lx); if (d < dist) { dist = d; best = i; } });
    laneRef.current = best;
  };

  const modes: any = useMemo(() => [
    { id: 'listen', title: '听音选词', sub: '换道冲过单词门', icon: 'listen', tone: 'green', badge: '10 题' },
    { id: 'spell', title: '字母拼写', sub: '依次穿过字母门', icon: 'spell', tone: 'cyan', badge: '6 词' },
  ], []);

  if (phase === 'pick') {
    return <ModePicker title="单词疾跑" emoji="🏎️" tagline="听着发音在公路上换道，冲进写着正确单词 / 字母的大门" modes={modes} onPick={(m) => startWithMode(m as GMode)} />;
  }

  return (
    <div className="wg-stage wg-dash">
      <div className="wg-canvas-wrap">
        <canvas ref={canvasRef} className="wg-canvas" onClick={onCanvasClick} aria-label="单词疾跑游戏画面" />
        <div className="wg-jet-hud">
          <WgHud
            left={<span className="wg-hud-brand">🏎️ 单词疾跑 · {mode === 'listen' ? '听音选词' : '字母拼写'}</span>}
            stats={[
              { label: '得分', value: hud.score },
              { label: '连击', value: `x${hud.combo}`, hot: hud.combo > 1 },
              { label: '进度', value: `${Math.min(hud.round, hud.totalRounds)}/${hud.totalRounds}` },
              { label: '耗时', value: fmtClock(sec) },
            ]}
            right={(
              <span className="wg-hud-right">
                <span className={`wg-nitro ${hud.nitro > 0 ? 'on' : ''}`} title="每 5 连击获得 1 层氮气护盾，可抵消一次撞错">⚡x{hud.nitro}</span>
                <span className="wg-hearts" aria-label={`剩余护盾 ${hud.hearts}`}>{Array.from({ length: MAX_HEARTS }).map((_, i) => <Heart key={i} size={16} className={i < hud.hearts ? 'on' : 'off'} fill={i < hud.hearts ? '#fb7185' : 'none'} />)}</span>
              </span>
            )}
            onQuit={() => setPhase('pick')}
          />
        </div>
        <div className="wg-target">
          <button className="wg-speak-btn" onClick={() => speakWord(prompt?.w || '')} title="再听一次（空格）"><Volume2 size={16} /></button>
          {mode === 'listen' ? (
            <div className="wg-target-text">听发音，冲进正确的单词门 <span>（← → / A D 或点击车道）</span></div>
          ) : (
            <div className="wg-target-text">
              <span className="wg-target-zh">{prompt?.zh}</span>
              <span className="wg-spell-typed">{spellProgress?.typed || ''}{Array.from({ length: Math.max(0, (spellProgress?.length || 0) - (spellProgress?.typed?.length || 0)) }).map((_, i) => <i key={i}>_</i>)}</span>
            </div>
          )}
        </div>
        {banner && <div className="wg-banner">{banner}</div>}
        {result && <div className="wg-over-line">本局结束 · 得分 {result.score} · 正在上报成绩…</div>}
      </div>
      <div className="wg-controls-hint">← → / A D 换道 · 1–3 直达车道 · 点击车道 · 空格重听</div>
    </div>
  );
}
