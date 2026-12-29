import { useEffect, useRef, useState } from 'react';
import { Pencil, X, Volume2, VolumeX, Play, Pause, RotateCcw, SkipForward, Clock3, Check } from 'lucide-react';
import { apiGet, apiPost, apiPut, fmtMinutes } from '../api';
import { useAuth } from '../auth';
import { useToast, Badge } from './ui';

const MODES = {
  focus: { label: '专注', minutes: 25 },
  short: { label: '小憩', minutes: 5 },
  long: { label: '长休', minutes: 15 },
} as const;
type ModeKey = keyof typeof MODES;

const DEFAULT_STAGES = [
  { minXp: 0, id: 'sprout', name: '萌芽小E', emoji: '🌱', index: 0 },
  { minXp: 100, id: 'bean', name: '元气团子', emoji: '🐣', index: 1 },
  { minXp: 260, id: 'scholar', name: '学霸小E', emoji: '🎓', index: 2 },
  { minXp: 500, id: 'master', name: '清北学神', emoji: '👑', index: 3 },
];
const DEFAULT_TAGS = [
  { id: 'vocab', name: '背单词' }, { id: 'reading', name: '精读训练' }, { id: 'listening', name: '听说训练' },
  { id: 'sentence', name: '句子工坊' }, { id: 'grammar', name: '语法图谱' }, { id: 'exam', name: '微模考' }, { id: 'review', name: '复习巩固' },
];
const LINES: Record<string, string[]> = {
  study: ['今天也一起加油吧，我会在旁边陪你背单词～', '番茄钟一响，我就给你鼓掌！', '别怕长难句，我们先抓主干再拆修饰。', '你专注的时候，我也在认真长大哦。'],
  happy: ['刚才的专注好棒！我的能量又满啦～', '嘿嘿，又长大了一点点！', '休息一下眼睛，再出发～', '今天的你，比昨天更稳了。'],
};
const pickLine = (mood: string) => {
  const list = LINES[mood] || LINES.study;
  return list[Math.floor(Math.random() * list.length)];
};

function playChime() {
  try {
    const AC: any = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const notes = [
      { f: 784, t: 0.0, d: 0.16 }, { f: 1047, t: 0.16, d: 0.16 }, { f: 1319, t: 0.32, d: 0.34 },
    ];
    for (const n of notes) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = n.f;
      const start = ctx.currentTime + n.t;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + n.d);
      o.connect(g); g.connect(ctx.destination);
      o.start(start); o.stop(start + n.d + 0.02);
    }
    setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 1200);
  } catch { /* 浏览器禁止自动播放时静默 */ }
}

type TimerSnapshot = { mode: ModeKey; remaining: number; running: boolean; endAt: number; tag: string };
function loadTimer(key: string): TimerSnapshot {
  const fallback: TimerSnapshot = { mode: 'focus', remaining: MODES.focus.minutes * 60, running: false, endAt: 0, tag: '' };
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const t = JSON.parse(raw);
    const mode: ModeKey = t.mode in MODES ? t.mode : 'focus';
    const total = MODES[mode].minutes * 60;
    const tag = typeof t.tag === 'string' ? t.tag : '';
    if (t.running && Number(t.endAt) > 0) {
      const left = Math.round((Number(t.endAt) - Date.now()) / 1000);
      if (left > 0 && left <= total) return { mode, remaining: left, running: true, endAt: Number(t.endAt), tag };
    }
    const rem = Number(t.remaining);
    return { mode, remaining: Number.isFinite(rem) ? Math.min(total, Math.max(0, Math.round(rem))) : total, running: false, endAt: 0, tag };
  } catch {
    return fallback;
  }
}

