// 统一音频引擎：原创 8-bit 背景音乐 + Web Audio 音效预设 + 静音/偏好持久化
type BgmTheme = 'lobby' | 'arcade' | 'puzzle' | 'calm';

export interface AudioState { music: boolean; sfx: boolean; bgm: BgmTheme | 'none'; unlocked: boolean }

const STORE_KEY = 'eng_audio_v1';

const NOTE: Record<string, number> = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94, A2: 110.0, G2: 98.0, E2: 82.41, F2: 87.31, C2: 65.41 };

interface Track { bpm: number; melody: (string | 0)[]; bass: (string | 0)[]; wave: OscillatorType; melVol: number }
// 原创 8-bit 轻快循环：8 分音符步进，旋律 + 低音
const THEMES: Record<BgmTheme, Track[]> = {
  lobby: [
    { bpm: 126, wave: 'square', melVol: 0.042, melody: ['E5', 'G5', 'C6', 'G5', 'A5', 'G5', 'E5', 0, 'F5', 'A5', 'C6', 'A5', 'G5', 'E5', 'D5', 0, 'C5', 'E5', 'G5', 'E5', 'F5', 'A5', 'C6', 0, 'B5', 'G5', 'E5', 'G5', 'C5', 0, 0, 0], bass: ['C3', 0, 'G3', 0, 'C3', 0, 'G3', 0, 'F3', 0, 'C4', 0, 'G3', 0, 'C4', 0, 'A3', 0, 'E3', 0, 'A3', 0, 'E3', 0, 'G3', 0, 'D3', 0, 'G2', 0, 'C3', 0] },
    { bpm: 126, wave: 'square', melVol: 0.038, melody: ['A5', 'C6', 'E6', 'C6', 'D6', 'C6', 'A5', 0, 'G5', 'B5', 'D6', 'B5', 'C6', 'G5', 'E5', 0], bass: ['F3', 0, 'C4', 0, 'F3', 0, 'C4', 0, 'G3', 0, 'D3', 0, 'G3', 0, 'C3', 0] },
  ],
  arcade: [
    { bpm: 148, wave: 'square', melVol: 0.04, melody: ['C5', 'E5', 'G5', 'C6', 0, 'B5', 'C6', 'G5', 'A5', 'A5', 0, 'E5', 'F5', 'A5', 'C6', 0, 'D6', 'C6', 'B5', 'G5', 0, 'E5', 'G5', 'B5', 'C6', 0, 'G5', 'C6', 0, 0, 0, 0], bass: ['C3', 0, 'C3', 0, 'G2', 0, 'C3', 0, 'A3', 0, 'A3', 0, 'E3', 0, 'A3', 0, 'F3', 0, 'F3', 0, 'C4', 0, 'G3', 0, 'G2', 0, 'G3', 0, 'C3', 0, 'C3', 0] },
  ],
  puzzle: [
    { bpm: 104, wave: 'triangle', melVol: 0.05, melody: ['G5', 0, 'E5', 0, 'C5', 0, 'E5', 0, 'D5', 0, 'G5', 0, 'B4', 0, 'D5', 0, 'E5', 0, 'G5', 0, 'C6', 0, 'B5', 0, 'A5', 0, 'E5', 0, 'G5', 0, 'D5', 0], bass: ['C3', 0, 0, 0, 'G3', 0, 0, 0, 'D3', 0, 0, 0, 'G2', 0, 0, 0, 'A3', 0, 0, 0, 'E3', 0, 0, 0, 'F3', 0, 0, 0, 'G3', 0, 0, 0] },
  ],
  calm: [
    { bpm: 88, wave: 'sine', melVol: 0.055, melody: ['E5', 0, 0, 'G5', 0, 0, 'C6', 0, 'B5', 0, 0, 'G5', 0, 0, 'E5', 0, 'F5', 0, 0, 'A5', 0, 0, 'C6', 0, 'G5', 0, 0, 'D5', 0, 0, 'E5', 0], bass: ['C3', 0, 0, 0, 0, 0, 0, 0, 'G2', 0, 0, 0, 0, 0, 0, 0, 'F3', 0, 0, 0, 0, 0, 0, 0, 'G3', 0, 0, 0, 0, 0, 0, 0] },
  ],
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private music = true;
  private sfxOn = true;
  private unlocked = false;
  private bgm: BgmTheme | 'none' = 'none';
  private trackIdx = 0;
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  private subs = new Set<(s: AudioState) => void>();

  constructor() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) { const p = JSON.parse(raw); if (typeof p.music === 'boolean') this.music = p.music; if (typeof p.sfx === 'boolean') this.sfxOn = p.sfx; }
    } catch { /* ignore */ }
  }

  private persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify({ music: this.music, sfx: this.sfxOn })); } catch { /* ignore */ } }
  private emit() { const s = this.getState(); this.subs.forEach((fn) => fn(s)); }
  getState(): AudioState { return { music: this.music, sfx: this.sfxOn, bgm: this.bgm, unlocked: this.unlocked }; }
  subscribe(fn: (s: AudioState) => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }

  /** 需在用户手势中调用，解锁浏览器音频上下文 */
  unlock() {
    if (!this.ctx) {
      try {
        const AC: any = window.AudioContext || (window as any).webkitAudioContext;
        if (!AC) return;
        const ctx: AudioContext = new AC();
        this.ctx = ctx;
        this.musicGain = ctx.createGain(); this.musicGain.gain.value = 0.9; this.musicGain.connect(ctx.destination);
        this.sfxGain = ctx.createGain(); this.sfxGain.gain.value = 0.9; this.sfxGain.connect(ctx.destination);
        // 噪声缓冲（用于爆炸 / 打击）
        const len = Math.floor(ctx.sampleRate * 0.5);
        this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      } catch { /* ignore */ }
    }
    if (this.ctx && this.ctx.state === 'suspended') { this.ctx.resume().catch(() => {}); }
    this.unlocked = !!this.ctx;
    if (this.unlocked && this.bgm !== 'none' && this.music && this.timer === null) this.startScheduler();
    this.emit();
  }

  setMusic(on: boolean) { this.music = on; this.persist(); if (on && this.bgm !== 'none') { this.unlock(); this.startScheduler(); } else this.stopScheduler(); this.emit(); }
  setSfx(on: boolean) { this.sfxOn = on; this.persist(); this.emit(); }
  toggleMusic() { this.setMusic(!this.music); return this.music; }
  toggleSfx() { this.setSfx(!this.sfxOn); return this.sfxOn; }

  setBgm(theme: BgmTheme | 'none') {
    this.bgm = theme; this.trackIdx = 0; this.step = 0; this.nextTime = 0;
    if (theme === 'none') { this.stopScheduler(); this.emit(); return; }
    if (this.music) { this.unlock(); this.startScheduler(); }
    this.emit();
  }
  stopBgm() { this.setBgm('none'); }

  private startScheduler() {
    if (!this.ctx || this.timer !== null || this.bgm === 'none') return;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.sched(), 50);
  }
  private stopScheduler() { if (this.timer !== null) { window.clearInterval(this.timer); this.timer = null; } }

  private sched() {
    const ctx = this.ctx; if (!ctx || !this.musicGain || this.bgm === 'none') return;
    const tracks = THEMES[this.bgm];
    if (!tracks || !tracks.length) return;
    const track = tracks[this.trackIdx % tracks.length];
    const stepDur = 60 / track.bpm / 2;
    let guard = 0;
    while (this.nextTime < ctx.currentTime + 0.18 && guard < 24) {
      guard += 1;
      const mel = track.melody[this.step % track.melody.length];
      const bass = track.bass[this.step % track.bass.length];
      if (mel) this.musicNote(NOTE[mel] || 440, this.nextTime, stepDur * 0.92, track.wave, track.melVol);
      if (bass) this.musicNote(NOTE[bass] || 130, this.nextTime, stepDur * 1.7, 'triangle', 0.06);
      this.step += 1;
      this.nextTime += stepDur;
      if (this.step >= track.melody.length) { this.step = 0; this.trackIdx += 1; break; }
    }
  }
  private musicNote(freq: number, t: number, dur: number, wave: OscillatorType, vol: number) {
    const ctx = this.ctx; const out = this.musicGain; if (!ctx || !out) return;
    try {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = wave; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.03);
    } catch { /* ignore */ }
  }

  /* ---------------- 音效预设 ---------------- */
  sfx(name: string, opts: { combo?: number; vol?: number } = {}) {
    if (!this.sfxOn) return;
    if (!this.ctx) { this.unlock(); }
    const ctx = this.ctx; const out = this.sfxGain; if (!ctx || !out) return;
    const t = ctx.currentTime; const v = opts.vol ?? 1;
    const tone = (freq: number, start: number, dur: number, wave: OscillatorType = 'sine', gain = 0.07) => {
      try {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.type = wave; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t + start);
        g.gain.linearRampToValueAtTime(gain * v, t + start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
        o.connect(g); g.connect(out); o.start(t + start); o.stop(t + start + dur + 0.03);
      } catch { /* ignore */ }
    };
    const sweep = (f1: number, f2: number, dur: number, wave: OscillatorType = 'sawtooth', gain = 0.06) => {
      try {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.type = wave; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
        g.gain.setValueAtTime(gain * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
      } catch { /* ignore */ }
    };
    const noise = (dur: number, gain = 0.08) => {
      if (!this.noiseBuf) return;
      try {
        const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(160, t + dur);
        const g = ctx.createGain(); g.gain.setValueAtTime(gain * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(out); src.start(t); src.stop(t + dur + 0.02);
      } catch { /* ignore */ }
    };
    switch (name) {
      case 'click': tone(740, 0, 0.06, 'sine', 0.06); break;
      case 'start': tone(523, 0, 0.1, 'triangle', 0.07); tone(659, 0.09, 0.1, 'triangle', 0.07); tone(784, 0.18, 0.16, 'triangle', 0.08); break;
      case 'correct': tone(880, 0, 0.09, 'sine', 0.07); tone(1319, 0.07, 0.14, 'sine', 0.06); break;
      case 'wrong': tone(200, 0, 0.14, 'square', 0.055); tone(150, 0.1, 0.16, 'square', 0.045); break;
      case 'combo': {
        const c = Math.max(1, opts.combo || 1); const base = 660 * Math.pow(1.06, Math.min(14, c - 1));
        tone(base, 0, 0.07, 'triangle', 0.07); tone(base * 1.5, 0.06, 0.11, 'sine', 0.06); break;
      }
      case 'coin': tone(988, 0, 0.06, 'square', 0.05); tone(1319, 0.055, 0.16, 'square', 0.05); break;
      case 'laser': sweep(1400, 320, 0.12, 'sawtooth', 0.05); break;
      case 'hit': tone(160, 0, 0.11, 'square', 0.07); noise(0.12, 0.05); break;
      case 'explode': noise(0.32, 0.11); sweep(220, 50, 0.3, 'sawtooth', 0.055); break;
      case 'shield': tone(420, 0, 0.12, 'sine', 0.05); tone(630, 0.08, 0.16, 'sine', 0.05); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.2, 'triangle', 0.075)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => tone(f, i * 0.14, 0.22, 'triangle', 0.07)); break;
      case 'star': [1047, 1319, 1568].forEach((f, i) => tone(f, i * 0.07, 0.16, 'sine', 0.065)); break;
      case 'tick': tone(660, 0, 0.05, 'square', 0.035); break;
      case 'flip': sweep(420, 760, 0.09, 'triangle', 0.035); break;
      case 'punch': noise(0.12, 0.08); tone(110, 0, 0.14, 'square', 0.07); break;
      case 'boom': noise(0.4, 0.13); sweep(300, 50, 0.35, 'sawtooth', 0.06); break;
      default: tone(600, 0, 0.06, 'sine', 0.05);
    }
  }
}

export const audio = new AudioEngine();
export type { BgmTheme };
