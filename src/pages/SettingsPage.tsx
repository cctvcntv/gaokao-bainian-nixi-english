import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Save, Lock, LogOut, Download, RotateCcw, Brain, Info, ShieldAlert, CalendarCheck, BookOpen, Library, Layers, Database, ShieldCheck, CheckCircle2, AlertCircle, Phone, Loader2, KeyRound } from 'lucide-react';
import { apiGet, apiPost, apiPut, refreshShell } from '../api';
import { useAuth } from '../auth';
import { Loading, PageHead, Badge, useToast } from '../components/ui';
import { LICENSE_CONTACT } from '../license';

export default function SettingsPage() {
  const nav = useNavigate();
  const toast = useToast();
  const { logout } = useAuth();
  const [settings, setSettings] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [pwd, setPwd] = useState({ oldPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);
  const [err, setErr] = useState('');
  const [code, setCode] = useState('');
  const [activating, setActivating] = useState(false);
  const [licenseErr, setLicenseErr] = useState('');
  const [licenseMsg, setLicenseMsg] = useState<{ message: string; expCn: string; test?: any } | null>(null);

  useEffect(() => {
    apiGet('/api/settings').then((d) => { setSettings(d); setForm(d); }).catch((e) => setErr(e.message));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const d = await apiPut('/api/settings', {
        user_name: form.user_name, exam_date: form.exam_date, daily_minutes: Number(form.daily_minutes),
        target_score: Number(form.target_score), new_per_day: Number(form.new_per_day),
      });
      setSettings(d); setForm(d); refreshShell(); toast('学习档案已保存，计划会按新设置调整', 'success');
    } catch (e: any) { toast(e.message || '保存失败'); } finally { setSaving(false); }
  };

  const changePwd = async () => {
    if (!pwd.oldPassword || !pwd.newPassword) { toast('请填写原密码和新密码'); return; }
    if (pwd.newPassword.length < 6) { toast('新密码至少 6 位'); return; }
    if (pwd.newPassword !== pwd.confirm) { toast('两次输入的新密码不一致'); return; }
    setChanging(true);
    try {
      await apiPost('/api/account/password', { oldPassword: pwd.oldPassword, newPassword: pwd.newPassword });
      toast('密码已修改，请重新登录', 'success');
      setTimeout(async () => { await logout(); nav('/login', { replace: true }); }, 700);
    } catch (e: any) { toast(e.message || '修改失败'); } finally { setChanging(false); }
  };

  const activateLicense = async () => {
    setLicenseErr('');
    const c = code.trim();
    if (!c) { setLicenseErr('请粘贴项目作者提供的注册码'); return; }
    setActivating(true);
    try {
      const r = await apiPost('/api/license/activate', { code: c });
      setSettings((s: any) => ({ ...s, license: r.license }));
      setCode('');
      setLicenseMsg({ message: r.message || `恭喜系统授权成功！VIP（AI助学）延续至${r.license?.expCn || ''}`, expCn: r.license?.expCn || '', test: r.test });
      toast('系统授权成功，AI 助学已开启', 'success');
    } catch (e: any) {
      setLicenseErr(e.message || '激活失败，请检查注册码');
      toast(e.message || '激活失败，请检查注册码');
    }
    setActivating(false);
  };

  const reset = async () => {
    if (!window.confirm('确定清空当前账号的全部学习数据吗？\n包括：单词记忆状态、每日记录、精读/句子/语法/模考记录、学习计划、游戏记录与农场存档。\n账号、系统授权与个人设置会保留，此操作不可撤销。')) return;
    try {
      await apiPost('/api/reset', {});
      refreshShell(); toast('学习数据已清空，可以重新开始', 'success');
      setTimeout(() => nav('/'), 500);
    } catch (e: any) { toast(e.message || '重置失败'); }
  };

  if (err) return <div className="card">加载失败：{err}</div>;
  if (!settings) return <div className="card"><Loading text="正在读取设置…" /></div>;
  const lic = settings.license || { active: false, reason: 'missing', exp: '', expCn: '', daysLeft: 0 };

  return (
    <div>
      <PageHead title="设置" sub="学习档案、注册码（AI 助学）、账号安全与数据管理；所有学习数据只保存在这台电脑的 data/app.db" />

      <div className="settings-grid">
        <div className="card">
          <div className="card-title"><User size={17} /> 学习档案</div>
          <div className="card-sub">这些信息会影响每日计划、预估分与倒计时</div>
          <div className="form-grid mt-3">
            <div className="field">
              <label>称呼</label>
              <input className="input" value={form.user_name || ''} maxLength={20} onChange={(e) => setForm({ ...form, user_name: e.target.value })} placeholder="首页问候里怎么称呼你" />
            </div>
            <div className="field">
              <label><CalendarCheck size={13} style={{ verticalAlign: -2 }} /> 高考日期</label>
              <input className="input" type="date" value={form.exam_date || ''} onChange={(e) => setForm({ ...form, exam_date: e.target.value })} />
            </div>
            <div className="field">
              <label>每日目标时长（分钟）</label>
              <input className="input" type="number" min={10} max={120} value={form.daily_minutes ?? ''} onChange={(e) => setForm({ ...form, daily_minutes: e.target.value })} />
              <div className="hint">建议 30–45 分钟；≤ 20 分钟时系统会自动压缩新词量</div>
            </div>
            <div className="field">
              <label>目标分数（60–150）</label>
              <input className="input" type="number" min={60} max={150} value={form.target_score ?? ''} onChange={(e) => setForm({ ...form, target_score: e.target.value })} />
              <div className="hint">用于学情报告中的目标对照，不影响题目难度</div>
            </div>
            <div className="field">
              <label>每日新词上限（4–20）</label>
              <input className="input" type="number" min={4} max={20} value={form.new_per_day ?? ''} onChange={(e) => setForm({ ...form, new_per_day: e.target.value })} />
              <div className="hint">这是“基准值”，系统会根据到期复习量与近期正确率自动加减</div>
            </div>
          </div>
          <div className="row mt-3" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={save} disabled={saving}><Save size={15} /> {saving ? '保存中…' : '保存设置'}</button>
            <button className="btn btn-ghost" onClick={() => setForm(settings)}>还原</button>
            <span className="small muted" style={{ alignSelf: 'center' }}>保存后会按新设置重排未来 7 天计划</span>
          </div>
        </div>

        <div className="grid" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-title"><Lock size={17} /> 账号与安全</div>
            <div className="card-sub">当前账号：<b>{settings.username}</b>（{settings.displayName}）</div>
            <div className="form-grid mt-3" style={{ gridTemplateColumns: '1fr' }}>
              <div className="field"><label>原密码</label><input className="input" type="password" value={pwd.oldPassword} onChange={(e) => setPwd({ ...pwd, oldPassword: e.target.value })} autoComplete="current-password" /></div>
              <div className="field"><label>新密码（至少 6 位）</label><input className="input" type="password" value={pwd.newPassword} onChange={(e) => setPwd({ ...pwd, newPassword: e.target.value })} autoComplete="new-password" /></div>
              <div className="field"><label>确认新密码</label><input className="input" type="password" value={pwd.confirm} onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })} autoComplete="new-password" /></div>
            </div>
            <div className="row mt-3" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-soft" onClick={changePwd} disabled={changing}><Lock size={15} /> {changing ? '修改中…' : '修改密码'}</button>
              <button className="btn btn-ghost" onClick={async () => { await logout(); nav('/login', { replace: true }); }}><LogOut size={15} /> 退出登录 / 切换账号</button>
            </div>
          </div>

          <div className="card" data-testid="license-card">
            <div className="card-title"><ShieldCheck size={17} /> 系统注册码 <span className="small muted" style={{ fontWeight: 400 }}>· AI 助学授权</span></div>
            <div className="card-sub">输入项目作者提供的注册码并激活后，开启 VIP（AI 助学）至授权期限；注册码与数学项目通用（GKL1 开头），底层使用同一套 DeepSeek 配置</div>

            {lic.active ? (
              <div className="license-status active">
                <div className="strong"><CheckCircle2 size={16} /> VIP（AI 助学）已授权</div>
                <div className="small mt-1">有效期至 <span className="strong">{lic.expCn || lic.exp}</span> · 剩余 {lic.daysLeft} 天</div>
              </div>
            ) : lic.reason === 'expired' ? (
              <div className="license-status expired">
                <div className="strong"><AlertCircle size={16} /> 授权已过期</div>
                <div className="small mt-1">已于 <span className="strong">{lic.expCn || lic.exp}</span> 到期，AI 功能已暂停；基础学习与放松小游戏仍可正常使用。</div>
              </div>
            ) : (
              <div className="license-status none">
                <div className="strong"><ShieldCheck size={16} /> 未授权（仅基础功能可用）</div>
                <div className="small mt-1">背词、遗忘曲线、精读、句子工坊、语法、微模考、学习计划与放松小游戏不受影响；AI 助教、英语对话点评、AI 题目讲解、AI 学情建议需输入注册码后启用。</div>
              </div>
            )}

            {licenseMsg && (
              <div className="license-success mt-2">
                <b>{licenseMsg.message}</b>
                {licenseMsg.test && <div className="tiny mt-1">DeepSeek 连接测试通过：{licenseMsg.test.reply || '连接成功'} · {licenseMsg.test.model || 'deepseek-chat'} · {licenseMsg.test.latencyMs} ms</div>}
              </div>
            )}

            <div className="field mt-3">
              <label><KeyRound size={13} style={{ verticalAlign: -2 }} /> 注册码</label>
              <textarea className="input license-code-input" rows={4} value={code} onChange={(e) => setCode(e.target.value)} placeholder="粘贴项目作者提供的注册码（GKL1. 开头，可跨行）" spellCheck={false} autoComplete="off" />
              <div className="hint">系统会先校验签名与有效期，再测试 DeepSeek 连接；两步都通过后才写入授权。激活后不再保存明文 API Key，运行时从注册码解密获取。</div>
            </div>
            <div className="row mt-2 wrap" style={{ gap: 10 }}>
              <button className="btn btn-primary" onClick={activateLicense} disabled={activating}>
                {activating ? <Loader2 size={15} className="spin" /> : <ShieldCheck size={15} />}
                {activating ? '正在验证并激活…' : lic.active ? '更新 / 续期注册码' : '保存并激活'}
              </button>
              {licenseErr && <span className="badge badge-red"><AlertCircle size={12} /> {licenseErr}</span>}
            </div>
            <div className="lock-note mt-3">
              <Phone size={16} />
              <div className="tiny">请联系项目作者（{LICENSE_CONTACT.name}，{LICENSE_CONTACT.phones.join('、')}）获取注册码。注册码与授权期限绑定，一码一授权；到期后请联系作者续期。授权为整机共享，同一台电脑上的账号都可使用 AI 功能。</div>
            </div>
          </div>

          <div className="card">
            <div className="card-title"><Database size={17} /> 数据与备份</div>
            <div className="card-sub">学习数据保存在本机 data/app.db；重装前建议导出备份</div>
            <div className="data-actions mt-3">
              <a className="btn btn-soft" href="/api/export" download><Download size={15} /> 导出学习数据（JSON）</a>
              <button className="btn btn-danger-soft" onClick={reset}><RotateCcw size={15} /> 清空当前账号学习数据</button>
            </div>
            <div className="tiny muted mt-2">导出文件包含：每日记录、单词记忆状态、精读/句子/语法/模考记录与计划；不包含密码和系统文件。</div>
          </div>
        </div>
      </div>

      <div className="card mt-4 card-soft">
        <div className="card-title"><Info size={17} /> 关于这套系统</div>
        <div className="about-grid">
          <div><Brain size={18} /><b>记忆模型</b><span>FSRS 风格幂律遗忘曲线 R(t) = (1 + 19/81·t/S)^(-0.5)，目标保持率 90%；四档评分动态更新难度 D 与稳定性 S。</span></div>
          <div><Library size={18} /><b>内容与游戏</b><span>{settings.wordCount || 3705} 个高考词库词条、59 个图景精讲词（谐音/词根/故事/画面）、6 篇精读、24 个高频句型、8 个语法模块、3 套微模考，以及 8 款植入单词的放松小游戏。</span></div>
          <div><BookOpen size={18} /><b>学习方法</b><span>图景联想 + 主动回忆 + 间隔重复 + 精读输入 + 句子输出 + 限时微模考，五环互相供能。</span></div>
          <div><Layers size={18} /><b>设计与 AI</b><span>本地多用户、数据隔离、无排行榜、无随机掉落；AI 由 DeepSeek 驱动，需系统注册码授权，未授权时基础学习与游戏照常可用。游戏每日最多计入 60 XP，不替代间隔复习。</span></div>
        </div>
        <div className="row mt-3" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Badge tone="green">本地运行</Badge><Badge tone="violet">多用户隔离</Badge><Badge tone="coral">数据可导出</Badge><Badge>v1.0</Badge>
        </div>
      </div>

      <div className="danger-note mt-3">
        <ShieldAlert size={16} />
        <span>安全提示：默认账号仅用于首次体验，请尽快修改密码；不要把账号密码或导出的学习数据发给不信任的人。</span>
      </div>
    </div>
  );
}
