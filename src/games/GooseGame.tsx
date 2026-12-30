import { useEffect, useRef, useState } from 'react';
import { Play, Heart, Timer, Flame, Target, Trophy, ArrowRight, Sparkles } from 'lucide-react';
import { speakText } from '../api';
import { audio } from '../audio';
import { recordGameMistake, type GameProps, type GameWord, formatNum } from './shared';

const HOLES = 12; const GAME_SEC = 60; const WAVE_MS = 2700;

function GooseSvg() {
  return (
    <svg viewBox="0 0 110 92" className="goose-svg" aria-hidden="true">
      <ellipse cx="52" cy="62" rx="33" ry="23" fill="#fff8ec" />
      <path d="M70 52 C77 34 65 24 77 18" fill="none" stroke="#fff8ec" strokeWidth="14" strokeLinecap="round" />
      <circle cx="80" cy="19" r="12" fill="#fff8ec" />
      <polygon points="90,19 105,24 90,28" fill="#fb923c" />
      <circle cx="84" cy="16" r="2.4" fill="#141b2d" />
      <path d="M38 58 Q52 46 68 60 Q54 72 38 58 Z" fill="#f1e4cd" />
      <path d="M22 76 Q52 86 84 76" fill="none" stroke="#fb923c" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export default function GooseGame({ pack, onFinish }: GameProps) {
  const packRef = useRef(pack); packRef.current = pack;
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;
  const r = useRef<any>({ slots: Array(HOLES).fill(null), target: null, visible: false, playing: false, started: false, score: 0, hearts: 3, combo: 0, correct: 0, total: 0, seen: new Set<string>(), wordCursor: 0, waveTimer: null, nextTimer: null, tick: null, startedAt: 0, timeLeft: GAME_SEC, waveId: 0, lastClick: -1, flash: '', finished: false, reason: '' });
  const [ui, setUi] = useState<any>({ slots: Array(HOLES).fill(null), target: null, visible: false, playing: false, started: false, score: 0, hearts: 3, combo: 0, correct: 0, total: 0, timeLeft: GAME_SEC, waveId: 0, flash: '', reason: '', lastClick: -1 });

  const sync = (extra: any = {}) => setUi({ ...r.current, seen: undefined, slots: [...r.current.slots], ...extra });
  const clearTimers = () => { clearTimeout(r.current.waveTimer); clearTimeout(r.current.nextTimer); clearInterval(r.current.tick); r.current.waveTimer = null; r.current.nextTimer = null; r.current.tick = null; };
  useEffect(() => () => clearTimers(), []);

  const nextWord = (): GameWord => {
    const p = packRef.current; const cur = r.current;
    let w = p[cur.wordCursor % p.length]; cur.wordCursor += 1;
    if (p.length > 1 && cur.target && w.id === cur.target.id) { w = p[cur.wordCursor % p.length]; cur.wordCursor += 1; }
    return w;
  };

  const scheduleHide = () => {
    clearTimeout(r.current.waveTimer);
    r.current.waveTimer = setTimeout(() => {
      const cur = r.current; if (!cur.playing || !cur.visible) return;
      cur.visible = false; sync();
      cur.nextTimer = setTimeout(() => { if (!cur.playing) return; cur.visible = true; cur.waveId += 1; scheduleHide(); sync(); }, 480);
    }, WAVE_MS);
  };

  const spawnWave = (newTarget?: GameWord) => {
    const cur = r.current; const p = packRef.current;
    if (newTarget) cur.target = newTarget; else if (!cur.target) cur.target = nextWord();
    const target = cur.target;
    const holes = Array.from({ length: HOLES }, (_, i) => i);
    for (let i = holes.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [holes[i], holes[j]] = [holes[j], holes[i]]; }
    const slots: (GameWord | null)[] = Array(HOLES).fill(null);
    const targetHole = holes[0]; slots[targetHole] = target;
    const others = p.filter((w) => w.id !== target.id);
    const used = new Set<string>([target.id]);
    for (let k = 1; k <= 4; k += 1) {
      let pick: GameWord | undefined;
      for (let tries = 0; tries < 30; tries += 1) { const cand = others[Math.floor(Math.random() * others.length)] || p[Math.floor(Math.random() * p.length)]; if (cand && !used.has(cand.id)) { pick = cand; break; } }
      if (!pick) pick = others[k % Math.max(1, others.length)] || p[0];
      if (pick) { used.add(pick.id); slots[holes[k]] = pick; }
    }
    cur.slots = slots; cur.visible = true; cur.waveId += 1; cur.lastClick = -1;
    scheduleHide(); sync();
  };

  const endGame = (reason: string) => {
    const cur = r.current; if (cur.finished) return; cur.finished = true; cur.playing = false; cur.reason = reason; cur.visible = false;
    clearTimers(); sync();
    const result = { score: Math.round(cur.score), correct: cur.correct, total: cur.total, words: [...cur.seen], durationMs: Date.now() - cur.startedAt };
    setTimeout(() => onFinishRef.current(result), 450);
  };

  const begin = () => {
    clearTimers();
    const cur = r.current;
    Object.assign(cur, { slots: Array(HOLES).fill(null), target: null, visible: false, playing: true, started: true, score: 0, hearts: 3, combo: 0, correct: 0, total: 0, seen: new Set<string>(), wordCursor: 0, timeLeft: GAME_SEC, waveId: 0, lastClick: -1, flash: '', finished: false, reason: '' });
    cur.startedAt = Date.now();
    audio.unlock(); audio.sfx('start');
    spawnWave(nextWord());
    cur.tick = setInterval(() => {
      if (!cur.playing) return;
      cur.timeLeft = Math.max(0, GAME_SEC - (Date.now() - cur.startedAt) / 1000);
      sync();
      if (cur.timeLeft <= 0) endGame('time');
    }, 100);
  };

  const clickHole = (i: number) => {
    const cur = r.current; if (!cur.playing || !cur.visible) return;
    const w: GameWord | null = cur.slots[i]; if (!w || !cur.target) return;
    if (w.id === cur.target.id) {
      const newCombo = cur.combo + 1;
      const milestone = newCombo % 5 === 0;
      const gain = 100 + cur.combo * 20 + (milestone ? 80 : 0);
      cur.score += gain; cur.combo = newCombo; cur.correct += 1; cur.total += 1; cur.seen.add(w.id); cur.lastClick = i;
      cur.flash = `抓到了！${w.w} · ${w.zhShort}  +${gain}${cur.combo >= 2 ? ` · 连击 ×${cur.combo}` : ''}${milestone ? ' · 5连击奖励 +80' : ''}`;
      audio.sfx('correct'); if (cur.combo > 1) audio.sfx('combo', { combo: cur.combo });
      speakText(w.w);
      const next = nextWord();
      cur.target = next;
      spawnWave(next);
    } else {
      recordGameMistake(w.id);
      audio.sfx('wrong'); audio.sfx('hit', { vol: 0.5 });
      cur.combo = 0; cur.total += 1; cur.hearts -= 1; cur.seen.add(w.id); cur.lastClick = i;
      cur.slots[i] = null;
      cur.flash = `抓错了：${w.w} 是「${w.zhShort}」，不是当前目标`;
      sync();
      if (cur.hearts <= 0) endGame('lose');
    }
  };

  const { target, slots, visible, playing, started, hearts, score, combo, timeLeft, flash, lastClick } = ui;
  const timeRatio = Math.max(0, Math.min(1, timeLeft / GAME_SEC));

  return (
    <div className="goose-wrap">
      <div className="goose-top">
        <div className="goose-target-card">
          <div className="row" style={{ gap: 6 }}><Target size={15} /><span>抓出下面这个意思的大鹅</span></div>
          <div className="goose-target-zh">{target ? target.zhShort : '准备好了吗？'}</div>
          {target && <div className="goose-target-hint">首字母 <b>{String(target.w)[0].toUpperCase()}</b> · {String(target.w).length} 个字母 · 点击叼着对应英文单词的大鹅</div>}
        </div>
        <div className="goose-hud">
          <div className="game-hud-card"><span>得分</span><b>{formatNum(score)}</b></div>
          <div className="game-hud-card"><span>连击</span><b style={{ color: combo >= 2 ? '#ff5b36' : undefined }}>×{combo}</b><div className="tiny muted">最高连击不断加分</div></div>
          <div className="game-hud-card"><span>生命</span><div className="goose-hearts">{[0, 1, 2].map((i) => <Heart key={i} size={21} fill={i < hearts ? '#e05a3a' : 'none'} color={i < hearts ? '#e05a3a' : '#cfc7b6'} />)}</div><div className="tiny muted">抓错扣一颗心</div></div>
          <div className="game-hud-card"><span>词义正确</span><b style={{ fontSize: 21 }}>{ui.correct}/{ui.total}</b></div>
        </div>
      </div>

      <div className="goose-timebar">
        <div className="row between" style={{ marginBottom: 4 }}><span className={`row ${timeLeft <= 10 ? 'goose-urgent' : ''}`} style={{ gap: 5 }}><Timer size={14} /> 剩余 {Math.ceil(timeLeft)} 秒</span><span className="tiny muted">60 秒内抓得越多，连击越高</span></div>
        <div className="bar" style={{ height: 8 }}><div className="bar-fill" style={{ width: `${timeRatio * 100}%`, background: timeLeft <= 10 ? '#d9472f' : 'linear-gradient(90deg,#ff5b36,#ffb703)' }} /></div>
      </div>

      <div className="goose-board-wrap">
        <div className={`goose-grid ${visible ? 'is-up' : 'is-down'}`}>
          {Array.from({ length: HOLES }).map((_, i) => {
            const w: GameWord | null = slots?.[i] || null;
            return (
              <div key={i} className="goose-hole-cell">
                <div className="goose-hole" />
                {playing && visible && w && (
                  <button key={`${ui.waveId}-${i}`} className={`goose ${lastClick === i ? 'clicked' : ''}`} onClick={() => clickHole(i)} aria-label={`大鹅 ${w.w}`}>
                    <span className="goose-word">{w.w}</span>
                    <GooseSvg />
                  </button>
                )}
                {playing && !visible && <div className="goose-bush">沙沙沙…</div>}
              </div>
            );
          })}
        </div>

        {!started && (
          <div className="goose-overlay">
            <div className="goose-overlay-card">
              <div className="iq-badge"><Target size={28} /></div>
              <div className="iq-title">抓大鹅 · 词义抓捕</div>
              <div className="iq-sub">60 秒 · 3 颗心 · 按中文提示抓出对应英文大鹅</div>
              <div className="iq-rules">
                <div><b>规则</b><span>顶部给出中文释义、首字母与字母数；鹅群里只有一只叼着正确英文单词，点它即可抓住。</span></div>
                <div><b>连击</b><span>连续抓对每次多加 20 分，每满 5 连击额外 +80 分；抓错扣一颗心、连击清零并记入错词本。</span></div>
                <div><b>走位</b><span>每 2.7 秒鹅群会躲回洞里再冒出来；心用完或 60 秒结束即结算。</span></div>
              </div>
              <button className="btn btn-primary btn-lg" onClick={begin}><Play size={17} /> 开始抓鹅</button>
            </div>
          </div>
        )}
        {started && !playing && (
          <div className="goose-overlay">
            <div className="goose-overlay-card">
              <div className="iq-badge"><Trophy size={28} /></div>
              <div className="iq-title">{ui.reason === 'time' ? '时间到！' : '三颗心用完了'}</div>
              <div className="iq-sub">本局得分 {formatNum(score)} · 词义 {ui.correct}/{ui.total} · 正在结算…</div>
            </div>
          </div>
        )}
      </div>

      <div className="goose-flash-row">
        {flash ? <div className="goose-flash"><Sparkles size={15} /> {flash}</div> : <div className="tiny muted">抓对会朗读单词；抓错时多看一眼正确释义，下一次就不会认错。{pack.length > 0 && `本局词包共 ${pack.length} 个词。`}</div>}
      </div>
      <WordListHint pack={pack} />
    </div>
  );
}

function WordListHint({ pack }: { pack: GameWord[] }) {
  return (
    <div className="goose-wordhint">
      <span className="tiny muted">本局可能出现的词（英文，不显示释义）：</span>
      {pack.slice(0, 6).map((w) => <span key={w.id} className="game-word-chip"><b>{w.w}</b></span>)}
      {pack.length > 6 && <span className="tiny muted">等 {pack.length} 个</span>}
    </div>
  );
}