/** 陪学宠物小E：随成长值进化（萌芽 → 元气团子 → 学霸 → 清北学神） */
export function PetAvatar({ stage = 0, mood = 'study', size = 64, animate = true }: { stage?: number; mood?: string; size?: number; animate?: boolean }) {
  const s = Math.max(0, Math.min(3, Math.round(stage)));
  const happy = mood === 'happy';
  const big = s >= 1;
  const bodyRx = big ? 32 : 27;
  const bodyRy = big ? 31 : 27;
  const bodyCy = big ? 79 : 81;
  const eyeY = big ? 75 : 78;
  const eyeX = big ? 13.5 : 11;
  return (
    <svg className={`pet-svg ${animate ? 'pet-anim' : ''} ${happy ? 'pet-happy' : ''}`} width={size} height={size} viewBox="0 0 120 124" role="img" aria-label={`陪学宠物小E（${s} 阶）`}>
      <defs>
        <radialGradient id="engPetBody" cx="40%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="52%" stopColor="#ffe6bd" />
          <stop offset="100%" stopColor="#ffc07f" />
        </radialGradient>
        <linearGradient id="engPetCap" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7d6bf0" />
          <stop offset="100%" stopColor="#4c3fb8" />
        </linearGradient>
        <linearGradient id="engPetCape" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6d5efc" />
          <stop offset="100%" stopColor="#3f35a8" />
        </linearGradient>
        <linearGradient id="engPetBook" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ff8a5c" />
          <stop offset="100%" stopColor="#e04f28" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="115" rx={big ? 30 : 25} ry="5.5" fill="rgba(120, 70, 35, .16)" />

      {s >= 3 && (
        <path d="M40 66 Q24 86 27 111 Q60 119 93 111 Q96 86 80 66 Z" fill="url(#engPetCape)" stroke="#372d91" strokeWidth="2.2" strokeLinejoin="round" />
      )}
      {s >= 3 && <path d="M36 104 Q60 111 84 104" fill="none" stroke="#f6c85f" strokeWidth="2.6" strokeLinecap="round" />}

      <g className="pet-body">
        {s <= 1 && (
          <g className="pet-sprout">
            <path d="M60 53 Q59 44 60 38" fill="none" stroke="#2f9e6b" strokeWidth="3" strokeLinecap="round" />
            <path d="M60 42 Q48 42 44 33 Q55 31 60 42 Z" fill="#7bdc9e" stroke="#2f9e6b" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M60 39 Q71 38 76 29 Q64 27 60 39 Z" fill="#a5edb9" stroke="#2f9e6b" strokeWidth="1.8" strokeLinejoin="round" />
          </g>
        )}

        <ellipse cx={60 - bodyRx - 2} cy={bodyCy + 3} rx="9" ry="14" fill="#ffd79f" stroke="#c97c42" strokeWidth="2.2" transform={`rotate(${happy ? -24 : -12} ${60 - bodyRx - 2} ${bodyCy + 3})`} />
        <ellipse cx={60 + bodyRx + 2} cy={bodyCy + 3} rx="9" ry="14" fill="#ffd79f" stroke="#c97c42" strokeWidth="2.2" transform={`rotate(${happy ? 24 : 12} ${60 + bodyRx + 2} ${bodyCy + 3})`} />

        <ellipse cx="60" cy={bodyCy} rx={bodyRx} ry={bodyRy} fill="url(#engPetBody)" stroke="#c97c42" strokeWidth="2.4" />
        <ellipse cx="60" cy={bodyCy + 11} rx={big ? 19 : 16} ry={big ? 18 : 16} fill="#fff5df" opacity=".82" />

        <ellipse cx={60 - (big ? 22 : 19)} cy={bodyCy + 7} rx="5.2" ry="3.4" fill="#ff9b8c" opacity=".72" />
        <ellipse cx={60 + (big ? 22 : 19)} cy={bodyCy + 7} rx="5.2" ry="3.4" fill="#ff9b8c" opacity=".72" />

        {happy ? (
          <g fill="none" stroke="#4a3226" strokeWidth="3" strokeLinecap="round">
            <path d={`M${60 - eyeX - 5.5} ${eyeY + 1.5} Q${60 - eyeX} ${eyeY - 5} ${60 - eyeX + 5.5} ${eyeY + 1.5}`} />
            <path d={`M${60 + eyeX - 5.5} ${eyeY + 1.5} Q${60 + eyeX} ${eyeY - 5} ${60 + eyeX + 5.5} ${eyeY + 1.5}`} />
          </g>
        ) : (
          <g>
            <ellipse cx={60 - eyeX} cy={eyeY} rx="4.6" ry="5.7" fill="#423027" />
            <ellipse cx={60 + eyeX} cy={eyeY} rx="4.6" ry="5.7" fill="#423027" />
            <circle cx={60 - eyeX + 1.7} cy={eyeY - 2} r="1.7" fill="#fff" />
            <circle cx={60 + eyeX + 1.7} cy={eyeY - 2} r="1.7" fill="#fff" />
          </g>
        )}

        <path d={`M${60 - 4.6} ${eyeY + 7.5} Q60 ${eyeY + 4.6} ${60 + 4.6} ${eyeY + 7.5} Q60 ${eyeY + 14.5} ${60 - 4.6} ${eyeY + 7.5} Z`} fill="#f58a3c" stroke="#b95f22" strokeWidth="1.6" />

        {s >= 2 && (
          <g className="pet-glasses">
            <circle cx={60 - eyeX} cy={eyeY} r="9.6" fill="rgba(255,255,255,.22)" stroke="#5a4394" strokeWidth="2.4" />
            <circle cx={60 + eyeX} cy={eyeY} r="9.6" fill="rgba(255,255,255,.22)" stroke="#5a4394" strokeWidth="2.4" />
            <path d={`M${60 - eyeX + 9.6} ${eyeY} Q60 ${eyeY - 3} ${60 + eyeX - 9.6} ${eyeY}`} fill="none" stroke="#5a4394" strokeWidth="2.4" strokeLinecap="round" />
            <path d={`M${60 - eyeX - 9.6} ${eyeY} L${60 - bodyRx + 3} ${eyeY - 2}`} stroke="#5a4394" strokeWidth="2.2" strokeLinecap="round" />
            <path d={`M${60 + eyeX + 9.6} ${eyeY} L${60 + bodyRx - 3} ${eyeY - 2}`} stroke="#5a4394" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        )}

        {s >= 2 && (
          <g className="pet-book">
            <path d="M37 100 Q48 95 60 100 Q72 95 83 100 L81 112 Q70 108 60 113 Q50 108 39 112 Z" fill="#fff8ea" stroke="#a85e2d" strokeWidth="2" strokeLinejoin="round" />
            <path d="M39 100 Q48 96 58 100 L58 112 Q49 108 40 111 Z" fill="#fff" stroke="#e2b98c" strokeWidth="1.2" />
            <path d="M81 100 Q72 96 62 100 L62 112 Q71 108 80 111 Z" fill="#fff" stroke="#e2b98c" strokeWidth="1.2" />
            <path d="M60 100 L60 112" stroke="#d9a777" strokeWidth="1.8" />
            <path d="M43 104 Q49 102 55 104 M65 104 Q71 102 77 104 M44 107.5 Q49 105.5 55 107.5" fill="none" stroke="#d6c0a8" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M34 103 L38 100 L40 113 L35 114 Z" fill="url(#engPetBook)" />
            <path d="M86 103 L82 100 L80 113 L85 114 Z" fill="url(#engPetBook)" />
          </g>
        )}

        <ellipse cx={60 - (big ? 16 : 13)} cy={bodyCy + bodyRy - 1} rx="7" ry="3.6" fill="#f3a255" stroke="#b95f22" strokeWidth="1.7" />
        <ellipse cx={60 + (big ? 16 : 13)} cy={bodyCy + bodyRy - 1} rx="7" ry="3.6" fill="#f3a255" stroke="#b95f22" strokeWidth="1.7" />
      </g>

      {s >= 3 && (
        <g className="pet-cap">
          <path d="M42 49 Q60 41 78 49 L76 58 Q60 65 44 58 Z" fill="url(#engPetCap)" stroke="#372d91" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M60 36 L94 48 L60 60 L26 48 Z" fill="url(#engPetCap)" stroke="#372d91" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M60 39 L84 47 L60 55 L36 47 Z" fill="#8a7af5" opacity=".55" />
          <path d="M86 50 Q90 59 88 66" fill="none" stroke="#f6c85f" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="88" cy="68" r="3.4" fill="#f6c85f" stroke="#bd8a20" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
}

export default function PetDock() {
  const { user } = useAuth();
  const toast = useToast();
  const storeKey = `eng_pet_timer_v1_${user?.username || 'guest'}`;
  const [init] = useState(() => loadTimer(storeKey));
  const [pet, setPet] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ModeKey>(init.mode);
  const [remaining, setRemaining] = useState(init.remaining);
  const [running, setRunning] = useState(init.running);
  const [tag, setTag] = useState(init.tag);
  const [soundOn, setSoundOn] = useState(() => { try { return localStorage.getItem('eng_pet_sound_v1') !== '0'; } catch { return true; } });
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [cheer, setCheer] = useState<string | null>(null);

  const endRef = useRef(init.endAt);
  const finishingRef = useRef(false);
  const cheerTimer = useRef<number | null>(null);
  const aliveRef = useRef(true);
  const modeRef = useRef(mode); modeRef.current = mode;
  const tagRef = useRef(tag); tagRef.current = tag;
  const soundRef = useRef(soundOn); soundRef.current = soundOn;
  const petNameRef = useRef('小E'); petNameRef.current = pet?.name || '小E';

  const applyPet = (d: any) => { if (aliveRef.current && d) setPet(d); };
  const refreshPet = () => { apiGet('/api/pet').then(applyPet).catch(() => {}); };

  useEffect(() => {
    aliveRef.current = true;
    refreshPet();
    return () => {
      aliveRef.current = false;
      if (cheerTimer.current) window.clearTimeout(cheerTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify({ mode, remaining, running, endAt: endRef.current, tag })); } catch { /* ignore */ }
  }, [mode, remaining, running, tag, storeKey]);

  useEffect(() => {
    if (!pet?.tags) return;
    if (tag && !pet.tags.some((t: any) => t.id === tag)) setTag('');
  }, [pet, tag]);

  const triggerCheer = (text?: string) => {
    const line = text || pickLine('happy');
    setCheer(line);
    if (cheerTimer.current) window.clearTimeout(cheerTimer.current);
    cheerTimer.current = window.setTimeout(() => { if (aliveRef.current) setCheer(null); }, 5200);
  };

  useEffect(() => {
    const onCheer = () => triggerCheer(pickLine('happy'));
    window.addEventListener('pet:cheer', onCheer);
    return () => window.removeEventListener('pet:cheer', onCheer);
  }, []);

  const finish = async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    const finishedMode = modeRef.current;
    const minutes = MODES[finishedMode].minutes;
    setRunning(false); endRef.current = 0;
    try {
      const r = await apiPost('/api/pet/focus', {
        minutes, mode: finishedMode,
        tag: finishedMode === 'focus' ? (tagRef.current || undefined) : undefined,
      });
      if (aliveRef.current) {
        if (r?.pet) setPet(r.pet);
        toast(r?.message || '专注完成', finishedMode === 'focus' ? 'success' : 'default');
        triggerCheer(r?.stageUp || r?.levelUp ? `🎉 ${r.pet.name} 进化为「${r.pet.stage.name}」！${pickLine('happy')}` : pickLine('happy'));
        if (soundRef.current) playChime();
        const nextMode: ModeKey = finishedMode === 'focus' ? 'short' : 'focus';
        setMode(nextMode); setRemaining(MODES[nextMode].minutes * 60); setRunning(false); endRef.current = 0;
      }
    } catch (e: any) {
      if (aliveRef.current) {
        toast(e?.message || '专注记录失败，请稍后再试');
        const nextMode: ModeKey = finishedMode === 'focus' ? 'short' : 'focus';
        setMode(nextMode); setRemaining(MODES[nextMode].minutes * 60);
      }
    } finally {
      finishingRef.current = false;
    }
  };

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0 && !finishingRef.current) finish();
    };
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const toggleTimer = () => {
    if (running) {
      setRunning(false); endRef.current = 0;
    } else {
      const seconds = remaining <= 0 ? MODES[mode].minutes * 60 : remaining;
      endRef.current = Date.now() + seconds * 1000;
      if (remaining <= 0) setRemaining(seconds);
      setRunning(true);
    }
  };
  const resetTimer = () => {
    setRunning(false); endRef.current = 0;
    setRemaining(MODES[mode].minutes * 60);
  };
  const switchMode = (next: ModeKey) => {
    if (next === mode) return;
    if (running && remaining < MODES[mode].minutes * 60 && !window.confirm('切换会结束当前计时，确定切换吗？')) return;
    setRunning(false); endRef.current = 0;
    setMode(next); setRemaining(MODES[next].minutes * 60);
  };
  const skipTimer = () => {
    if (running && !window.confirm('跳过当前计时？本轮专注不会计入成长值。')) return;
    const next: ModeKey = mode === 'focus' ? 'short' : 'focus';
    setRunning(false); endRef.current = 0;
    setMode(next); setRemaining(MODES[next].minutes * 60);
  };
  const toggleSound = () => {
    setSoundOn((v) => { const next = !v; try { localStorage.setItem('eng_pet_sound_v1', next ? '1' : '0'); } catch { /* ignore */ } return next; });
  };
  const startEdit = () => { setNameDraft(petNameRef.current); setEditing(true); };
  const saveName = async () => {
    const name = nameDraft.trim();
    if (!name) { toast('先给宠物起个名字吧'); return; }
    if (name.length > 10) { toast('名字最多 10 个字符'); return; }
    try {
      const updated = await apiPut('/api/pet', { name });
      applyPet(updated); setEditing(false); toast(`小E改名叫「${name}」啦`, 'success');
    } catch (e: any) { toast(e?.message || '改名失败'); }
  };

  const togglePanel = () => {
    setOpen((v) => {
      const next = !v;
      if (next) refreshPet();
      return next;
    });
  };

  const stages = pet?.stages || DEFAULT_STAGES;
  const tags = pet?.tags || DEFAULT_TAGS;
  const stageIdx = Number(pet?.stage?.index ?? 0);
  const total = MODES[mode].minutes * 60;
  const progress = pet?.progress ?? 0;
  const remainPct = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  const ringLen = 326.7;
  const todayTags: any[] = pet?.todayTagFocus || [];
  const displayMood = cheer ? 'happy' : (pet?.mood || 'study');
  const petName = pet?.name || '小E';

  return (
    <>
      <button
        className={`pet-fab ${running ? 'is-running' : ''} ${cheer ? 'is-cheering' : ''}`}
        onClick={togglePanel}
        aria-label="打开番茄时钟与陪学宠物"
        title={`${petName} · 番茄时钟${running ? ` ${fmtMinutes(remaining)}` : ''}`}
      >
        <PetAvatar stage={stageIdx} mood={displayMood} size={46} animate={running} />
        {running ? <span className="pet-fab-time">{fmtMinutes(remaining)}</span> : <span className="pet-fab-dot" />}
        {cheer && !running && <span className="pet-fab-heart">♥</span>}
      </button>

      {open && (
        <div className="pet-panel" role="dialog" aria-label="番茄时钟与陪学宠物">
          <div className="pet-head">
            <div className="pet-head-title">
              <span className="pet-level">Lv.{pet?.level || 1}</span>
              {editing ? (
                <span className="pet-name-edit">
                  <input
                    className="input pet-name-input" value={nameDraft} maxLength={10} autoFocus
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setEditing(false); }}
                    aria-label="宠物名字"
                  />
                  <button className="icon-btn" onClick={saveName} aria-label="保存名字"><Check size={15} /></button>
                  <button className="icon-btn" onClick={() => setEditing(false)} aria-label="取消改名"><X size={15} /></button>
                </span>
              ) : (
                <span className="pet-name">
                  <b>{petName}</b>
                  <button className="icon-btn pet-edit" onClick={startEdit} aria-label="给宠物改名" title="给宠物改名"><Pencil size={12} /></button>
                </span>
              )}
              <Badge tone="green">{pet?.stage?.emoji} {pet?.stage?.name || '萌芽小E'}</Badge>
            </div>
            <div className="pet-head-actions">
              <button className="icon-btn" onClick={toggleSound} aria-label={soundOn ? '关闭提示音' : '开启提示音'} title={soundOn ? '提示音：开' : '提示音：关'}>
                {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="关闭"><X size={16} /></button>
            </div>
          </div>

          <div className="pet-stage-row">
            <div className="pet-avatar-wrap"><PetAvatar stage={stageIdx} mood={cheer ? 'happy' : (pet?.mood || 'study')} size={94} animate /></div>
            <div className="pet-talk">
              <div className="pet-bubble">{cheer || pet?.line || '今天也一起加油吧！'}</div>
              <div className="pet-xp-line">
                <span>成长值 <b>{pet?.xp ?? 0}</b>{pet?.nextStage ? ` / ${pet.nextXp}` : ' · 已满级'}</span>
                <span>{pet?.stage?.name || '萌芽小E'}</span>
              </div>
              <div className="pet-xp-bar"><i style={{ width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%` }} /></div>
              <div className="pet-stage-desc">
                {pet?.nextStage ? `距离「${pet.nextStage.name}」还差 ${Math.max(0, (pet.nextXp || 0) - (pet?.xp || 0))} 成长值` : (pet?.stage?.desc || '已是完全体，继续保持专注吧！')}
              </div>
            </div>
          </div>

          <div className="pet-stages">
            {stages.map((s: any) => (
              <div key={s.id} className={`pet-stage ${s.index === stageIdx ? 'active' : ''} ${s.index < stageIdx ? 'done' : ''}`} title={`${s.name} · ${s.minXp} 成长值`}>
                <span>{s.emoji}</span><small>{s.name}</small>
              </div>
            ))}
          </div>

          <div className="pet-timer-card">
            <div className="pet-modes">
              {(Object.keys(MODES) as ModeKey[]).map((k) => (
                <button key={k} className={mode === k ? 'active' : ''} onClick={() => switchMode(k)}>
                  {MODES[k].label}<small>{MODES[k].minutes}′</small>
                </button>
              ))}
            </div>
            {mode === 'focus' && (
              <label className="pet-tag-row">
                <span>本次专注关联</span>
                <select className="input pet-tag-select" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="本次专注关联的学习模块">
                  <option value="">不关联（自由专注）</option>
                  {tags.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            )}
            <div className="pet-timer-main">
              <div className={`pet-ring ${running ? 'is-running' : ''}`}>
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r="52" className="pet-ring-bg" />
                  <circle cx="60" cy="60" r="52" className="pet-ring-fg" strokeDasharray={ringLen} strokeDashoffset={ringLen * (1 - remainPct)} />
                </svg>
                <div className="pet-time">
                  <b>{fmtMinutes(remaining)}</b>
                  <span>{running ? `${MODES[mode].label}中…` : remaining === total ? '准备开始' : '已暂停'}</span>
                </div>
              </div>
              <div className="pet-timer-btns">
                <button className="btn btn-primary pet-start" onClick={toggleTimer}>
                  {running ? <><Pause size={16} /> 暂停</> : <><Play size={16} /> {remaining === total ? (mode === 'focus' ? '开始专注' : '开始休息') : '继续'}</>}
                </button>
                <button className="btn btn-ghost" onClick={resetTimer}><RotateCcw size={15} /> 重置</button>
                <button className="btn btn-ghost" onClick={skipTimer}><SkipForward size={15} /> 跳过</button>
              </div>
            </div>
            <div className="pet-timer-foot">
              <span><Clock3 size={12} /> 今日专注 <b>{pet?.todaySessions || 0}</b> 次 · <b>{pet?.todayMinutes || 0}</b> 分钟</span>
              <span>每专注 1 分钟，{petName} 成长 +1</span>
            </div>
            {todayTags.length > 0 && (
              <div className="pet-tag-today">
                今日：{todayTags.map((t: any) => <span key={t.tag} className="pet-tag-chip">{t.name} {t.minutes}′</span>)}
              </div>
            )}
          </div>
          <div className="pet-foot-note">番茄钟记录专注与宠物成长，不改写学习 XP 与记忆曲线；计时进度保存在本机浏览器。</div>
        </div>
      )}
    </>
  );
}
