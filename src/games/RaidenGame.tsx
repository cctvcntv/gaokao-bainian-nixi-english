import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Heart, Crosshair, Shield, Sparkles } from 'lucide-react';
import { WordQuizModal, type GameProps, type GameWord, formatNum } from './shared';
import { audio } from '../audio';

const W = 420; const H = 620;

export default function RaidenGame({ pack, onFinish }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const actionsRef = useRef<any>({});
  const challengeRef = useRef(false);
  const finishSent = useRef(false);
  const packRef = useRef(pack); packRef.current = pack;
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;
  const [challenge, setChallenge] = useState<GameWord | null>(null);
  const [hud, setHud] = useState<any>({ score: 0, kills: 0, hp: 3, wave: 1, bossHp: null, bossMax: 45, correct: 0, total: 0, paused: false, over: false, won: false, flash: '' });

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    let alive = true; let raf = 0;
    const keys: Record<string, boolean> = {};
    const pointer = { x: W / 2, y: H - 80, active: false };
    let g: any; let start = Date.now(); let wordCursor = 0;
    const stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 0.6 + Math.random() * 1.8, v: 20 + Math.random() * 60 }));

    const spawnWord = () => { const p = packRef.current; const w = p[wordCursor % p.length]; wordCursor += 1; return w; };
    const fresh = () => ({
      player: { x: W / 2, y: H - 74, hp: 3, maxHp: 3, inv: 1.2, fireCd: 0 }, bullets: [] as any[], eBullets: [] as any[], enemies: [] as any[], drops: [] as any[], parts: [] as any[], boss: null as any,
      wave: 1, kills: 0, score: 0, spawnLeft: 0, spawnTimer: 0, waveGap: 1.2, bossPending: false, bossWarn: 0,
      elapsed: 0, over: false, paused: false, flash: 0, banner: '第 1 波', bannerT: 1.6,
      quizCorrect: 0, quizTotal: 0, seen: new Set<string>(),
    });
    const sync = (force = false) => {
      if (!force && g.over === false && g.paused === false && g._lastSync && g.elapsed - g._lastSync < 0.12) return;
      g._lastSync = g.elapsed;
      setHud({ score: Math.round(g.score), kills: g.kills, hp: g.player.hp, wave: g.wave, bossHp: g.boss ? Math.max(0, g.boss.hp) : null, bossMax: g.boss?.maxHp || 45, correct: g.quizCorrect, total: g.quizTotal, paused: g.paused, over: g.over, won: !!g.won, flash: g.bannerT > 0 ? g.banner : '' });
    };

    const reset = () => {
      g = fresh(); for (const k of Object.keys(keys)) keys[k] = false;
      pointer.x = W / 2; pointer.y = H - 80; pointer.active = false; challengeRef.current = false; finishSent.current = false;
      start = Date.now(); wordCursor = 0; setChallenge(null); audio.sfx('click'); beginWave(1); sync(true);
    };
    const beginWave = (n: number) => {
      g.wave = n; g.spawnLeft = 5 + n * 2; g.spawnTimer = 0.4; g.waveGap = 0; g.banner = `第 ${n} 波`; g.bannerT = 1.5;
    };
    const spawnEnemy = () => {
      const w = spawnWord(); const roll = Math.random(); const wave = g.wave;
      const type = roll < 0.45 ? 'scout' : roll < 0.8 ? 'fighter' : 'dart';
      const baseX = 40 + Math.random() * (W - 80);
      const e: any = {
        x: baseX, baseX, y: -28, t: Math.random() * 6, phase: Math.random() * Math.PI * 2, word: w, type, r: type === 'fighter' ? 19 : 15,
        hp: type === 'fighter' ? 2 + (wave >= 3 ? 1 : 0) : 1, maxHp: type === 'fighter' ? 2 + (wave >= 3 ? 1 : 0) : 1,
        vy: type === 'dart' ? 150 + wave * 16 : type === 'fighter' ? 62 + wave * 6 : 88 + wave * 8,
        amp: type === 'scout' ? 55 + Math.random() * 35 : type === 'dart' ? 28 : 34, freq: type === 'scout' ? 1.9 : 1.2, shootCd: 1.2 + Math.random() * 1.4, hover: 0,
      };
      g.enemies.push(e);
    };
    const spawnBoss = () => {
      g.boss = { x: W / 2, y: 126, hp: 42, maxHp: 42, t: 0, shootCd: 1.2, fanCd: 2.4, hit: 0 };
      audio.sfx('start');
      g.banner = 'BOSS · 词盾母舰'; g.bannerT = 2.2; sync(true);
    };
    const finish = (won: boolean) => {
      if (finishSent.current) return; finishSent.current = true; g.over = true; g.won = won; g.paused = true;
      if (won) g.score += 2000;
      sync(true); draw();
      setTimeout(() => onFinishRef.current({ score: Math.round(g.score), correct: g.quizCorrect, total: g.quizTotal, words: [...g.seen], durationMs: Date.now() - start }), 520);
    };
    const triggerQuiz = () => {
      if (challengeRef.current || g.over) return;
      const w = spawnWord(); challengeRef.current = true; g.paused = true; sync(true); draw(); setChallenge(w);
    };
    const resolveQuiz = (correct: boolean, w: GameWord) => {
      challengeRef.current = false;
      g.quizTotal += 1;
      if (correct) {
        g.quizCorrect += 1; g.score += 320; g.eBullets = [];
        if (g.boss) {
          g.boss.hp -= 6; g.boss.hit = 0.15; audio.sfx('hit', { vol: 0.6 });
          if (g.boss.hp <= 0) { boom(g.boss.x, g.boss.y, '#ffcf7a', 42); boom(g.boss.x, g.boss.y, '#ff5b36', 28); audio.sfx('explode', { vol: 0.9 }); g.score += 1200; g.boss = null; finish(true); }
        } else {
          const n = g.enemies.length; g.enemies = []; g.kills += n; g.score += n * 40;
        }
      }
      if (w?.id) g.seen.add(w.id);
      if (!g.over) { g.paused = false; g._lastSync = -99; }
      sync(true); draw();
    };
    const boom = (x: number, y: number, color: string, n = 12) => { for (let i = 0; i < n; i += 1) { const a = Math.random() * Math.PI * 2; const sp = 30 + Math.random() * 160; g.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 + Math.random() * 0.35, max: 0.7, color, r: 1.5 + Math.random() * 2.5 }); } };
    const damageBoss = (dmg: number) => {
      if (!g.boss) return; g.boss.hp -= dmg; g.boss.hit = 0.12;
      audio.sfx('hit', { vol: 0.3 });
      if (g.boss.hp <= 0) { boom(g.boss.x, g.boss.y, '#ffcf7a', 42); boom(g.boss.x, g.boss.y, '#ff5b36', 28); audio.sfx('explode', { vol: 0.9 }); g.score += 1200; g.boss = null; finish(true); }
    };
    const killEnemy = (e: any, idx: number) => {
      g.enemies.splice(idx, 1); g.kills += 1; g.score += e.type === 'fighter' ? 130 : e.type === 'dart' ? 70 : 90;
      if (e.word?.id) g.seen.add(e.word.id);
      boom(e.x, e.y, e.type === 'fighter' ? '#a78bfa' : '#38bdf8', 12);
      audio.sfx('explode', { vol: 0.45 });
      if ((e.type === 'fighter' || Math.random() < 0.16) && g.drops.length < 2) g.drops.push({ x: e.x, y: e.y, vy: 92, t: 0 });
      if (!g.boss && g.kills > 0 && g.kills % 6 === 0) triggerQuiz();
    };

    const update = (dt: number) => {
      g.elapsed += dt; g.bannerT = Math.max(0, g.bannerT - dt); g.flash = Math.max(0, g.flash - dt);
      const p = g.player;
      // 玩家移动
      let dx = 0; let dy = 0;
      if (keys.ArrowLeft || keys.a || keys.A) dx -= 1;
      if (keys.ArrowRight || keys.d || keys.D) dx += 1;
      if (keys.ArrowUp || keys.w || keys.W) dy -= 1;
      if (keys.ArrowDown || keys.s || keys.S) dy += 1;
      if (dx || dy) { pointer.active = false; const len = Math.hypot(dx, dy) || 1; p.x += (dx / len) * 285 * dt; p.y += (dy / len) * 285 * dt; }
      else if (pointer.active) {
        const k = Math.min(1, dt * 12); p.x += (pointer.x - p.x) * k; p.y += (pointer.y - p.y) * k;
      }
      p.x = Math.max(22, Math.min(W - 22, p.x)); p.y = Math.max(130, Math.min(H - 34, p.y));
      p.inv = Math.max(0, p.inv - dt); p.fireCd -= dt;
      // 自动开火
      if (p.fireCd <= 0) {
        p.fireCd = 0.14;
        g.bullets.push({ x: p.x, y: p.y - 20, vy: -560, r: 3.2 });
        if (g.kills >= 8) { g.bullets.push({ x: p.x - 9, y: p.y - 12, vy: -560, r: 2.6 }); g.bullets.push({ x: p.x + 9, y: p.y - 12, vy: -560, r: 2.6 }); }
      }
      // 波次与生成
      if (!g.boss && !g.over) {
        if (g.spawnLeft > 0) {
          g.spawnTimer -= dt;
          if (g.spawnTimer <= 0) { spawnEnemy(); g.spawnLeft -= 1; g.spawnTimer = Math.max(0.34, 0.78 - g.wave * 0.07); }
        } else if (g.enemies.length === 0) {
          if (g.wave < 3) {
            g.waveGap -= dt;
            if (g.waveGap <= 0) beginWave(g.wave + 1);
          } else if (!g.bossPending) { g.bossPending = true; g.bossWarn = 1.4; g.banner = '警告：BOSS 接近'; g.bannerT = 1.5; }
          if (g.bossPending && g.wave === 3) { g.bossWarn -= dt; if (g.bossWarn <= 0) { g.bossPending = false; spawnBoss(); } }
        }
      }
      // 子弹
      for (let i = g.bullets.length - 1; i >= 0; i -= 1) { const b = g.bullets[i]; b.y += b.vy * dt; if (b.y < -20) g.bullets.splice(i, 1); }
      // 敌机
      for (let i = g.enemies.length - 1; i >= 0; i -= 1) {
        const e = g.enemies[i]; e.t += dt; e.y += e.vy * dt; e.x = Math.max(18, Math.min(W - 18, e.baseX + Math.sin(e.t * e.freq + e.phase) * e.amp));
        if (e.y > H + 40) { g.enemies.splice(i, 1); continue; }
        e.shootCd -= dt;
        if (e.shootCd <= 0 && e.y > 30 && e.y < H - 120) {
          e.shootCd = e.type === 'fighter' ? 1.5 : 2.1 + Math.random();
          if (e.type === 'fighter') { const a = Math.atan2(p.y - e.y, p.x - e.x); g.eBullets.push({ x: e.x, y: e.y + 14, vx: Math.cos(a) * 165, vy: Math.sin(a) * 165, r: 5, c: '#fb7185' }); }
          else if (e.type === 'scout') g.eBullets.push({ x: e.x, y: e.y + 14, vx: 0, vy: 190, r: 4.5, c: '#f97316' });
        }
        if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + 14 && p.inv <= 0) { p.hp -= 1; p.inv = 1.3; audio.sfx('hit'); boom(e.x, e.y, '#ff5b36', 14); g.enemies.splice(i, 1); if (p.hp <= 0) { finish(false); return; } }
      }
      // 补给道具（击落敌机掉落，拾取修复机体或加分）
      for (let i = g.drops.length - 1; i >= 0; i -= 1) {
        const d = g.drops[i]; d.t += dt; d.y += d.vy * dt;
        if (d.y > H + 24) { g.drops.splice(i, 1); continue; }
        if (Math.hypot(d.x - p.x, d.y - p.y) < 26) {
          g.drops.splice(i, 1);
          audio.sfx('shield');
          if (p.hp < p.maxHp) { p.hp += 1; g.banner = '补给：机体修复 +1'; } else { g.score += 150; g.banner = '补给：满血转化 +150 分'; }
          g.bannerT = 1.2;
        }
      }
      // Boss 行为
      if (g.boss) {
        const b = g.boss; b.t += dt; b.hit = Math.max(0, b.hit - dt); b.x = W / 2 + Math.sin(b.t * 0.85) * 122; b.y = 126 + Math.sin(b.t * 1.7) * 12;
        b.fanCd -= dt; b.shootCd -= dt;
        if (b.fanCd <= 0) { b.fanCd = 2.2; for (let k = -2; k <= 2; k += 1) { const a = Math.PI / 2 + k * 0.24; g.eBullets.push({ x: b.x, y: b.y + 34, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, r: 6, c: '#fb7185' }); } }
        if (b.shootCd <= 0) { b.shootCd = 1.05; for (const off of [-26, 0, 26]) { const a = Math.atan2(p.y - (b.y + 30), p.x - (b.x + off)); g.eBullets.push({ x: b.x + off, y: b.y + 30, vx: Math.cos(a) * 195, vy: Math.sin(a) * 195, r: 5, c: '#f97316' }); } }
      }
      // 敌方子弹
      for (let i = g.eBullets.length - 1; i >= 0; i -= 1) {
        const b = g.eBullets[i]; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y > H + 20 || b.y < -20 || b.x < -20 || b.x > W + 20) { g.eBullets.splice(i, 1); continue; }
        if (p.inv <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < b.r + 13) {
          g.eBullets.splice(i, 1); p.hp -= 1; p.inv = 1.4; audio.sfx('hit'); boom(p.x, p.y, '#ffcf7a', 16);
          if (p.hp <= 0) { finish(false); return; }
        }
      }
      // 玩家子弹命中
      for (let i = g.bullets.length - 1; i >= 0; i -= 1) {
        const b = g.bullets[i]; let hit = false;
        if (g.boss && Math.abs(b.x - g.boss.x) < 48 && Math.abs(b.y - g.boss.y) < 34) { g.bullets.splice(i, 1); damageBoss(1); if (g.over) return; continue; }
        for (let j = g.enemies.length - 1; j >= 0; j -= 1) {
          const e = g.enemies[j];
          if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.r + 2) {
            hit = true; e.hp -= 1; g.bullets.splice(i, 1);
            if (e.hp <= 0) killEnemy(e, j); else boom(b.x, b.y, '#fff8ec', 4);
            break;
          }
        }
        if (hit) continue;
      }
      // 粒子
      for (let i = g.parts.length - 1; i >= 0; i -= 1) { const q = g.parts[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96; if (q.life <= 0) g.parts.splice(i, 1); }
      // 星空
      for (const s of stars) { s.y += s.v * dt; if (s.y > H) { s.y = -2; s.x = Math.random() * W; } }
    };

    const drawShip = (x: number, y: number, blink = false) => {
      ctx.save(); if (blink) ctx.globalAlpha = 0.45;
      const grd = ctx.createLinearGradient(x, y - 26, x, y + 24); grd.addColorStop(0, '#e0f2fe'); grd.addColorStop(0.5, '#38bdf8'); grd.addColorStop(1, '#2563eb');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x + 18, y + 16); ctx.lineTo(x + 6, y + 10); ctx.lineTo(x, y + 20); ctx.lineTo(x - 6, y + 10); ctx.lineTo(x - 18, y + 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffcf7a'; ctx.beginPath(); ctx.ellipse(x, y + 18 + Math.random() * 6, 5, 10 + Math.random() * 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    const drawEnemy = (e: any) => {
      ctx.save(); ctx.translate(e.x, e.y);
      const col = e.type === 'fighter' ? '#a78bfa' : e.type === 'dart' ? '#f472b6' : '#38bdf8';
      ctx.fillStyle = col; ctx.beginPath();
      if (e.type === 'fighter') { ctx.moveTo(0, 20); ctx.lineTo(20, -8); ctx.lineTo(8, -18); ctx.lineTo(-8, -18); ctx.lineTo(-20, -8); ctx.closePath(); }
      else if (e.type === 'dart') { ctx.moveTo(0, 22); ctx.lineTo(12, -14); ctx.lineTo(0, -6); ctx.lineTo(-12, -14); ctx.closePath(); }
      else { ctx.moveTo(0, 18); ctx.lineTo(17, -10); ctx.lineTo(0, -16); ctx.lineTo(-17, -10); ctx.closePath(); }
      ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.arc(0, -2, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (e.maxHp > 1) { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(e.x - 17, e.y - 27, 34, 3); ctx.fillStyle = '#a78bfa'; ctx.fillRect(e.x - 17, e.y - 27, 34 * Math.max(0, e.hp / e.maxHp), 3); }
      ctx.font = 'bold 10px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff8ec';
      const label = String(e.word?.w || '').slice(0, 10); const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(8,12,25,.72)'; ctx.beginPath(); ctx.roundRect(e.x - tw / 2 - 5, e.y - 12, tw + 10, 15, 5); ctx.fill();
      ctx.fillStyle = '#ffcf7a'; ctx.fillText(label, e.x, e.y - 1);
    };
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#090e20'); bg.addColorStop(0.6, '#0b1230'); bg.addColorStop(1, '#131a3a'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (const s of stars) { ctx.fillStyle = `rgba(220,235,255,${0.25 + (s.s / 3) * 0.55})`; ctx.fillRect(s.x, s.y, s.s, s.s * 2.6); }
      // 远景光晕
      const gl = ctx.createRadialGradient(W * 0.2, 60, 4, W * 0.2, 60, 260); gl.addColorStop(0, 'rgba(109,94,252,.2)'); gl.addColorStop(1, 'rgba(109,94,252,0)'); ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
      if (!g) return;
      // 粒子
      for (const q of g.parts) { ctx.globalAlpha = Math.max(0, q.life / q.max); ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
      // Boss
      if (g.boss) {
        const b = g.boss; ctx.save(); ctx.translate(b.x, b.y);
        ctx.fillStyle = b.hit > 0 ? '#fff' : '#4c1d95'; ctx.beginPath(); ctx.moveTo(0, 38); ctx.lineTo(66, 8); ctx.lineTo(46, -24); ctx.lineTo(-46, -24); ctx.lineTo(-66, 8); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffcf7a'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#ff5b36'; ctx.beginPath(); ctx.ellipse(0, 4, 17, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.arc(-24, -4, 5, 0, Math.PI * 2); ctx.arc(24, -4, 5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // 敌机
      for (const e of g.enemies) drawEnemy(e);
      // 补给道具
      for (const d of g.drops) {
        const pulse = 1 + Math.sin(d.t * 6) * 0.12;
        ctx.save(); ctx.translate(d.x, d.y); ctx.scale(pulse, pulse);
        ctx.fillStyle = 'rgba(74,222,128,.22)'; ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#dcfce7'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 16px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', 0, 1);
        ctx.restore();
      }
      // 玩家子弹
      for (const b of g.bullets) { ctx.fillStyle = '#bae6fd'; ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r, b.r * 2.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
      // 敌方子弹
      for (const b of g.eBullets) { ctx.fillStyle = b.c; ctx.shadowColor = b.c; ctx.shadowBlur = 9; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; }
      // 玩家
      if (!g.over || g.won) drawShip(g.player.x, g.player.y, g.player.inv > 0 && Math.floor(g.player.inv * 12) % 2 === 0);
      // 顶部文字
      if (g.bannerT > 0 && g.banner) { ctx.textAlign = 'center'; ctx.font = 'bold 23px Georgia, serif'; ctx.fillStyle = 'rgba(255,207,122,.92)'; ctx.fillText(g.banner, W / 2, 78); }
      if (g.paused && !g.over && !challengeRef.current) { ctx.fillStyle = 'rgba(6,10,24,.68)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff8ec'; ctx.textAlign = 'center'; ctx.font = 'bold 28px Georgia, serif'; ctx.fillText('已暂停', W / 2, H / 2 - 6); ctx.font = '14px sans-serif'; ctx.fillStyle = 'rgba(255,248,236,.72)'; ctx.fillText('按 P 或点击继续', W / 2, H / 2 + 26); }
    };

    let prevT = 0;
    const loop = (t: number) => {
      if (!alive) return;
      if (!prevT) prevT = t;
      const dt = Math.min(0.033, (t - prevT) / 1000); prevT = t;
      if (!g.paused && !g.over) update(dt);
      draw(); sync();
      raf = requestAnimationFrame(loop);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
      keys[e.key] = true;
      if (challengeRef.current) return;
      if (e.key === 'p' || e.key === 'P') { if (!g.over) { g.paused = !g.paused; sync(true); } }
      if (e.key === 'r' || e.key === 'R') reset();
    };
    const onKeyUp = (e: KeyboardEvent) => { keys[e.key] = false; };
    const onPointer = (e: PointerEvent) => {
      if (g?.paused || g?.over) return;
      const rect = canvas.getBoundingClientRect(); const x = ((e.clientX - rect.left) / rect.width) * W; const y = ((e.clientY - rect.top) / rect.height) * H;
      pointer.x = x; pointer.y = y; pointer.active = true;
    };
    const onPointerDown = (e: PointerEvent) => { onPointer(e); if (g && !g.over && !challengeRef.current) { if (g.paused) { g.paused = false; sync(true); } } };

    reset();
    raf = requestAnimationFrame(loop);
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointermove', onPointer); canvas.addEventListener('pointerdown', onPointerDown);
    actionsRef.current = { togglePause: () => { if (g && !g.over && !challengeRef.current) { g.paused = !g.paused; sync(true); } }, restart: reset, quizDone: resolveQuiz };

    return () => {
      alive = false; cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointermove', onPointer); canvas.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  const onQuizDone = (correct: boolean, w: GameWord) => {
    setChallenge(null);
    challengeRef.current = false;
    actionsRef.current.quizDone?.(correct, w);
  };

  return (
    <div className="raiden-wrap">
      <div className="raiden-hud">
        <div className="game-hud-card"><span>得分</span><b>{formatNum(hud.score)}</b></div>
        <div className="game-hud-card"><span>击落</span><b>{hud.kills}</b><div className="tiny muted">第 {hud.wave} 波 / 4</div></div>
        <div className="game-hud-card">
          <span>机体</span>
          <div className="raiden-hp">{[0, 1, 2].map((i) => <Heart key={i} size={20} fill={i < hud.hp ? '#ff5b36' : 'none'} color={i < hud.hp ? '#ff5b36' : '#cfc7b6'} />)}</div>
        </div>
        <div className="game-hud-card"><span>词弹</span><b style={{ fontSize: 21 }}>{hud.correct}/{hud.total}</b><div className="tiny muted">每 6 击落触发空投</div></div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-soft btn-sm" onClick={() => actionsRef.current.togglePause?.()}><Pause size={14} /> {hud.paused ? '继续' : '暂停'}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => actionsRef.current.restart?.()}><RotateCcw size={14} /> 重开</button>
        </div>
      </div>
      {hud.bossHp !== null && (
        <div className="boss-bar">
          <div className="row between"><span><Shield size={14} /> BOSS · 词盾母舰</span><b>{Math.max(0, hud.bossHp)} / {hud.bossMax}</b></div>
          <div className="boss-track"><div style={{ width: `${Math.max(0, Math.min(100, (hud.bossHp / hud.bossMax) * 100))}%` }} /></div>
        </div>
      )}
      <div className="raiden-stage">
        <canvas ref={canvasRef} width={W} height={H} className="raiden-canvas" aria-label="雷电2000" />
        <div className="raiden-side">
          <div className="game-hud-card">
            <span><Sparkles size={12} /> 词汇空投规则</span>
            <div className="raiden-rule">每击落 6 架敌机，战场暂停并空投一道词义题：<b>答对</b>释放全屏清弹（Boss 直接掉 6 格血），<b>答错</b>只展示正确释义，不扣血。</div>
          </div>
          <div className="game-hud-card">
            <span><Crosshair size={12} /> 操作</span>
            <div className="raiden-rule">方向键 / WASD 移动，自动开火；手机按住并拖动屏幕即可移动。P 暂停，R 重开。击落 8 架后火力升级为三发；击落精英敌机可能掉落绿色「+」补给，拾取修复 1 点机体（满血则 +150 分）。</div>
          </div>
          <div className="game-hud-card">
            <span>战场提示</span>
            <div className="raiden-rule">敌机机身会带着本局词包的单词，击落即算“遇见”；集中注意力在子弹之间找空隙，别为了看清单词撞弹。</div>
          </div>
          {hud.flash && <div className="sok-flash"><Sparkles size={15} /> {hud.flash}</div>}
        </div>
      </div>
      <WordQuizModal word={challenge} pack={pack} title="词汇空投 · 空格清弹" hint="答对释放全屏清弹，Boss 掉 6 格血；答错只展示正确释义" onDone={onQuizDone} />
    </div>
  );
}
