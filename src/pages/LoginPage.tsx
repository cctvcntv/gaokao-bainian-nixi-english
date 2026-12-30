import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Lock, ArrowRight, Loader2, Sparkles, Brain, BookOpen, PenLine } from 'lucide-react';
import { apiGet, apiPost } from '../api';
import { useAuth } from '../auth';
import WordArt from '../components/WordArt';
import { PetAvatar } from '../components/PetDock';

type Tab = 'login' | 'register';

export default function LoginPage() {
  const nav = useNavigate();
  const { setUser } = useAuth();
  const [tab, setTab] = useState<Tab>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [defaultAccount, setDefaultAccount] = useState<{ username: string; password: string } | null>(null);

  useEffect(() => {
    apiGet('/api/auth/me').then((d) => { if (d.defaultAccount) setDefaultAccount(d.defaultAccount); }).catch(() => {});
  }, []);

  const submit = async () => {
    setErr('');
    if (!username.trim() || !password) { setErr('请输入用户名和密码'); return; }
    if (tab === 'register') {
      if (password.length < 6) { setErr('密码至少 6 位'); return; }
      if (password !== confirm) { setErr('两次输入的密码不一致'); return; }
    }
    setBusy(true);
    try {
      const d = tab === 'login'
        ? await apiPost('/api/auth/login', { username: username.trim(), password })
        : await apiPost('/api/auth/register', { username: username.trim(), password, displayName: displayName.trim() || username.trim() });
      setUser(d.user);
      nav('/', { replace: true });
    } catch (e: any) {
      setErr(e.message || '操作失败，请重试');
    }
    setBusy(false);
  };
  const switchTab = (t: Tab) => { setTab(t); setErr(''); };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-left">
          <div className="login-art">
            <WordArt word="ambition" scene="summit" palette={['#1e1b4b', '#ff7a45', '#fde68a']} caption="把台阶垒成山，把野心踩成路" showLabel={false} rounded={false} />
          </div>
          <div className="login-left-inner">
            <div className="row" style={{ gap: 12 }}>
              <div className="brand-mark login-mark">Aa</div>
              <div>
                <div className="login-brand">百日逆袭</div>
                <div className="login-brand-sub">高考英语 · 图景学习系统</div>
              </div>
            </div>
            <div className="login-tagline">把单词，<br />变成看得见的记忆。</div>
            <div className="login-features">
              <div><span className="login-dot" /><span><b>图景记词</b>：每个精讲词一张冲击力海报，配谐音、词根、故事、对比</span></div>
              <div><span className="login-dot" /><span><b>遗忘曲线</b>：FSRS 风格幂律模型 + 90% 保持率复习调度</span></div>
              <div><span className="login-dot" /><span><b>精读输入</b>：说明文、记叙文、全景长文，点词即查、读后检测</span></div>
              <div><span className="login-dot" /><span><b>句子输出</b>：整句跟打、拼图、拆句、听写、中译英五种模式</span></div>
            </div>
            <div className="login-badges">
              <span><Brain size={13} /> 自适应计划</span>
              <span><BookOpen size={13} /> 6 篇精读</span>
              <span><PenLine size={13} /> 24 个句型</span>
            </div>
            <div className="login-pet">
              <PetAvatar stage={1} mood="happy" size={78} animate />
              <div className="login-pet-bubble">Hi，我是陪学宠物<strong>小E</strong>～ 番茄钟一响，我就陪你一起把英语拿下！</div>
            </div>
          </div>
        </div>

        <div className="login-right">
          <div className="login-tabs">
            <button className={`login-tab ${tab === 'login' ? 'active' : ''}`} onClick={() => switchTab('login')}>登录</button>
            <button className={`login-tab ${tab === 'register' ? 'active' : ''}`} onClick={() => switchTab('register')}>注册新用户</button>
          </div>
          <div className="login-form">
            <div className="field">
              <label>用户名</label>
              <div className="login-input-wrap">
                <User size={16} />
                <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={tab === 'login' ? '输入你的用户名' : '2–20 位字母、数字、下划线或中文'} autoComplete="username" onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
              </div>
            </div>
            {tab === 'register' && (
              <div className="field">
                <label>昵称（显示在首页问候里，可选）</label>
                <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="例如：小明" maxLength={20} />
              </div>
            )}
            <div className="field">
              <label>密码</label>
              <div className="login-input-wrap">
                <Lock size={16} />
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tab === 'login' ? '输入密码' : '至少 6 位'} autoComplete={tab === 'login' ? 'current-password' : 'new-password'} onKeyDown={(e) => { if (e.key === 'Enter' && tab === 'login') submit(); }} />
              </div>
            </div>
            {tab === 'register' && (
              <div className="field">
                <label>确认密码</label>
                <div className="login-input-wrap">
                  <Lock size={16} />
                  <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="再输入一次密码" autoComplete="new-password" onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
                </div>
              </div>
            )}
            {err && <div className="login-err">{err}</div>}
            <button className="btn btn-primary btn-lg login-submit" onClick={submit} disabled={busy}>
              {busy ? <Loader2 size={17} className="spin" /> : tab === 'login' ? <ArrowRight size={17} /> : <Sparkles size={17} />}
              {busy ? '请稍候…' : tab === 'login' ? '登录并开始学习' : '注册并开始学习'}
            </button>
            {tab === 'login' && defaultAccount && (
              <div className="login-hint">
                <div className="strong" style={{ marginBottom: 4 }}>第一次使用？</div>
                可以直接用默认本地账号 <span className="kbd">{defaultAccount.username}</span> / <span className="kbd">{defaultAccount.password}</span> 登录，
                <button className="login-link" onClick={() => { setUsername(defaultAccount.username); setPassword(defaultAccount.password); setErr(''); }}>一键填入</button>
                ；也可以在「注册新用户」创建自己的账号。所有数据只保存在这台电脑上。
              </div>
            )}
            {tab === 'register' && (
              <div className="login-hint">本系统是本地多用户：每个账号有独立的单词记忆状态、学习计划、精读与模考记录，互不影响。学习数据可随时在「设置」中导出备份。</div>
            )}
          </div>
        </div>
      </div>
      <div className="login-foot">百日逆袭 · 高考英语 v2.0.1 · 本地运行 · 数据存储在本机 data/app.db</div>
    </div>
  );
}
