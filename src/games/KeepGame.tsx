import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Heart, Shield, Info, Bomb } from 'lucide-react';
import { recordGameMistake, type GameProps, type GameWord } from './shared';
import { audio } from '../audio';
import { ModePicker, SpellBox, WgHud, speakWord, wordOptions } from './wordGameKit';
import { fmtClock, shuffle } from '../api';

type GMode = 'defend' | 'idle';
type Stage = 'pick' | 'spell' | 'done';
const TOTAL_WAVES: Record<GMode, number> = { defend: 10, idle: 8 };
const MAX_HEARTS = 5;
const MARCH_MS = 8000;

interface Enemy { id: number; text: string; correct: boolean; picked: boolean }

export default function KeepGame({ pack, onFinish }: GameProps) {
  const [mode, setMode] = useState<GMode | null>(null);
  const [phase, setPhase] = useState<'pick' | 'playing' | 'over'>('pick');
  const [runKey, setRunKey] = useState(0);
  const [wave, setWave] = useState(0);
  const [word, setWord] = useState<GameWord | null>(null);
  const [enemies, setEnemies] = useState<Enemy[]>([]);
  const [stage, setStage] = useState<Stage>('pick');
  const [hud, setHud] = useState({ score: 0, combo: 0, hearts: MAX_HEARTS, correct: 0, total: 0, lv: 1 });
  const [banner, setBanner] = useState('');
  const [boom, setBoom] = useState(false);
  const [castleHit, setCastleHit] = useState(false);
  const [sec, setSec] = useState(0);
  const [marchKey, setMarchKey] = useState(0);

  const queueRef = useRef<GameWord[]>([]);
  const stateRef = useRef({ score: 0, combo: 0, hearts: MAX_HEARTS, correct: 0, total: 0, wave: 0, lv: 1 });
  const modeRef = useRef<GMode>('defend');
  const stageRef = useRef<Stage>('pick');
  const waveResolvedRef = useRef(false);
  const touchedRef = useRef<string[]>([]);
  const timersRef = useRef<number[]>([]);
  const aliveRef = useRef(true);
  const startRef = useRef(Date.now());
  const bannerTimer = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const wordRef = useRef<GameWord | null>(null);
  const spellDoneRef = useRef(false);
  const pickAtRef = useRef(Date.now());
  const onFinishRef = useRef(onFinish); onFinishRef.current = onFinish;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      timersRef.current.forEach((t) => window.clearTimeout(t)); timersRef.current = [];
      if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => setSec(Math.floor((Date.now() - startRef.current) / 1000)), 250);
    return () => window.clearInterval(id);
  }, [phase, runKey]);

  const later = (fn: () => void, ms: number) => { const t = window.setTimeout(() => { if (aliveRef.current) fn(); }, ms); timersRef.current.push(t); };
  const flashBanner = (text: string, ms = 1100) => {
    setBanner(text);
    if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => { if (aliveRef.current) setBanner(''); }, ms);
  };
  const syncHud = () => { const s = stateRef.current; setHud({ score: s.score, combo: s.combo, hearts: s.hearts, correct: s.correct, total: s.total, lv: s.lv }); };
  const setStageSafe = (s: Stage) => { stageRef.current = s; setStage(s); };

  const finishGame = useCallback((reason: 'win' | 'lose' | 'done') => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const s = stateRef.current;
    const r = { score: Math.round(s.score), correct: s.correct, total: s.total, words: [...new Set(touchedRef.current)], durationMs: Date.now() - startRef.current, reason };
    setPhase('over');
    onFinishRef.current(r);
  }, []);

  const loseHeart = () => {
    const s = stateRef.current;
    if (modeRef.current !== 'defend') { syncHud(); return false; }
    s.hearts = Math.max(0, s.hearts - 1);
    syncHud();
    if (s.hearts <= 0) { setStageSafe('done'); later(() => finishGame('lose'), 760); return true; }
    return false;
  };

  const startWave = useCallback((idx: number) => {
    const queue = queueRef.current;
    if (idx >= queue.length) { finishGame('done'); return; }
    const w = queue[idx];
    const opts = wordOptions(pack, w, 3);
    waveResolvedRef.current = false;
    stateRef.current.wave = idx + 1;
    wordRef.current = w;
    setWave(idx + 1); setWord(w);
    setEnemies(opts.map((o, i) => ({ id: idx * 10 + i, text: o.text, correct: o.correct, picked: false })));
    setBoom(false); setCastleHit(false); setStageSafe('pick'); syncHud();
    setMarchKey((k) => k + 1);
    touchedRef.current.push(w.id);
    pickAtRef.current = Date.now();
    later(() => speakWord(w.w), 280);
    // 挑战赛：小怪 8 秒后闯进城门（练习赛不限时）
    if (modeRef.current === 'defend') {
      later(() => {
        if (waveResolvedRef.current || stageRef.current !== 'pick') return;
        const s = stateRef.current;
        waveResolvedRef.current = true;
        s.total += 1; s.combo = 0;
        recordGameMistake(w.id);
        setCastleHit(true);
        audio.sfx('wrong'); audio.sfx('hit', { vol: 0.7 });
        const dead = loseHeart();
        flashBanner(`城门被撞！正确单词是「${w.w}」`, 1200);
        if (dead) return;
        later(() => startWave(idx + 1), 1150);
      }, MARCH_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, finishGame]);

  const startWithMode = (m: GMode) => {
    timersRef.current.forEach((t) => window.clearTimeout(t)); timersRef.current = [];
    modeRef.current = m;
    queueRef.current = shuffle(pack).slice(0, TOTAL_WAVES[m]);
    stateRef.current = { score: 0, combo: 0, hearts: MAX_HEARTS, correct: 0, total: 0, wave: 0, lv: 1 };
    touchedRef.current = []; finishedRef.current = false; waveResolvedRef.current = false;
    stageRef.current = 'pick'; startRef.current = Date.now();
    setMode(m); setBanner(''); setBoom(false); setCastleHit(false); setSec(0); setWave(0); setWord(null); setEnemies([]); setStage('pick');
    setPhase('playing'); setRunKey((k) => k + 1); syncHud();
    audio.sfx('start');
    later(() => startWave(0), 140);
  };

  const pickEnemy = (i: number) => {
    if (phase !== 'playing' || stageRef.current !== 'pick' || waveResolvedRef.current) return;
    const w = wordRef.current; const list = enemies; const target = list[i]; if (!w || !target) return;
    const s = stateRef.current;
    waveResolvedRef.current = true;
    setEnemies((prev) => prev.map((e, idx) => ({ ...e, picked: idx === i })));
    if (target.correct) {
      const quick = Date.now() - pickAtRef.current < 2600;
      const pickBonus = quick ? 30 : 10;
      s.score += pickBonus; syncHud();
      audio.sfx('correct');
      flashBanner(`听音命中 +${pickBonus}${quick ? '（神速）' : ''}！再拼出单词发射炮塔`, 1000);
      setStageSafe('spell');
    } else {
      s.total += 1; s.combo = 0;
      recordGameMistake(w.id);
      audio.sfx('wrong');
      const dead = loseHeart();
      flashBanner(`认错了！正确是「${w.w}」`, 1100);
      if (dead) return;
      later(() => startWave(s.wave), 1150); // s.wave 已是下一波索引
    }
  };

  const onSpellWrong = () => {
    const s = stateRef.current;
    recordGameMistake(wordRef.current?.id);
    s.combo = 0; syncHud();
    const dead = loseHeart();
    if (dead) return;
    flashBanner(modeRef.current === 'defend' ? '拼错了，爱心 -1，再试一次' : '拼错啦，练习模式不扣爱心', 800);
  };

  const onSpellDone = () => {
    if (phase !== 'playing' || stageRef.current !== 'spell' || finishedRef.current) return;
    // 防止重复触发
    if (spellDoneRef.current) return;
    spellDoneRef.current = true;
    const s = stateRef.current;
    s.total += 1; s.correct += 1; s.combo += 1;
    const nextLv = Math.min(3, 1 + Math.floor(s.correct / 3));
    const lvUp = nextLv > s.lv;
    if (lvUp) s.lv = nextLv;
    const gain = Math.round((100 + Math.min(120, (s.combo - 1) * 15)) * (1 + 0.2 * (s.lv - 1)));
    s.score += gain;
    const healed = modeRef.current === 'defend' && s.combo > 0 && s.combo % 5 === 0 && s.hearts < MAX_HEARTS;
    if (healed) s.hearts += 1;
    syncHud();
    setBoom(true);
    audio.sfx('boom'); later(() => audio.sfx(s.combo > 1 ? 'combo' : 'coin', { combo: s.combo }), 120);
    if (lvUp) audio.sfx('shield');
    flashBanner(`炮塔 Lv${s.lv} 轰击 +${gain}${lvUp ? ` · 升级 Lv${s.lv}（反击 +20%）` : ''}${healed ? ' · 5连击修复城墙 +1 爱心' : ''}`, 1100);
    setStageSafe('done');
    later(() => {
      if (s.wave >= queueRef.current.length) { finishGame('done'); return; }
      spellDoneRef.current = false;
      startWave(s.wave);
    }, 980);
  };

  useEffect(() => { if (phase === 'playing') spellDoneRef.current = false; }, [phase, runKey]);

  /* 键盘 1–3 选择小怪 */
  useEffect(() => {
    if (phase !== 'playing') return;
    const fn = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (stageRef.current === 'pick' && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); pickEnemy(Number(e.key) - 1); }
      if (e.key === ' ') { e.preventDefault(); speakWord(wordRef.current?.w || ''); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, enemies]);

  const modes: any = useMemo(() => [
    { id: 'defend', title: '守城挑战', sub: '听音建塔再拼写 · 5 颗爱心', icon: 'defend', tone: 'violet', badge: '10 波' },
    { id: 'idle', title: '守城练习', sub: '不限时 · 不扣爱心', icon: 'practice', tone: 'green', badge: '8 波' },
  ], []);

  if (phase === 'pick') {
    return <ModePicker title="单词堡垒" emoji="🏰" tagline="听发音找出举着正确单词的小怪，再拼写出来让炮塔开火守城" modes={modes} onPick={(m) => startWithMode(m as GMode)} />;
  }

  const isDefend = mode === 'defend';
  const totalWaves = mode ? TOTAL_WAVES[mode] : 0;

  return (
    <div className="wg-stage wg-keep">
      <div className="keep-wrap">
        <WgHud
          left={<span className="wg-hud-brand">🏰 单词堡垒 · {isDefend ? '守城挑战' : '守城练习'} · 炮塔 Lv{hud.lv}</span>}
          stats={[
            { label: '得分', value: hud.score },
            { label: '连击', value: `x${hud.combo}`, hot: hud.combo > 1 },
            { label: '波次', value: `${Math.min(wave, totalWaves)}/${totalWaves}` },
            { label: '耗时', value: fmtClock(sec) },
          ]}
          right={isDefend ? <span className="wg-hearts" aria-label={`剩余爱心 ${hud.hearts}`}>{Array.from({ length: MAX_HEARTS }).map((_, i) => <Heart key={i} size={16} className={i < hud.hearts ? 'on' : 'off'} fill={i < hud.hearts ? '#fb7185' : 'none'} />)}</span> : <span className="wg-chip"><Shield size={13} /> 练习模式</span>}
          onQuit={() => setPhase('pick')}
        />

        <div className={`keep-scene ${castleHit ? 'castle-hit' : ''}`}>
          <div className="keep-sky"><span className="ks-moon" /><span className="ks-star s1" /><span className="ks-star s2" /><span className="ks-star s3" /><span className="ks-hill" /></div>
          {word && stage === 'pick' && (
            <div className="keep-prompt">
              <button className="wg-speak-btn" onClick={() => speakWord(word.w)} title="再听一次（空格）"><Volume2 size={16} /></button>
              <span>听发音，找出举着正确单词的小怪</span>
              <small>{isDefend ? '8 秒后抵达城门 · 点击或按 1–3' : '不限时，想清楚再选 · 点击或按 1–3'}</small>
            </div>
          )}
          <div className="keep-track">
            {enemies.map((e, i) => {
              const frozen = stage !== 'pick' || waveResolvedRef.current;
              return (
                <button
                  key={`${marchKey}-${e.id}`}
                  className={`keep-monster lane-${i} ${stage === 'pick' && !waveResolvedRef.current ? 'marching' : 'frozen'} ${e.picked ? (e.correct ? 'right' : 'wrong') : ''} ${boom && e.correct ? 'boom' : ''}`}
                  style={{ animationDuration: `${MARCH_MS}ms` }}
                  onClick={() => pickEnemy(i)}
                  disabled={stage !== 'pick'}
                >
                  <span className="km-face">{e.correct && boom ? '💥' : i === 0 ? '👾' : i === 1 ? '🐲' : '🦖'}</span>
                  <span className="km-sign">{e.text}</span>
                  <span className="km-num">{i + 1}</span>
                </button>
              );
            })}
            {boom && <div className="keep-boom">💥</div>}
          </div>
          <div className="keep-castle">
            <div className="kc-flag">⚑</div>
            <div className="kc-body">🏰</div>
            <div className="kc-cannon">{(stage === 'spell' || boom) ? '🧨' : '🛡️'}</div>
            <div className={`kc-level lv${hud.lv}`}>炮塔 Lv{hud.lv}</div>
            <div className="kc-label">你的堡垒</div>
          </div>
        </div>

        {banner && <div className="keep-banner">{banner}</div>}

        {word && stage === 'spell' && (
          <div className="clash-panel spell keep-panel">
            <div className="clash-ask">
              <button className="wg-speak-btn" onClick={() => speakWord(word.w)} title="再听一次"><Volume2 size={16} /></button>
              <div>
                <div className="clash-ask-title"><Bomb size={15} /> 锁定目标！拼出单词，让炮塔开火</div>
                <div className="clash-ask-sub">按顺序输入字母，拼对击败小怪{isDefend ? '；拼错爱心 -1' : '；练习模式不扣爱心'}</div>
              </div>
            </div>
            <SpellBox word={word.w} zh={word.zh} pos={word.pos} disabled={stage !== 'spell'} onWrong={onSpellWrong} onDone={onSpellDone} />
          </div>
        )}

        {stage === 'done' && <div className="clash-wait">{banner || '炮塔装填中…'}</div>}

        <div className="wg-controls-hint"><Info size={12} /> 听音三选一（点击或 1–3）→ 拼写单词（键盘 / 屏幕键盘）→ 炮塔开火；挑战赛爱心耗尽即结束</div>
      </div>
      {phase === 'over' && <div className="wg-over-line">本局结束 · 正在上报成绩…</div>}
    </div>
  );
}
