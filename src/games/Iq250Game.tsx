import { useEffect, useRef, useState } from 'react';
import { Brain, Play, Timer, CheckCircle2, XCircle, RotateCcw, ArrowRight, Sparkles, Trophy, Lightbulb } from 'lucide-react';
import { speakText } from '../api';
import type { GameProps } from './shared';
import { formatNum } from './shared';
import { audio } from '../audio';

interface Opt { t: string; z: string }
interface Q { q: string; zh: string; options: Opt[]; answer: number; explain: string; word: string }

const QUESTIONS: Q[] = [
  { q: 'Which word is spelled incorrectly in every dictionary?', zh: '哪个单词在每本词典里都“拼错”了？', options: [{ t: 'wrong', z: '错误的' }, { t: 'dictionary', z: '词典' }, { t: 'letter', z: '字母；信' }, { t: 'spelling', z: '拼写' }], answer: 0, explain: '文字陷阱：wrong 作形容词是“错误的”，所以它在每本词典里都被“拼错（spelled wrong）”。不是词典印错了。', word: 'wrong' },
  { q: 'What word becomes shorter when you add two letters to it?', zh: '哪个词加上两个字母后反而“变短”了？', options: [{ t: 'small', z: '小的' }, { t: 'short', z: '短的' }, { t: 'brief', z: '简短的' }, { t: 'little', z: '小的' }], answer: 1, explain: 'short + er = shorter（更短的）。加的是比较级后缀 -er 两个字母，而词义变成了“更短”。', word: 'short' },
  { q: 'Which word has three consecutive double letters?', zh: '哪个单词里连续出现了三组双写字母？', options: [{ t: 'balloon', z: '气球' }, { t: 'coffee', z: '咖啡' }, { t: 'successful', z: '成功的' }, { t: 'bookkeeper', z: '簿记员' }], answer: 3, explain: 'bookkeeper = b-oo-k-k-ee-p-er，连续三组双写：oo、kk、ee。这是英语里最著名的“三双字母词”。', word: 'bookkeeper' },
  { q: 'What begins with T, ends with T, and has T in it?', zh: '什么以 T 开头、以 T 结尾，里面还有 T？', options: [{ t: 'ticket', z: '票' }, { t: 'teapot', z: '茶壶' }, { t: 'tent', z: '帐篷' }, { t: 'toast', z: '吐司；干杯' }], answer: 1, explain: 'teapot = t-e-a-p-o-t：首尾都是字母 T，中间还有 tea（茶，发音同 T）。英语字谜常用“字母名 = 读音相同的词”。', word: 'teapot' },
  { q: 'What has keys but no locks, space but no room, and you can enter but not go in?', zh: '什么有键却锁不住，有 space 却不能住，能 enter 却进不去？', options: [{ t: 'piano', z: '钢琴' }, { t: 'map', z: '地图' }, { t: 'keyboard', z: '键盘' }, { t: 'house', z: '房子' }], answer: 2, explain: 'keyboard（键盘）有一排排 keys（按键），有 space（空格键），还有 enter（回车键）——“一词多义”是这类谜语的核心。', word: 'keyboard' },
  { q: 'A farmer has 17 sheep. All but 9 run away. How many are left?', zh: '农夫有 17 只羊，除 9 只外全跑了。还剩几只？', options: [{ t: '8', z: '8' }, { t: '9', z: '9' }, { t: '17', z: '17' }, { t: '0', z: '0' }], answer: 1, explain: 'all but 9 = “除了 9 只之外的全部”，所以跑掉的是 8 只，剩下 9 只。but 在这里不是“但是”，而是“除……之外”。', word: 'but' },
  { q: 'Which word contains all five vowels A, E, I, O, U in alphabetical order?', zh: '哪个单词按字母表顺序包含全部五个元音 A、E、I、O、U？', options: [{ t: 'education', z: '教育' }, { t: 'beautiful', z: '美丽的' }, { t: 'dialogue', z: '对话' }, { t: 'abstemious', z: '有节制的；节俭的' }], answer: 3, explain: 'abstemious = a-b-s-t-e-m-i-o-u-s，五个元音按 a-e-i-o-u 的顺序各出现一次。记法：ab + stem（克制）+ ious → 有节制的。', word: 'abstemious' },
  { q: 'What gets wetter the more it dries?', zh: '什么东西越“擦干”自己越湿？', options: [{ t: 'rain', z: '雨' }, { t: 'sun', z: '太阳' }, { t: 'towel', z: '毛巾' }, { t: 'river', z: '河流' }], answer: 2, explain: 'towel（毛巾）在 dry（擦干）别的东西时，自己吸收了水，所以越擦越湿。dry 既可作形容词“干的”，也可作动词“擦干”。', word: 'towel' },
  { q: "If two's company and three's a crowd, what are four and five?", zh: '如果“两人成伴，三人太挤”，那 four and five 是什么？', options: [{ t: 'seven', z: '七' }, { t: 'nine', z: '九' }, { t: 'ten', z: '十' }, { t: 'eleven', z: '十一' }], answer: 1, explain: 'four and five 既可以理解为“4 和 5 这两个数字”，也可以按算术读成 4 + 5 = 9（nine）。别被前半句的谚语带偏。', word: 'nine' },
  { q: 'What word of five letters has one left when two are removed?', zh: '哪个五个字母的单词去掉两个字母后，还剩 one？', options: [{ t: 'store', z: '商店' }, { t: 'three', z: '三' }, { t: 'stone', z: '石头' }, { t: 'alone', z: '独自的' }], answer: 2, explain: 'stone 去掉前两个字母 st，剩下 one。注意这里说的是“字母”，不是“单词个数”。', word: 'stone' },
];
const TOTAL_SEC = 15;

