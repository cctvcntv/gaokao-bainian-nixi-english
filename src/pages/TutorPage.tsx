import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Send, Sparkles, Eraser, Square, Lightbulb, MessageCircle, Volume2, CheckCheck, RotateCcw, ArrowRight, Loader2, BookOpen, AlertCircle, KeyRound, Languages,
} from 'lucide-react';
import { apiGet, apiPost, apiStream, speakText, stopSpeak } from '../api';
import { useAuth } from '../auth';
import { useToast, Badge } from '../components/ui';
import Markdown from '../components/Markdown';
import { SCENARIOS } from '../scenarios';

interface Msg { role: 'user' | 'assistant'; content: string }
type Tab = 'assistant' | 'conversation';

const QUICK_ASSISTANT = [
  'abandon / abundant / adapt 总混，帮我一次分清',
  '非谓语动词高考怎么考？给我解题步骤和例子',
  '读后续写开头怎样写出画面感？',
  '帮我安排今天的英语学习：先背词还是先精读？',
  '请用词根法讲清楚：concentrate / consequence / consist',
];

export default function TutorPage() {
  const toast = useToast();
  const nav = useNavigate();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const initialTab: Tab = params.get('tab') === 'conversation' ? 'conversation' : 'assistant';
  const [tab, setTab] = useState<Tab>(initialTab);
  const [license, setLicense] = useState<any>(null);
  const [model, setModel] = useState('DeepSeek');

  /* ---------------- AI 助教 ---------------- */
  const storeKey = `eng_tutor_messages_v1_${user?.username || 'guest'}`;
  const [messages, setMessages] = useState<Msg[]>(() => {
    try { const raw = localStorage.getItem(storeKey); if (raw) return JSON.parse(raw); } catch { /* ignore */ }
    return [];
  });
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoSent = useRef(false);

  useEffect(() => {
    apiGet('/api/settings').then((s) => { setLicense(s.license); setModel(s.llm_model || 'deepseek-chat'); }).catch(() => {});
  }, [tab]);

  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify(messages.slice(-30))); } catch { /* ignore */ }
    const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight;
  }, [messages, storeKey]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || streaming) return;
    const next = [...messages, { role: 'user' as const, content }];
    setMessages([...next, { role: 'assistant', content: '' }]);
    setInput(''); setStreaming(true);
    const ctrl = new AbortController(); abortRef.current = ctrl;
    let acc = '';
    await apiStream('/api/ai/chat', { mode: 'assistant', messages: next }, {
      onDelta: (delta) => {
        acc += delta;
        setMessages((ms) => { const copy = [...ms]; copy[copy.length - 1] = { role: 'assistant', content: acc }; return copy; });
      },
      onError: (msg) => {
        toast(msg);
        setMessages((ms) => { const copy = [...ms]; if (!copy[copy.length - 1].content) copy[copy.length - 1] = { role: 'assistant', content: `（${msg}）` }; return copy; });
      },
    }, ctrl.signal);
    setStreaming(false); abortRef.current = null;
  };

  useEffect(() => {
    const q = params.get('q');
    if (q && !autoSent.current) {
      autoSent.current = true;
      send(q);
      const next = new URLSearchParams(params); next.delete('q'); setParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stop = () => { abortRef.current?.abort(); setStreaming(false); };
  const clear = () => {
    if (streaming) return;
    if (messages.length && !window.confirm('清空当前 AI 助教对话记录？')) return;
    setMessages([]); try { localStorage.removeItem(storeKey); } catch { /* ignore */ }
  };

  /* ---------------- 英语对话 ---------------- */
  const [scenarioId, setScenarioId] = useState('campus');
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
  const convKey = (sc: string) => `eng_conv_v1_${user?.username || 'guest'}_${sc}`;
  const loadConv = (sc: string): Msg[] => {
    try { const raw = localStorage.getItem(convKey(sc)); if (raw) { const arr = JSON.parse(raw); if (Array.isArray(arr) && arr.length) return arr; } } catch { /* ignore */ }
    return [{ role: 'assistant', content: (SCENARIOS.find((s) => s.id === sc) || SCENARIOS[0]).opening }];
  };
  const [conv, setConv] = useState<Msg[]>(() => loadConv('campus'));
  const [convInput, setConvInput] = useState('');
  const [convBusy, setConvBusy] = useState(false);
  const [feedback, setFeedback] = useState<any>(null);
  const [fbBusy, setFbBusy] = useState(false);
  const convAbort = useRef<AbortController | null>(null);
  const convScroll = useRef<HTMLDivElement>(null);

  useEffect(() => { const el = convScroll.current; if (el) el.scrollTop = el.scrollHeight; }, [conv, feedback]);
  useEffect(() => () => { convAbort.current?.abort(); stopSpeak(); }, []);

  const saveConv = (sc: string, list: Msg[]) => {
    try { localStorage.setItem(convKey(sc), JSON.stringify(list.slice(-30))); } catch { /* ignore */ }
  };
  const switchScenario = (id: string) => {
    if (id === scenarioId || convBusy) return;
    stopSpeak(); convAbort.current?.abort();
    saveConv(scenarioId, conv);
    setScenarioId(id); setConv(loadConv(id)); setFeedback(null); setConvInput('');
  };
  const resetConv = () => {
    if (convBusy) return;
    if (conv.length > 1 && !window.confirm('重新开始这个场景的对话？')) return;
    stopSpeak(); convAbort.current?.abort();
    const fresh: Msg[] = [{ role: 'assistant', content: scenario.opening }];
    setConv(fresh); saveConv(scenarioId, fresh); setFeedback(null);
  };
  const sendConv = async (text?: string) => {
    const content = (text ?? convInput).trim();
    if (!content || convBusy) return;
    const base = [...conv, { role: 'user' as const, content }];
    const withPlaceholder: Msg[] = [...base, { role: 'assistant', content: '' }];
    setConv(withPlaceholder); setConvInput(''); setFeedback(null); setConvBusy(true);
    const ctrl = new AbortController(); convAbort.current = ctrl;
    let acc = '';
    await apiStream('/api/ai/chat', { mode: 'conversation', scenario: scenarioId, messages: base }, {
      onDelta: (delta) => {
        acc += delta;
        setConv((list) => { const copy = [...list]; copy[copy.length - 1] = { role: 'assistant', content: acc }; return copy; });
      },
      onError: (msg) => {
        toast(msg);
        setConv((list) => { const copy = [...list]; if (!copy[copy.length - 1].content) copy[copy.length - 1] = { role: 'assistant', content: `（${msg}）` }; return copy; });
      },
    }, ctrl.signal);
    if (acc.trim()) saveConv(scenarioId, [...base, { role: 'assistant', content: acc }]);
    setConvBusy(false); convAbort.current = null;
  };
  const askFeedback = async () => {
    if (fbBusy || convBusy) return;
    if (conv.length < 2) { toast('先和 AI 聊两句，再请教练点评'); return; }
    setFbBusy(true);
    try {
      const r = await apiPost('/api/ai/feedback', { scenario: scenarioId, messages: conv });
      setFeedback(r);
    } catch (e: any) { toast(e.message || '点评失败'); } finally { setFbBusy(false); }
  };

  const licActive = !!license?.active;

  return (
    <div>
      <div className="page-head" style={{ marginBottom: 12 }}>
        <div>
          <div className="page-title">AI 助学</div>
          <div className="page-sub">AI 助教答疑 + 英语情景对话 + 题目 / 句子 / 单词 / 学情点评，由 {model} 驱动。{license ? (licActive ? `授权有效期至 ${license.expCn || license.exp}` : '当前尚未授权，去「设置」输入注册码后启用') : '正在读取授权状态…'}</div>
        </div>
        <div className="page-actions">
          {license && (licActive ? <Badge tone="green">AI 已授权</Badge> : <Badge tone="amber"><AlertCircle size={12} /> AI 未授权</Badge>)}
          {license && !licActive && <button className="btn btn-primary btn-sm" onClick={() => nav('/settings')}><KeyRound size={14} /> 输入注册码</button>}
        </div>
      </div>

      <div className="tutor-tabs">
        <button className={tab === 'assistant' ? 'active' : ''} onClick={() => setTab('assistant')}><BookOpen size={16} /> AI 助教 <small>答疑 · 语法 · 写作 · 规划</small></button>
        <button className={tab === 'conversation' ? 'active' : ''} onClick={() => { setTab('conversation'); const next = new URLSearchParams(params); next.set('tab', 'conversation'); setParams(next, { replace: true }); }}><MessageCircle size={16} /> 英语对话 <small>5 个场景 · AI 点评</small></button>
      </div>

      {license && !licActive && (
        <div className="tip-banner mt-3" style={{ background: 'linear-gradient(135deg,#fff3e9,#ffeadf)', borderColor: '#f3cdbb', color: '#7a3a1e' }}>
          <AlertCircle size={18} />
          <div><b>AI 功能需要系统注册码：</b>基础学习与「单词游乐场」小游戏不受影响。请联系项目作者获取注册码，然后在「设置 → 系统注册码」粘贴激活；激活成功后本页即可对话与讲解。</div>
        </div>
      )}

      {tab === 'assistant' && (
        <>
          <div className="row between wrap mt-3" style={{ marginBottom: 8 }}>
            <div className="small muted">对话记录只保存在当前账号（{user?.username}）的浏览器里；AI 也会犯错，关键结论请回到原文与课本核对。</div>
            <div className="row" style={{ gap: 7 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowTip((v) => !v)}><Lightbulb size={14} /> 怎么问效果最好</button>
              <button className="btn btn-ghost btn-sm" onClick={clear} disabled={streaming}><Eraser size={14} /> 清空对话</button>
            </div>
          </div>
          {showTip && (
            <div className="card card-soft small" style={{ padding: '12px 16px', marginBottom: 10 }}>
              好的提问 = 说明你卡在哪一步 + 附上你的尝试。例如：“这句读后续写我写成了 <i>He very fear</i>，想表达‘他很害怕’，怎么改更自然？” 也可以直接点下方快捷问题；做题后点「AI 再讲一遍」会带上原文、选项和你的答案。
            </div>
          )}
          <div className="card chat-wrap tutor-chat">
            <div className="chat-scroll" ref={scrollRef}>
              {messages.length === 0 && (
                <div className="chat-empty">
                  <div className="chat-empty-icon"><Sparkles size={24} /></div>
                  <div className="chat-empty-title">今天想问点什么？</div>
                  <div className="small muted mt-1">可以让我讲一个语法点、辨析一组易混词、点评一句翻译，或者帮你安排下一步学习。</div>
                  <div className="quick-prompts mt-3" style={{ justifyContent: 'center' }}>
                    {QUICK_ASSISTANT.map((q) => <button key={q} className="chip chip-btn" onClick={() => send(q)}>{q}</button>)}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={`msg ${m.role}`}>
                  <div className="msg-avatar">{m.role === 'user' ? '我' : 'AI'}</div>
                  <div className="msg-bubble">{m.content ? <Markdown>{m.content}</Markdown> : <span className="muted typing-dots">正在组织语言</span>}</div>
                </div>
              ))}
            </div>
            {messages.length > 0 && (
              <div className="quick-prompts" style={{ marginTop: 8 }}>
                {QUICK_ASSISTANT.slice(0, 3).map((q) => <button key={q} className="chip chip-btn" onClick={() => send(q)} disabled={streaming}>{q}</button>)}
              </div>
            )}
            <div className="chat-input-row">
              <textarea className="input" rows={1} placeholder="输入问题，Enter 发送，Shift+Enter 换行…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }} disabled={streaming} />
              {streaming ? <button className="btn btn-ghost" onClick={stop}><Square size={14} /> 停止</button> : <button className="btn btn-primary" onClick={() => send(input)} disabled={!input.trim()}><Send size={15} /> 发送</button>}
            </div>
          </div>
        </>
      )}

      {tab === 'conversation' && (
        <div className="conv-layout mt-3">
          <div className="conv-scenarios">
            {SCENARIOS.map((s) => (
              <button key={s.id} className={`conv-scenario ${scenarioId === s.id ? 'active' : ''}`} onClick={() => switchScenario(s.id)}>
                <span className="cs-top"><b>{s.title}</b><Badge tone={scenarioId === s.id ? 'coral' : 'neutral'}>{s.level}</Badge></span>
                <span className="cs-desc">{s.desc}</span>
              </button>
            ))}
          </div>

          <div className="card conv-card">
            <div className="row between wrap">
              <div>
                <div className="card-title"><MessageCircle size={17} /> {scenario.title} <Badge tone="violet">{scenario.level}</Badge></div>
                <div className="card-sub">直接用英文回复 AI；每轮 2–4 句就够。点「AI 点评」可让教练指出错误并给更地道的表达。</div>
              </div>
              <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                {conv.length > 1 && <button className="btn btn-ghost btn-sm" onClick={askFeedback} disabled={fbBusy || convBusy}>{fbBusy ? <Loader2 size={14} className="spin" /> : <CheckCheck size={14} />} {fbBusy ? '教练在看…' : 'AI 点评'}</button>}
                <button className="btn btn-ghost btn-sm" onClick={resetConv} disabled={convBusy}><RotateCcw size={14} /> 重新开始</button>
              </div>
            </div>

            <div className="conv-scroll" ref={convScroll}>
              {conv.map((m, i) => (
                <div key={i} className={`conv-msg ${m.role}`}>
                  <div className="conv-avatar">{m.role === 'user' ? '你' : 'AI'}</div>
                  <div className="conv-bubble">
                    <div className="conv-text">{m.content || (m.role === 'assistant' && convBusy ? <span className="muted typing-dots">AI 正在想怎么接</span> : '')}</div>
                    {m.role === 'assistant' && m.content && (
                      <div className="conv-tools">
                        <button className="link-btn" onClick={() => speakText(m.content)}><Volume2 size={13} /> 朗读</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {feedback && (
                <div className="feedback-panel">
                  <div className="row between">
                    <div className="strong"><CheckCheck size={15} style={{ verticalAlign: -2 }} /> AI 教练点评</div>
                    <button className="link-btn" onClick={() => setFeedback(null)}>收起</button>
                  </div>
                  <div className="fb-overall">{feedback.overall}</div>
                  {feedback.corrections?.length > 0 && (
                    <div className="fb-block">
                      <div className="fb-label">可以改得更准确</div>
                      {feedback.corrections.map((c: any, i: number) => (
                        <div key={i} className="fb-item">
                          <div className="fb-original">{c.original}</div>
                          <div className="fb-corrected">{c.corrected}</div>
                          <div className="fb-reason">{c.reason}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {feedback.upgrades?.length > 0 && (
                    <div className="fb-block">
                      <div className="fb-label">升级成更地道的表达</div>
                      {feedback.upgrades.map((u: any, i: number) => (
                        <div key={i} className="fb-item">
                          <div className="fb-original">{u.basic}</div>
                          <div className="fb-corrected">{u.better}</div>
                          <div className="fb-reason">{u.tip}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {feedback.suggestedReply && <div className="fb-next"><b>可以这样接：</b>{feedback.suggestedReply}</div>}
                  {feedback.nextTip && <div className="fb-tip"><Lightbulb size={14} /> {feedback.nextTip}</div>}
                </div>
              )}
            </div>

            <div className="conv-hints">
              {scenario.hints.map((h) => <button key={h} className="chip chip-btn" onClick={() => setConvInput(h)} disabled={convBusy}>{h}</button>)}
            </div>
            <div className="chat-input-row">
              <textarea className="input" rows={1} placeholder="用英文回复…（Enter 发送，Shift+Enter 换行）" value={convInput} onChange={(e) => setConvInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendConv(); } }} disabled={convBusy} spellCheck={false} />
              {convBusy ? <button className="btn btn-ghost" onClick={() => { convAbort.current?.abort(); setConvBusy(false); }}><Square size={14} /> 停止</button> : <button className="btn btn-primary" onClick={() => sendConv()} disabled={!convInput.trim()}><Send size={15} /> 发送</button>}
            </div>
            <div className="tiny muted" style={{ marginTop: 7 }}><Languages size={12} style={{ verticalAlign: -2 }} /> 小提示：先点上面的参考句再改成自己的内容，比直接想整句更容易开口；说错没关系，AI 会自然复述正确说法。</div>
          </div>
        </div>
      )}
    </div>
  );
}
