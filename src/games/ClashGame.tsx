import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Heart, Flame, Swords, Shield, Info } from 'lucide-react';
import { recordGameMistake, type GameProps, type GameWord } from './shared';
import { audio } from '../audio';
import { ModePicker, SpellBox, WgHud, speakWord, wordOptions } from './wordGameKit';
import { fmtClock, shuffle } from '../api';

type GMode = 'challenge' | 'practice';
type Stage = 'block' | 'spell' | 'done';
const TOTAL_ROUNDS: Record<GMode, number> = { challenge: 12, practice: 10 };
const MAX_STAMINA = 5;
const OPP_HP = 5;
const MAX_RAGE = 3;

export default function ClashGame({ pack, onFinish }: GameProps) {
  const [mode, setMode] = useState<GMode | null>(null);
  const [phase, setPhase] = useState<'pick' | 'playing' | 'over'>('pick');
  const [runKey, setRunKey] = useState(0);
  const [round, setRound] = useState(0);
  const [word, setWord] = useState<GameWord | null>(null);
  const [options, setOptions] = useState<{ text: string; correct: boolean }[]>([]);
  const [stage, setStage] = useState<Stage>('block');
  const [hud, setHud] = useState({ score: 0, combo: 0, stamina: MAX_STAMINA, oppHp: OPP_HP, rage: 0, correct: 0, total: 0 });
  const [banner, setBanner] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [hit, setHit] = useState<'' | 'player' | 'opp'>('');
  const [sec, setSec] = useState(0);

  const queueRef = useRef<GameWord[]>([]);
  const stateRef = useRef({ score: 0, combo: 0, stamina: MAX_STAMINA, oppHp: OPP_HP, rage: 0, correct: 0, total: 0, round: 0 });
  const modeRef = useRef<GMode>('challenge');
  const stageRef = useRef<Stage>('block');
  const roundResolvedRef = useRef(false);
  const touchedRef = useRef<string[]>([]);
  const timersRef = useRef<number[]>([]);
  const aliveRef = useRef(true);
  const startRef = useRef(Date.now());
  const bannerTimer = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const wordRef = useRef<GameWord | null>(null);
  const optionsRef = useRef<{ text: string; correct: boolean }[]>([]);
  const blockAtRef = useRef(Date.now());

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
  const flashBanner = (text: string, ms = 1000) => {
    setBanner(text);
    if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => { if (aliveRef.current) setBanner(''); }, ms);
  };
  const syncHud = () => { const s = stateRef.current; setHud({ score: s.score, combo: s.combo, stamina: s.stamina, oppHp: s.oppHp, rage: s.rage, correct: s.correct, total: s.total }); };
  const setStageSafe = (s: Stage) => { stageRef.current = s; setStage(s); };

  const finishGame = useCallback((reason: 'win' | 'lose' | 'time') => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const s = stateRef.current;
    const r = { score: Math.round(s.score), correct: s.correct, total: s.total, words: [...new Set(touchedRef.current)], durationMs: Date.now() - startRef.current, reason };
    setPhase('over');
    onFinishRef.current(r);
  }, []);

  const startRound = useCallback((idx: number) => {
    const queue = queueRef.current;
    if (idx >= queue.length) { finishGame(stateRef.current.oppHp <= 0 ? 'win' : 'time'); return; }
    const w = queue[idx];
    const opts = wordOptions(pack, w, 3);
    roundResolvedRef.current = false;
    stateRef.current.round = idx + 1;
    wordRef.current = w; optionsRef.current = opts;
    setRound(idx + 1); setWord(w); setOptions(opts); setPicked(null); setHit('');
    setStageSafe('block'); syncHud();
    touchedRef.current.push(w.id);
    blockAtRef.current = Date.now();
    later(() => speakWord(w.w), 260);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, finishGame]);

  const startWithMode = (m: GMode) => {
    timersRef.current.forEach((t) => window.clearTimeout(t)); timersRef.current = [];
    modeRef.current = m;
    queueRef.current = shuffle(pack).slice(0, TOTAL_ROUNDS[m]);
    stateRef.current = { score: 0, combo: 0, stamina: MAX_STAMINA, oppHp: OPP_HP, rage: 0, correct: 0, total: 0, round: 0 };
    touchedRef.current = []; finishedRef.current = false; roundResolvedRef.current = false;
    stageRef.current = 'block';
    startRef.current = Date.now();
    setMode(m); setBanner(''); setHit(''); setPicked(null); setSec(0); setRound(0); setWord(null); setOptions([]); setStage('block');
    setPhase('playing'); setRunKey((k) => k + 1); syncHud();
    audio.sfx('start');
    later(() => startRound(0), 120);
  };

  const loseStamina = (n = 1, instantCheck = true) => {
    const s = stateRef.current;
    if (modeRef.current === 'practice') return false;
    s.stamina = Math.max(0, s.stamina - n);
    syncHud();
    if (s.stamina <= 0 && instantCheck) { setStageSafe('done'); later(() => finishGame('lose'), 720); return true; }
    return s.stamina <= 0;
  };

  const choose = (i: number) => {
    if (phase !== 'playing' || stageRef.current !== 'block' || picked !== null) return;
    const w = wordRef.current; const opts = optionsRef.current; if (!w || !opts[i]) return;
    setPicked(i);
    const s = stateRef.current;
    if (opts[i].correct) {
      const quick = Date.now() - blockAtRef.current < 2600;
      const blockBonus = quick ? 30 : 10;
      const rageUp = quick && s.rage < MAX_RAGE;
      if (rageUp) s.rage += 1;
      s.score += blockBonus; syncHud();
      if (rageUp) audio.sfx('combo', { combo: s.rage });
      audio.sfx('shield'); audio.sfx('correct');
      const rageTip = rageUp ? ` · 怒气 ${s.rage}/${MAX_RAGE}${s.rage >= MAX_RAGE ? '，下次反击暴击！' : ''}` : '';
      flashBanner(`格挡成功 +${blockBonus}${quick ? '（快速格挡）' : ''}${rageTip}！接下来把单词拼出来反击`, 1250);
      setStageSafe('spell');
    } else {
      recordGameMistake(w.id);
      audio.sfx('wrong'); audio.sfx('punch', { vol: 0.7 });
      if (!roundResolvedRef.current) { roundResolvedRef.current = true; s.total += 1; }
      s.combo = 0; s.rage = 0;
      setHit('player'); later(() => setHit(''), 420);
      const dead = loseStamina(1);
      syncHud();
      flashBanner(`被击中！正确单词是「${w.w}」`, 1100);
      if (dead) return;
      later(() => startRound(s.round), 1050); // round 已 +1 指向下一题
    }
  };

  const onSpellWrong = () => {
    const s = stateRef.current;
    recordGameMistake(wordRef.current?.id);
    s.combo = 0; s.rage = 0;
    audio.sfx('wrong', { vol: 0.8 });
    setHit('player'); later(() => setHit(''), 320);
    const dead = loseStamina(1);
    if (dead) return;
    flashBanner(modeRef.current === 'challenge' ? '拼错了，体力 -1，再试一次' : '拼错啦，不扣体力，再试一次', 750);
    syncHud();
  };

  const onSpellDone = () => {
    if (phase !== 'playing' || stageRef.current !== 'spell' || roundResolvedRef.current) return;
    roundResolvedRef.current = true;
    const s = stateRef.current;
    s.total += 1; s.correct += 1; s.combo += 1;
    const crit = s.rage >= MAX_RAGE;
    const dmg = crit ? 2 : 1;
    if (crit) s.rage = 0;
    const gain = 100 + Math.min(120, (s.combo - 1) * 15) + (crit ? 80 : 0);
    s.score += gain; s.oppHp = Math.max(0, s.oppHp - dmg);
    syncHud();
    setHit('opp'); later(() => setHit(''), 480);
    audio.sfx('punch'); later(() => audio.sfx(crit ? 'explode' : s.combo > 1 ? 'combo' : 'correct', crit ? { vol: 0.7 } : { combo: s.combo }), 80);
    flashBanner(crit ? `怒气爆发 · 暴击命中 +${gain}（对手 HP -2）` : `反击命中 +${gain}`, crit ? 1000 : 850);
    setStageSafe('done');
    if (s.oppHp <= 0) { later(() => finishGame('win'), 760); return; }
    if (s.round >= queueRef.current.length) { later(() => finishGame('time'), 760); return; }
    later(() => startRound(s.round), 820); // s.round 已在 startRound 中 +1 赋值，这里取当前
  };

  /* 键盘 1–3 格挡 */
  useEffect(() => {
    if (phase !== 'playing') return;
    const fn = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (stageRef.current === 'block' && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); choose(Number(e.key) - 1); }
      if (e.key === ' ') { e.preventDefault(); speakWord(wordRef.current?.w || ''); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const modes: any = useMemo(() => [
    { id: 'challenge', title: '挑战赛', sub: '听音格挡再拼写 · 体力 5', icon: 'challenge', tone: 'orange', badge: '12 回合' },
    { id: 'practice', title: '练习赛', sub: '不限时 · 不扣体力', icon: 'practice', tone: 'green', badge: '10 回合' },
  ], []);

  if (phase === 'pick') {
    return <ModePicker title="拼词拳王" emoji="🥊" tagline="先听发音格挡对手的拳，再把单词完整拼出来反击" modes={modes} onPick={(m) => startWithMode(m as GMode)} />;
  }

  const isChallenge = mode === 'challenge';
  const totalRounds = mode ? TOTAL_ROUNDS[mode] : 0;

  return (
    <div className="wg-stage wg-clash">
      <div className="clash-wrap">
        <WgHud
          left={<span className="wg-hud-brand">🥊 拼词拳王 · {isChallenge ? '挑战赛' : '练习赛'}</span>}
          stats={[
            { label: '得分', value: hud.score },
            { label: '连击', value: `x${hud.combo}`, hot: hud.combo > 1 },
            { label: '回合', value: `${Math.min(round, totalRounds)}/${totalRounds}` },
            { label: '耗时', value: fmtClock(sec) },
          ]}
          right={(
            <span className="wg-hud-right">
              <span className={`clash-rage ${hud.rage >= MAX_RAGE ? 'full' : ''}`} title="快速格挡积攒怒气，满 3 层后下次反击造成双倍伤害">🔥 {hud.rage}/{MAX_RAGE}</span>
              {isChallenge ? <span className="wg-hearts" aria-label={`剩余体力 ${hud.stamina}`}>{Array.from({ length: MAX_STAMINA }).map((_, i) => <Heart key={i} size={16} className={i < hud.stamina ? 'on' : 'off'} fill={i < hud.stamina ? '#fb7185' : 'none'} />)}</span> : <span className="wg-chip"><Shield size={13} /> 练习模式</span>}
            </span>
          )}
          onQuit={() => setPhase('pick')}
        />

        <div className="clash-arena">
          <div className={`clash-fighter player ${hit === 'player' ? 'hit' : ''} ${hit === 'opp' ? 'punch' : ''}`}>
            <div className="cf-avatar">🐯</div>
            <div className="cf-name">小虎 · 你</div>
            <div className="cf-bar"><i style={{ width: `${isChallenge ? (hud.stamina / MAX_STAMINA) * 100 : 100}%` }} className="stamina" /></div>
            <div className="cf-meta">{isChallenge ? `体力 ${hud.stamina}/${MAX_STAMINA}` : '体力 ∞'}</div>
          </div>

          <div className="clash-center">
            <SparkBadge />
            {word && <PlayingWord word={word} onSpeak={() => speakWord(word.w)} />}
            {banner && <div className="clash-banner">{banner}</div>}
          </div>

          <div className={`clash-fighter opp ${hit === 'opp' ? 'hit' : ''} ${hit === 'player' ? 'punch' : ''}`}>
            <div className="cf-avatar">🐻</div>
            <div className="cf-name">大熊拳王</div>
            <div className="cf-bar"><i style={{ width: `${(hud.oppHp / OPP_HP) * 100}%` }} className="hp" /></div>
            <div className="cf-meta">对手 HP {hud.oppHp}/{OPP_HP}</div>
          </div>
        </div>

        {word && stage === 'block' && (
          <div className="clash-panel">
            <div className="clash-ask">
              <button className="wg-speak-btn" onClick={() => speakWord(word.w)} title="再听一次（空格）"><Volume2 size={16} /></button>
              <div>
                <div className="clash-ask-title"><Swords size={15} /> 对手出拳！听发音，选出正确的单词格挡</div>
                <div className="clash-ask-sub">点击选项，或按键盘 1–3 · 选对后还要完整拼写</div>
              </div>
            </div>
            <div className="clash-options">
              {options.map((o, i) => {
                const isPicked = picked === i;
                const state = picked === null ? '' : o.correct ? 'correct' : isPicked ? 'wrong' : 'dim';
                return (
                  <button key={i} className={`clash-opt ${state}`} disabled={picked !== null} onClick={() => choose(i)}>
                    <span className="co-key">{i + 1}</span>
                    <span className="co-text">{o.text}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {word && stage === 'spell' && (
          <div className="clash-panel spell">
            <div className="clash-ask">
              <button className="wg-speak-btn" onClick={() => speakWord(word.w)} title="再听一次"><Volume2 size={16} /></button>
              <div>
                <div className="clash-ask-title"><Flame size={15} /> 格挡成功！拼出完整单词打出反击</div>
                <div className="clash-ask-sub">按顺序输入字母，拼对命中对手 HP -1{isChallenge ? '；拼错体力 -1' : '；练习赛不扣体力'}{hud.rage >= MAX_RAGE ? '；怒气已满，本次反击暴击 HP -2' : ''}</div>
              </div>
            </div>
            <SpellBox word={word.w} zh={word.zh} pos={word.pos} disabled={stage !== 'spell'} onWrong={onSpellWrong} onDone={onSpellDone} />
          </div>
        )}

        {stage === 'done' && <div className="clash-wait">{banner || '准备下一回合…'}</div>}

        <div className="wg-controls-hint"><Info size={12} /> 听音三选一（1–3）→ 完整拼写（键盘 / 屏幕键盘）→ 命中对手；挑战赛体力耗尽即结束</div>
      </div>
      {phase === 'over' && <div className="wg-over-line">本局结束 · 正在上报成绩…</div>}
    </div>
  );
}

function SparkBadge() {
  return <div className="clash-vs">VS</div>;
}

function PlayingWord({ word, onSpeak }: { word: GameWord; onSpeak: () => void }) {
  return (
    <div className="clash-word">
      <button className="wg-speak-btn" onClick={onSpeak} title="再听一次"><Volume2 size={16} /></button>
      <span>听发音 · 选词 · 拼写</span>
    </div>
  );
}
