import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Heart } from 'lucide-react';
import { recordGameMistake, type GameProps, type GameWord } from './shared';
import { audio } from '../audio';
import { ModePicker, WgHud, lettersOf, letterOptions, speakWord, useElapsed, useRaf, wordOptions } from './wordGameKit';
import { fmtClock, shuffle } from '../api';

type GMode = 'listen' | 'spell';
const W = 720; const H = 440;
const MAX_HEARTS = 3;

interface Enemy { x: number; y: number; baseY: number; phase: number; text: string; correct: boolean; dead: boolean; flash: '' | 'ok' | 'bad'; flashAt: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string; size: number }
interface Pickup { x: number; y: number; kind: 'shield' | 'star'; born: number }
interface Laser { x1: number; y1: number; x2: number; y2: number; life: number; color: string }
interface RoundInfo { word: GameWord; options: { text: string; correct: boolean }[]; typed: number; hadError: boolean }

const ROUNDS_LISTEN = 10;
const ROUNDS_SPELL = 6;
const BOSS_HP = 3;

export default function JetGame({ pack, onFinish }: GameProps) {
  const [mode, setMode] = useState<GMode | null>(null);
  const [phase, setPhase] = useState<'pick' | 'playing' | 'over'>('pick');
  const [runKey, setRunKey] = useState(0);
  const [hud, setHud] = useState({ score: 0, combo: 0, hearts: MAX_HEARTS, round: 0, totalRounds: 0, correct: 0, total: 0 });
  const [prompt, setPrompt] = useState<{ w: string; zh: string; phonetic: string } | null>(null);
  const [spellProgress, setSpellProgress] = useState<{ typed: string; length: number; wrong: boolean } | null>(null);
  const [banner, setBanner] = useState('');
  const [result, setResult] = useState<any>(null);
  const [boss, setBoss] = useState<{ hp: number; maxHp: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef<GMode | null>(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const roundRef = useRef<RoundInfo | null>(null);
  const queueRef = useRef<GameWord[]>([]);
  const idxRef = useRef(0);
  const enemiesRef = useRef<Enemy[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const lasersRef = useRef<Laser[]>([]);
  const pickupsRef = useRef<Pickup[]>([]);
  const starsRef = useRef<{ x: number; y: number; s: number; r: number; a: number }[]>([]);
  const playerRef = useRef({ x: W / 2, targetX: W / 2, keys: new Set<string>() });
  const stateRef = useRef({ score: 0, combo: 0, hearts: MAX_HEARTS, correct: 0, total: 0, round: 0, totalRounds: 0 });
  const lockRef = useRef(false);
  const bossRef = useRef({ active: false, hp: 0, maxHp: BOSS_HP });
  const touchedRef = useRef<string[]>([]);
  const timersRef = useRef<number[]>([]);
  const runKeyRef = useRef(0);
  const aliveRef = useRef(true);
  const bannerTimer = useRef<number | null>(null);
  const { sec, elapsedMs } = useElapsed(phase === 'playing', runKey);

  useEffect(() => {
    aliveRef.current = true;
    starsRef.current = Array.from({ length: 80 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 16 + Math.random() * 46, r: 0.6 + Math.random() * 1.5, a: 0.25 + Math.random() * 0.6 }));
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

  const syncHud = () => {
    const s = stateRef.current;
    setHud({ score: s.score, combo: s.combo, hearts: s.hearts, round: s.round, totalRounds: s.totalRounds, correct: s.correct, total: s.total });
  };

  const spawnParticles = (x: number, y: number, color: string, n = 16) => {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2; const sp = 60 + Math.random() * 200;
      particlesRef.current.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, maxLife: 0.35 + Math.random() * 0.45, color, size: 2 + Math.random() * 3.5 });
    }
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

  const buildEnemies = useCallback((opts: { text: string; correct: boolean }[], count: number) => {
    const xs = count === 4 ? [104, 274, 446, 616] : count === 3 ? [180, 360, 540] : [96, 240, 384, 528, 640].slice(0, count);
    enemiesRef.current = opts.map((o, i) => ({ x: xs[i] ?? (W / (count + 1)) * (i + 1), y: -46 - i * 26, baseY: 128 + (i % 2) * 26, phase: Math.random() * 6, text: o.text, correct: o.correct, dead: false, flash: '', flashAt: 0 }));
  }, []);

  const startRound = useCallback((idx: number) => {
    const list = queueRef.current;
    if (idx >= list.length) { finishGame(); return; }
    if (modeRef.current === 'listen' && idx >= ROUNDS_LISTEN && !bossRef.current.active) {
      bossRef.current = { active: true, hp: BOSS_HP, maxHp: BOSS_HP };
      setBoss({ hp: BOSS_HP, maxHp: BOSS_HP });
    }
    idxRef.current = idx;
    const word = list[idx];
    roundRef.current = { word, options: [], typed: 0, hadError: false };
    touchedRef.current.push(word.id);
    const s = stateRef.current; s.round = idx + 1; syncHud();
    lockRef.current = false;
    if (modeRef.current === 'listen') {
      const opts = wordOptions(pack, word, 4);
      roundRef.current.options = opts;
      buildEnemies(opts, 4);
      setPrompt({ w: word.w, zh: word.zhShort || word.zh, phonetic: word.phonetic || '' });
      setSpellProgress(null);
      later(() => speakWord(word.w), 280);
    } else {
      const ls = lettersOf(word.w);
      const opts = letterOptions(word.w, 0, 3);
      roundRef.current.options = opts;
      buildEnemies(opts, 3);
      setPrompt({ w: word.w, zh: word.zhShort || word.zh, phonetic: word.phonetic || '' });
      setSpellProgress({ typed: '', length: ls.length, wrong: false });
      later(() => speakWord(word.w), 280);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, buildEnemies, finishGame]);

  const startWithMode = (m: GMode) => {
    timersRef.current.forEach((t) => window.clearTimeout(t)); timersRef.current = [];
    modeRef.current = m; runKeyRef.current += 1; runKeyRef.current = Date.now();
    const totalRounds = m === 'listen' ? ROUNDS_LISTEN : ROUNDS_SPELL;
    const regular = shuffle(pack).slice(0, totalRounds);
    queueRef.current = m === 'listen' ? [...regular, ...shuffle(pack).slice(0, BOSS_HP)] : regular;
    bossRef.current = { active: false, hp: 0, maxHp: BOSS_HP };
    setBoss(null);
    stateRef.current = { score: 0, combo: 0, hearts: MAX_HEARTS, correct: 0, total: 0, round: 0, totalRounds };
    enemiesRef.current = []; particlesRef.current = []; lasersRef.current = []; pickupsRef.current = []; touchedRef.current = [];
    playerRef.current.x = W / 2; playerRef.current.targetX = W / 2;
    lockRef.current = false; setBanner(''); setSpellProgress(null);
    setMode(m); setResult(null); setPhase('playing'); setRunKey((k) => k + 1);
    window.setTimeout(() => { if (aliveRef.current) startRound(0); }, 120);
    audio.sfx('start');
  };

  /* ---------------- 射击判定 ---------------- */
  const shoot = useCallback((enemyIndex: number) => {
    if (phaseRef.current !== 'playing' || lockRef.current) return;
    const info = roundRef.current; const enemy = enemiesRef.current[enemyIndex];
    if (!info || !enemy || enemy.dead) return;
    const s = stateRef.current;
    const px = playerRef.current.x; const py = 378;
    lasersRef.current.push({ x1: px, y1: py, x2: enemy.x, y2: enemy.y, life: 0.22, color: enemy.correct ? '#5eead4' : '#ff6b6b' });
    const now = performance.now();
    enemy.dead = true;
    s.total += 1;

    if (enemy.correct) {
      enemy.flash = 'ok'; enemy.flashAt = now;
      spawnParticles(enemy.x, enemy.y, '#5eead4', 18);
      s.combo += 1;
      const streakBonus = s.combo > 0 && s.combo % 5 === 0 ? 50 : 0;
      const bonus = 100 + Math.min(100, (s.combo - 1) * 10) + streakBonus;
      s.score += bonus;
      audio.sfx('laser'); audio.sfx(s.combo > 1 ? 'combo' : 'correct', { combo: s.combo });
      audio.sfx('explode', { vol: 0.6 });
      // 每 3 连击掉落一个可点击补给（护盾 / 星币）
      if (s.combo > 0 && s.combo % 3 === 0 && pickupsRef.current.length < 2) {
        const kind: Pickup['kind'] = s.combo % 6 === 0 ? 'star' : 'shield';
        pickupsRef.current.push({ x: 88 + Math.random() * (W - 176), y: 166 + Math.random() * 112, kind, born: performance.now() });
      }
      if (modeRef.current === 'listen') {
        lockRef.current = true;
        if (!info.hadError) s.correct += 1;
        if (bossRef.current.active) {
          const b = bossRef.current;
          b.hp = Math.max(0, b.hp - 1);
          if (b.hp <= 0) {
            s.score += 300;
            bossRef.current = { active: false, hp: 0, maxHp: BOSS_HP };
            setBoss(null); syncHud();
            audio.sfx('win');
            flashBanner(`击毁词海母舰 +300${streakBonus ? ' · 5连击奖励' : ''}`, 1100);
            later(() => finishGame(), 920);
          } else {
            s.score += 80;
            setBoss({ hp: b.hp, maxHp: b.maxHp }); syncHud();
            audio.sfx('hit', { vol: 0.8 });
            flashBanner(`命中母舰 +${bonus + 80} · 剩余装甲 ${b.hp}/${b.maxHp}`, 850);
            later(() => startRound(idxRef.current + 1), 560);
          }
        } else {
          syncHud(); flashBanner(`击落正确 +${bonus}${streakBonus ? ' · 5连击奖励' : ''}`, 750);
          later(() => startRound(idxRef.current + 1), 520);
        }
      } else {
        const word = info.word; const ls = lettersOf(word.w);
        info.typed += 1;
        const typedStr = ls.slice(0, info.typed).join('');
        setSpellProgress({ typed: typedStr, length: ls.length, wrong: false });
        if (info.typed >= ls.length) {
          lockRef.current = true;
          if (!info.hadError) s.correct += 1;
          s.score += 80; syncHud(); flashBanner(`拼写完成 +${bonus + 80}`, 800);
          later(() => startRound(idxRef.current + 1), 620);
        } else {
          syncHud();
          buildEnemies(letterOptions(word.w, info.typed, 3), 3);
        }
      }
    } else {
      enemy.flash = 'bad'; enemy.flashAt = now;
      info.hadError = true;
      recordGameMistake(info.word.id);
      s.combo = 0; s.hearts = Math.max(0, s.hearts - 1);
      spawnParticles(enemy.x, enemy.y, '#ff6b6b', 14);
      audio.sfx('wrong'); audio.sfx('hit', { vol: 0.6 });
      syncHud();
      if (s.hearts <= 0) {
        lockRef.current = true; flashBanner('护盾耗尽', 800);
        later(() => finishGame(), 620);
        return;
      }
      if (modeRef.current === 'listen') {
        lockRef.current = true;
        flashBanner(`听错了，是「${info.word.w}」`, 1000);
        later(() => startRound(idxRef.current + 1), 760);
      } else {
        flashBanner('字母不对，再试一次', 650);
        const target = enemiesRef.current.findIndex((e) => e.correct);
        if (target >= 0) { enemiesRef.current[target].dead = false; enemiesRef.current[target].flash = ''; }
        // 重新生成当前字母的选项，避免直接背位置
        const ls = lettersOf(info.word.w);
        buildEnemies(letterOptions(info.word.w, info.typed, 3), 3);
        void ls;
      }
    }
  }, [buildEnemies, finishGame, startRound]);

  /* rAF 渲染 */
  useRaf((dt, now) => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 背景
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070d24'); bg.addColorStop(0.55, '#0b1940'); bg.addColorStop(1, '#122a5e');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const neb = ctx.createRadialGradient(600, 60, 0, 600, 60, 260);
    neb.addColorStop(0, 'rgba(94,234,212,.18)'); neb.addColorStop(1, 'rgba(94,234,212,0)');
    ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H);
    // 星空
    ctx.fillStyle = '#dbeafe';
    for (const st of starsRef.current) {
      st.y += (st.s * dt) * (phaseRef.current === 'playing' ? 1 : 0.35);
      if (st.y > H) { st.y = -2; st.x = Math.random() * W; }
      ctx.globalAlpha = st.a; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 玩家
    const p = playerRef.current;
    let dir = 0;
    if (p.keys.has('ArrowLeft') || p.keys.has('a')) dir -= 1;
    if (p.keys.has('ArrowRight') || p.keys.has('d')) dir += 1;
    if (dir !== 0) p.targetX = Math.max(46, Math.min(W - 46, p.targetX + dir * 330 * dt));
    p.x += (p.targetX - p.x) * Math.min(1, dt * 10);
    const px = p.x; const py = 382;
    // 尾焰
    const flame = ctx.createLinearGradient(px - 14, py + 14, px + 14, py + 42);
    flame.addColorStop(0, 'rgba(94,234,212,.9)'); flame.addColorStop(0.5, 'rgba(56,189,248,.55)'); flame.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = flame; ctx.beginPath(); ctx.moveTo(px - 10, py + 12); ctx.lineTo(px + 10, py + 12); ctx.lineTo(px + (Math.random() - 0.5) * 8, py + 34 + Math.random() * 10); ctx.closePath(); ctx.fill();
    // 机翼与机身
    ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.moveTo(px - 34, py + 10); ctx.lineTo(px - 8, py - 2); ctx.lineTo(px + 8, py - 2); ctx.lineTo(px + 34, py + 10); ctx.lineTo(px + 10, py + 6); ctx.lineTo(px - 10, py + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.moveTo(px, py - 26); ctx.lineTo(px + 13, py + 4); ctx.lineTo(px + 8, py + 14); ctx.lineTo(px - 8, py + 14); ctx.lineTo(px - 13, py + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(px, py - 4, 5.5, 0, Math.PI * 2); ctx.fill();

    // 敌机
    const enemies = enemiesRef.current;
    for (const e of enemies) {
      if (e.dead && now - e.flashAt > 260) continue;
      if (!e.dead && e.y < e.baseY) e.y = Math.min(e.baseY, e.y + 180 * dt);
      const bob = e.dead ? 0 : Math.sin(now / 520 + e.phase) * 6;
      const ey = e.y + bob;
      const w = e.text.length > 10 ? 118 : 106; const h = 48;
      ctx.save();
      if (e.dead && e.flash === 'ok') ctx.globalAlpha = Math.max(0, 1 - (now - e.flashAt) / 260);
      if (e.dead && e.flash === 'bad') { ctx.translate((Math.random() - 0.5) * 6, 0); }
      // 光晕
      const glow = ctx.createRadialGradient(e.x, ey, 10, e.x, ey, w * 0.7);
      const tone = e.dead && e.flash === 'bad' ? 'rgba(248,113,113,.35)' : 'rgba(56,189,248,.28)';
      glow.addColorStop(0, tone); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(e.x, ey, w * 0.7, 0, Math.PI * 2); ctx.fill();
      // 船体
      const grad = ctx.createLinearGradient(e.x - w / 2, ey - h / 2, e.x + w / 2, ey + h / 2);
      if (e.dead && e.flash === 'ok') { grad.addColorStop(0, '#34d399'); grad.addColorStop(1, '#059669'); }
      else if (e.dead && e.flash === 'bad') { grad.addColorStop(0, '#f87171'); grad.addColorStop(1, '#b91c1c'); }
      else { grad.addColorStop(0, '#1e3a8a'); grad.addColorStop(1, '#0e7490'); }
      ctx.fillStyle = grad; ctx.strokeStyle = e.dead && e.flash === 'bad' ? '#fecaca' : '#7dd3fc'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(e.x - w / 2, ey - h / 2, w, h, 22); ctx.fill(); ctx.stroke();
      // 舷窗灯
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(e.x - w / 2 + 16, ey, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(e.x + w / 2 - 16, ey, 4, 0, Math.PI * 2); ctx.fill();
      // 文字
      ctx.fillStyle = '#f8fafc'; ctx.font = `800 ${e.text.length > 8 ? 19 : 23}px "Segoe UI", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(e.text, e.x, ey + 1);
      ctx.restore();
    }

    // 补给道具（点击拾取）
    const nowP = performance.now();
    pickupsRef.current = pickupsRef.current.filter((pk) => nowP - pk.born < 7000);
    for (const pk of pickupsRef.current) {
      const left = 7000 - (nowP - pk.born);
      const pulse = 1 + Math.sin(nowP / 150) * 0.1;
      const py = pk.y + Math.sin(nowP / 420 + pk.x) * 6;
      ctx.save(); ctx.translate(pk.x, py); ctx.scale(pulse, pulse);
      ctx.globalAlpha = left < 1200 ? Math.max(0.3, left / 1200) : 1;
      ctx.fillStyle = pk.kind === 'shield' ? 'rgba(56,189,248,.24)' : 'rgba(250,204,21,.24)';
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pk.kind === 'shield' ? '#0ea5e9' : '#f59e0b';
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 15px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(pk.kind === 'shield' ? '🛡' : '★', 0, 1);
      ctx.restore();
    }

    // 激光
    lasersRef.current = lasersRef.current.filter((l) => { l.life -= dt; return l.life > 0; });
    for (const l of lasersRef.current) {
      ctx.strokeStyle = l.color; ctx.lineWidth = 4; ctx.globalAlpha = Math.max(0, l.life / 0.22);
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // 粒子
    particlesRef.current = particlesRef.current.filter((pt) => {
      pt.life += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 120 * dt;
      if (pt.life >= pt.maxLife) return false;
      ctx.globalAlpha = Math.max(0, 1 - pt.life / pt.maxLife); ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      return true;
    });
    ctx.globalAlpha = 1;

    // 母舰阶段：顶部红色警戒光晕
    if (bossRef.current.active) {
      const warn = ctx.createLinearGradient(0, 0, 0, 120);
      warn.addColorStop(0, 'rgba(239,68,68,.32)'); warn.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = warn; ctx.fillRect(0, 0, W, 120);
    }
  }, phase === 'playing');

  /* 键盘事件 */
  useEffect(() => {
    if (phase !== 'playing') return;
    const down = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D'].includes(e.key)) { playerRef.current.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key); e.preventDefault(); }
      if (e.key === ' ') { e.preventDefault(); speakWord(prompt?.w || ''); }
      if (['1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); shoot(Number(e.key) - 1); }
    };
    const up = (e: KeyboardEvent) => { playerRef.current.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [phase, shoot, prompt?.w]);

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing') return;
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W; const y = ((e.clientY - rect.top) / rect.height) * H;
    playerRef.current.targetX = Math.max(46, Math.min(W - 46, x));
    // 优先判定补给道具（即使当前锁定也能拾取）
    const arr = pickupsRef.current;
    for (let i = arr.length - 1; i >= 0; i -= 1) {
      const pk = arr[i];
      const py = pk.y + Math.sin(performance.now() / 420 + pk.x) * 6;
      if (Math.hypot(x - pk.x, y - py) <= 30) {
        arr.splice(i, 1);
        const s = stateRef.current;
        if (pk.kind === 'shield') {
          if (s.hearts < MAX_HEARTS) { s.hearts += 1; flashBanner('拾取护盾补给 · 护盾 +1', 950); }
          else { s.score += 100; flashBanner('拾取护盾补给 · 满盾转化 +100 分', 950); }
          audio.sfx('shield');
        } else {
          s.score += 120; flashBanner('拾取星币补给 · +120 分', 950); audio.sfx('coin');
        }
        syncHud();
        return;
      }
    }
    if (lockRef.current) return;
    const idx = enemiesRef.current.findIndex((en) => {
      if (en.dead) return false;
      const bob = Math.sin(performance.now() / 520 + en.phase) * 6;
      return Math.abs(x - en.x) < 62 && Math.abs(y - (en.y + bob)) < 30;
    });
    if (idx >= 0) shoot(idx);
  };

  const modes: any = useMemo(() => [
    { id: 'listen', title: '听音选词', sub: '击落听到的单词', icon: 'listen', tone: 'cyan', badge: '10 题' },
    { id: 'spell', title: '字母拼写', sub: '按顺序击落字母', icon: 'spell', tone: 'violet', badge: '6 词' },
  ], []);

  if (phase === 'pick') {
    return <ModePicker title="词海战机" emoji="🚀" tagline="听发音锁定目标，击落写着正确单词 / 字母的敌机" modes={modes} onPick={(m) => startWithMode(m as GMode)} />;
  }

  return (
    <div className="wg-stage wg-jet">
      <div className="wg-canvas-wrap">
        <canvas ref={canvasRef} className="wg-canvas" onClick={onCanvasClick} aria-label="词海战机游戏画面" />
        <div className="wg-jet-hud">
          <WgHud
            left={<span className="wg-hud-brand">🚀 词海战机 · {mode === 'listen' ? '听音选词' : '字母拼写'}</span>}
            stats={[
              { label: '得分', value: hud.score },
              { label: '连击', value: `x${hud.combo}`, hot: hud.combo > 1 },
              boss ? { label: '母舰装甲', value: `${boss.hp}/${boss.maxHp}`, hot: true } : { label: '进度', value: `${Math.min(hud.round, hud.totalRounds)}/${hud.totalRounds}` },
              { label: '耗时', value: fmtClock(sec) },
            ]}
            right={<span className="wg-hearts" aria-label={`剩余护盾 ${hud.hearts}`}>{Array.from({ length: MAX_HEARTS }).map((_, i) => <Heart key={i} size={16} className={i < hud.hearts ? 'on' : 'off'} fill={i < hud.hearts ? '#fb7185' : 'none'} />)}</span>}
            onQuit={() => setPhase('pick')}
          />
        </div>
        <div className="wg-target">
          <button className="wg-speak-btn" onClick={() => speakWord(prompt?.w || '')} title="再听一次（空格）"><Volume2 size={16} /></button>
          {mode === 'listen' ? (
            <div className="wg-target-text">
              {boss ? '母舰来袭！听发音，击落正确单词削弱装甲' : '听发音，击落正确的单词'} <span>（点击敌机 / 按 1–4）</span>
            </div>
          ) : (
            <div className="wg-target-text">
              <span className="wg-target-zh">{prompt?.zh}</span>
              <span className="wg-spell-typed">{spellProgress?.typed || ''}{Array.from({ length: Math.max(0, (spellProgress?.length || 0) - (spellProgress?.typed?.length || 0)) }).map((_, i) => <i key={i}>_</i>)}</span>
            </div>
          )}
        </div>
        {boss && (
          <div className="wg-boss-bar" role="status" aria-label={`母舰装甲 ${boss.hp}/${boss.maxHp}`}>
            <span className="wbb-name">👾 词海母舰</span>
            <span className="wbb-hp">{Array.from({ length: boss.maxHp }).map((_, i) => <i key={i} className={i < boss.hp ? 'on' : 'off'} />)}</span>
            <small>答对削弱装甲 · 击毁 +300 分</small>
          </div>
        )}
        {banner && <div className="wg-banner">{banner}</div>}
        {result && <div className="wg-over-line">本局结束 · 得分 {result.score} · 正在上报成绩…</div>}
      </div>
      <div className="wg-controls-hint">← → / A D 移动战机 · 点击敌机或按 1–4 开火 · 每 3 连击掉落 🛡/★ 补给可点击拾取 · 空格重听</div>
    </div>
  );
}
