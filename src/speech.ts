// 听说训练公共能力：对话朗读（多角色/语速）、跟读文本评分、浏览器语音识别 Hook
import { useCallback, useEffect, useRef, useState } from 'react';
import { tokenize } from './api';

export interface SpeechLine { text: string; pitch?: number; voice?: number; rate?: number }

/** 依次朗读多行文本（可用于听力对话/独白），返回取消函数；onLine 在每行开始朗读时触发 */
export function speakSequence(lines: SpeechLine[], opts: { rate?: number; onLine?: (index: number) => void; onEnd?: () => void } = {}): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !lines.length) {
    opts.onEnd?.();
    return () => {};
  }
  let cancelled = false;
  try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  const voices = window.speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang || ''));
  const rate = opts.rate ?? 1;
  lines.forEach((line, i) => {
    const u = new SpeechSynthesisUtterance(line.text);
    u.lang = 'en-US';
    u.rate = Math.max(0.5, Math.min(1.4, rate * (line.rate ?? 1)));
    u.pitch = line.pitch ?? 1;
    if (voices.length) u.voice = voices[(line.voice ?? (i % Math.min(2, voices.length))) % voices.length];
    u.onstart = () => { if (!cancelled) opts.onLine?.(i); };
    u.onerror = () => { if (i === lines.length - 1 && !cancelled) opts.onEnd?.(); };
    if (i === lines.length - 1) u.onend = () => { if (!cancelled) opts.onEnd?.(); };
    try { window.speechSynthesis.speak(u); } catch { /* ignore */ }
  });
  return () => { cancelled = true; try { window.speechSynthesis.cancel(); } catch { /* ignore */ } };
}

export function pauseSpeech(): boolean {
  try { if ('speechSynthesis' in window && window.speechSynthesis.speaking) { window.speechSynthesis.pause(); return true; } } catch { /* ignore */ }
  return false;
}
export function resumeSpeech(): boolean {
  try { if ('speechSynthesis' in window && window.speechSynthesis.paused) { window.speechSynthesis.resume(); return true; } } catch { /* ignore */ }
  return false;
}

export interface ReadEval {
  accuracy: number;
  missed: string[];
  targetWords: string[];
  matched: boolean[];
  recognizedWords: string[];
  matchedCount: number;
}

/** 按 LCS 评估跟读文本：返回准确率、目标词逐词是否匹配、漏词列表 */
export function evaluateReadAloud(target: string, recognized: string): ReadEval {
  const t = tokenize(target); const r = tokenize(recognized);
  const n = t.length; const m = r.length;
  const matched = Array(n).fill(false);
  if (!n) return { accuracy: 0, missed: [], targetWords: [], matched: [], recognizedWords: r, matchedCount: 0 };
  if (!m) return { accuracy: 0, missed: [...t], targetWords: t, matched, recognizedWords: [], matchedCount: 0 };
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 1; i <= n; i += 1) for (let j = 1; j <= m; j += 1) {
    dp[i][j] = t[i - 1] === r[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  }
  let i = n; let j = m;
  while (i > 0 && j > 0) {
    if (t[i - 1] === r[j - 1]) { matched[i - 1] = true; i -= 1; j -= 1; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i -= 1;
    else j -= 1;
  }
  const matchedCount = dp[n][m];
  const accuracy = Math.round((matchedCount / Math.max(n, m)) * 100);
  const missed = t.filter((_, idx) => !matched[idx]);
  return { accuracy, missed, targetWords: t, matched, recognizedWords: r, matchedCount };
}

type SpeechRecognitionCtor = any;
function getSR(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

interface SRStartOptions { onFinal?: (text: string) => void; continuous?: boolean }

/** 浏览器语音识别（Chrome/Edge 支持 webkitSpeechRecognition）；不支持或拒绝麦克风时 error 给出可读提示 */
export function useSpeechRecognition() {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef<any>(null);
  const finalRef = useRef('');
  const onFinalRef = useRef<((text: string) => void) | null>(null);
  const hadErrorRef = useRef(false);
  const hadFinalRef = useRef(false);

  useEffect(() => {
    setSupported(!!getSR());
    return () => { try { recRef.current?.abort?.(); } catch { /* ignore */ } };
  }, []);

  const start = useCallback((opts: SRStartOptions = {}) => {
    const SR = getSR();
    if (!SR) { setError('当前浏览器不支持麦克风语音识别，请使用 Chrome / Edge，或使用下方“跟读自评”。'); return false; }
    try { recRef.current?.abort?.(); } catch { /* ignore */ }
    setTranscript(''); setInterim(''); setError('');
    finalRef.current = ''; hadErrorRef.current = false; hadFinalRef.current = false; onFinalRef.current = opts.onFinal || null;
    let rec: any;
    try { rec = new SR(); } catch { setError('无法启动语音识别，请改用下方自评。'); return false; }
    recRef.current = rec;
    rec.lang = 'en-US'; rec.continuous = !!opts.continuous; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      let fin = ''; let inter = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const t = e.results[i]?.[0]?.transcript || '';
        if (e.results[i].isFinal) fin += t; else inter += t;
      }
      if (fin) { finalRef.current = `${finalRef.current} ${fin}`.trim(); setTranscript(finalRef.current); }
      setInterim(inter);
    };
    rec.onerror = (ev: any) => {
      const code = String(ev?.error || '');
      hadErrorRef.current = true;
      const map: Record<string, string> = {
        'not-allowed': '麦克风权限被拒绝：请点击浏览器地址栏的麦克风图标允许访问，或使用下方“跟读自评”。',
        'service-not-allowed': '语音识别服务不可用：请检查浏览器权限，或改用下方“跟读自评”。',
        'no-speech': '没有听到声音：请靠近麦克风、稍大声一点再试一次，或使用自评。',
        'audio-capture': '没有检测到麦克风设备：请检查耳机/麦克风连接，或使用自评。',
        'network': '浏览器语音识别需要联网（Chrome 使用在线识别服务），请检查网络，或使用自评。',
        'aborted': '',
      };
      const msg = map[code] ?? `语音识别出错（${code || '未知错误'}），请重试或使用自评。`;
      if (msg) setError(msg);
    };
    rec.onend = () => {
      setListening(false); setInterim('');
      const text = finalRef.current.trim();
      if (text && !hadFinalRef.current) { hadFinalRef.current = true; onFinalRef.current?.(text); }
      else if (!text && !hadErrorRef.current) setError('没有识别到英文内容：请再试一次，或使用下方“跟读自评”。');
    };
    try { rec.start(); setListening(true); return true; }
    catch { setError('无法启动语音识别（可能正在被其他页面占用），请稍后重试或使用自评。'); return false; }
  }, []);

  const stop = useCallback(() => { try { recRef.current?.stop?.(); } catch { /* ignore */ } }, []);
  const abort = useCallback(() => { try { recRef.current?.abort?.(); } catch { /* ignore */ } setListening(false); setInterim(''); }, []);
  const clearError = useCallback(() => setError(''), []);

  return { supported, listening, transcript, interim, error, start, stop, abort, clearError };
}