export default function Iq250Game({ onFinish }: GameProps) {
  const [phase, setPhase] = useState<'intro' | 'playing' | 'result'>('intro');
  const [qi, setQi] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [score, setScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [records, setRecords] = useState<any[]>([]);
  const [flash, setFlash] = useState('');
  const startRef = useRef(0);
  const playedRef = useRef(0);
  const sentRef = useRef(false);
  const q = QUESTIONS[qi];
  const timerRef = useRef<any>(null);

  useEffect(() => {
    if (phase !== 'playing' || revealed) return;
    const end = Date.now() + timeLeft * 1000;
    timerRef.current = setInterval(() => {
      const left = Math.max(0, (end - Date.now()) / 1000);
      setTimeLeft(left);
      if (left <= 0) clearInterval(timerRef.current);
    }, 100);
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qi, revealed]);

  useEffect(() => {
    if (phase === 'playing' && !revealed && timeLeft <= 0) reveal(-1, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, phase, revealed]);

  const begin = () => {
    setPhase('playing'); setQi(0); setSelected(null); setRevealed(false); setTimeLeft(TOTAL_SEC); setScore(0); setCorrect(0); setRecords([]); setFlash('');
    playedRef.current = 0; sentRef.current = false; startRef.current = Date.now();
    audio.unlock(); audio.sfx('start');
  };

  const reveal = (idx: number, timeout = false) => {
    if (revealed) return;
    const cur = QUESTIONS[qi];
    const isRight = idx === cur.answer;
    const remain = timeout ? 0 : Math.max(0, timeLeft);
    const bonus = isRight ? Math.round((remain / TOTAL_SEC) * 50) : 0;
    const add = isRight ? 100 + bonus : 0;
    setSelected(idx); setRevealed(true);
    if (isRight) { setScore((s) => s + add); setCorrect((c) => c + 1); }
    playedRef.current += 1;
    setFlash(isRight ? `答对了！+${add} 分（速度奖励 +${bonus}）` : timeout ? '时间到！看看解析，记住这个坑' : '掉进文字陷阱了，看看解析');
    setRecords((r) => [...r, { qi, selected: idx, answer: cur.answer, correct: isRight, timeout, q: cur.q, explain: cur.explain, word: cur.word }]);
    audio.sfx(isRight ? 'correct' : 'wrong');
    if (isRight) speakText(cur.word);
  };

  const next = () => {
    if (qi + 1 >= QUESTIONS.length) { setPhase('result'); setFlash(''); return; }
    setQi((n) => n + 1); setSelected(null); setRevealed(false); setTimeLeft(TOTAL_SEC); setFlash('');
  };

  const finish = () => {
    if (sentRef.current) return; sentRef.current = true;
    const words = [...new Set(QUESTIONS.map((x) => x.word))];
    onFinish({ score, correct, total: QUESTIONS.length, words, durationMs: Date.now() - startRef.current });
  };

  // 键盘 1–4 选择，Enter 下一题
  useEffect(() => {
    if (phase !== 'playing') return;
    const fn = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!revealed && ['1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); reveal(Number(e.key) - 1); }
      else if (revealed && e.key === 'Enter') { e.preventDefault(); next(); }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, revealed, qi, timeLeft]);

  if (phase === 'intro') {
    return (
      <div className="iq-wrap iq-intro">
        <div className="iq-intro-card">
          <div className="iq-badge"><Brain size={30} /></div>
          <div className="iq-title">智商贼高 250</div>
          <div className="iq-sub">英文脑筋急转弯 · 10 题 · 每题 15 秒</div>
          <div className="iq-rules">
            <div><b>考什么</b><span>不是生僻词，而是一词多义、字母与读音、句法歧义和逻辑陷阱。</span></div>
            <div><b>计分</b><span>答对 +100 分，速度奖励最高 +50 分；答错或超时不扣分，但会失去速度奖励。</span></div>
            <div><b>怎么答</b><span>点击选项或按 1–4；答完看中英解析，按 Enter 进入下一题。</span></div>
            <div><b>单词</b><span>每道题的谜底词会标注释义与发音，做完自动记入本局词包。</span></div>
          </div>
          <button className="btn btn-primary btn-lg" onClick={begin}><Play size={17} /> 开始 10 题挑战</button>
        </div>
      </div>
    );
  }

  if (phase === 'result') {
    const maxScore = QUESTIONS.length * 150;
    const rating = score >= 1300 ? '智商 250 · 词感鬼才' : score >= 1050 ? '脑回路清奇 · 接近 200' : score >= 750 ? '反应敏捷 · 150+' : score >= 450 ? '正常人类 · 再练一轮' : '脑子还没开机 · 再来一次';
    return (
      <div className="iq-wrap iq-result">
        <div className="iq-result-head">
          <div>
            <div className="badge badge-coral"><Trophy size={12} /> 挑战完成</div>
            <div className="iq-score">{score}<small> / {maxScore}</small></div>
            <div className="iq-rating">{rating}</div>
            <div className="small muted">答对 {correct}/{QUESTIONS.length} 题 · 用时 {Math.round((Date.now() - startRef.current) / 1000)} 秒 · 答错的题比答对更值钱，解析都在下面。</div>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-ghost" onClick={begin}><RotateCcw size={15} /> 再挑战一次</button>
            <button className="btn btn-primary btn-lg" onClick={finish}>收工并记录成绩 <ArrowRight size={16} /></button>
          </div>
        </div>
        <div className="iq-review">
          {records.map((r, i) => {
            const cur = QUESTIONS[r.qi];
            return (
              <div key={i} className={`iq-review-item ${r.correct ? 'right' : 'wrong'}`}>
                <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
                  <div className="iq-rq">{i + 1}. {cur.q}</div>
                  <span className={`badge ${r.correct ? 'badge-green' : 'badge-red'}`}>{r.correct ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {r.timeout ? '超时' : r.correct ? '正确' : '错误'}</span>
                </div>
                <div className="iq-ra">
                  {!r.correct && <span className="bad">你选：{r.selected >= 0 ? `${cur.options[r.selected]?.t}（${cur.options[r.selected]?.z}）` : '未作答'}</span>}
                  <span className="ok">答案：{cur.options[r.answer].t}{cur.options[r.answer].z && cur.options[r.answer].z !== cur.options[r.answer].t ? `（${cur.options[r.answer].z}）` : ''}</span>
                </div>
                <div className="iq-rex"><Lightbulb size={14} /> {cur.explain}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const ratio = Math.max(0, timeLeft / TOTAL_SEC);
  return (
    <div className="iq-wrap iq-playing">
      <div className="iq-top">
        <div className="game-hud-card"><span>第几题</span><b>{qi + 1} / {QUESTIONS.length}</b></div>
        <div className="game-hud-card"><span>得分</span><b>{formatNum(score)}</b></div>
        <div className="game-hud-card"><span>答对</span><b>{correct}</b></div>
        <div className={`iq-timer ${timeLeft <= 5 ? 'urgent' : ''}`}><Timer size={17} /> {Math.ceil(timeLeft)}s</div>
      </div>
      <div className="iq-timebar"><div style={{ width: `${ratio * 100}%`, background: timeLeft <= 5 ? '#d9472f' : 'linear-gradient(90deg,#ff5b36,#ffb703)' }} /></div>
      <div className="iq-card">
        <div className="iq-q-en">{q.q}</div>
        <div className="iq-q-zh">{q.zh}</div>
        <div className="iq-options">
          {q.options.map((o, i) => {
            const isSel = selected === i; const showCorrect = revealed && i === q.answer; const showWrong = revealed && isSel && i !== q.answer;
            return (
              <button key={i} className={`iq-opt ${isSel ? 'picked' : ''} ${showCorrect ? 'correct' : ''} ${showWrong ? 'wrong' : ''}`} disabled={revealed} onClick={() => reveal(i)}>
                <span className="opt-letter">{i + 1}</span>
                <span className="iq-opt-main"><b>{o.t}</b><i>{o.z}</i></span>
                {showCorrect && <CheckCircle2 size={20} />}
                {showWrong && <XCircle size={20} />}
              </button>
            );
          })}
        </div>
        {revealed && (
          <div className={`iq-explain-box ${selected === q.answer ? 'right' : 'wrong'}`}>
            <div className="row" style={{ gap: 7, marginBottom: 5 }}>
              {selected === q.answer ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <b>{selected === q.answer ? '答对了！' : selected === -1 ? '时间到！' : '差一点，这个坑要记住'}</b>
              <span className="iq-flash">{flash}</span>
            </div>
            <div className="iq-explain-text"><b>{q.word}</b>：{q.explain}</div>
            <button className="btn btn-primary mt-2" onClick={next}>{qi + 1 >= QUESTIONS.length ? '查看挑战结果' : '下一题'} <ArrowRight size={15} /></button>
          </div>
        )}
        {!revealed && <div className="tiny muted" style={{ marginTop: 10 }}><Sparkles size={12} style={{ verticalAlign: -2 }} /> 提示：别按字面意思理解；注意同一个词的词性、字母名与算术读法。点击选项或按 1–4。</div>}
      </div>
    </div>
  );
}
