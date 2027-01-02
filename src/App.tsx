import { useCallback, useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, useLocation, Navigate } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './auth';
import LoginPage from './pages/LoginPage';
import {
  Home, BookOpen, Brain, CalendarCheck, Flag, Library, PenLine, Layers, Timer, BarChart3, Settings, Flame, GraduationCap, User, Eye, Compass, Sparkles, Gamepad2, Headphones, Keyboard,
} from 'lucide-react';
import { apiGet } from './api';
import { ToastProvider } from './components/ui';
import LicenseRequiredModal from './components/LicenseRequiredModal';
import PetDock from './components/PetDock';
import ListenSpeakPage from './pages/ListenSpeakPage';
import SpellingPage from './pages/SpellingPage';
import TutorPage from './pages/TutorPage';
import RelaxPage from './pages/RelaxPage';
import GamePlayPage from './pages/GamePlayPage';
import MistakeDrillPage from './pages/MistakeDrillPage';
import TodayPage from './pages/TodayPage';
import WordsPage from './pages/WordsPage';
import WordDetailPage from './pages/WordDetailPage';
import StudyPage from './pages/StudyPage';
import MemoryPage from './pages/MemoryPage';
import PlanPage from './pages/PlanPage';
import CampaignPage from './pages/CampaignPage';
import ReadingListPage from './pages/ReadingListPage';
import ReadingPage from './pages/ReadingPage';
import SentencesPage from './pages/SentencesPage';
import GrammarPage from './pages/GrammarPage';
import GrammarDetailPage from './pages/GrammarDetailPage';
import ExamsPage from './pages/ExamsPage';
import ExamPage from './pages/ExamPage';
import ReportPage from './pages/ReportPage';
import SettingsPage from './pages/SettingsPage';

const NAV_LEARN = [
  { to: '/', label: '今日学习', icon: Home, end: true },
  { to: '/words', label: '图景词库', icon: Library },
  { to: '/memory', label: '记忆实验室', icon: Brain },
  { to: '/plan', label: '学习计划', icon: CalendarCheck },
  { to: '/campaign', label: '百日作战', icon: Flag },
];
const NAV_INPUT = [
  { to: '/spelling', label: '单词拼写', icon: Keyboard },
  { to: '/reading', label: '精读训练', icon: BookOpen },
  { to: '/listen', label: '听说训练', icon: Headphones },
  { to: '/sentences', label: '句子工坊', icon: PenLine },
  { to: '/grammar', label: '语法图谱', icon: Layers },
  { to: '/exam', label: '微模考', icon: Timer },
  { to: '/tutor', label: 'AI 助学', icon: Sparkles },
];
const NAV_RELAX = [
  { to: '/relax', label: '单词游乐场', icon: Gamepad2 },
];
const NAV_FEEDBACK = [
  { to: '/report', label: '学情报告', icon: BarChart3 },
  { to: '/settings', label: '设置', icon: Settings },
];
const BOTTOM = [
  { to: '/', label: '今日', icon: Home, end: true },
  { to: '/words', label: '背词', icon: Library },
  { to: '/listen', label: '听说', icon: Headphones },
  { to: '/reading', label: '阅读', icon: BookOpen },
  { to: '/sentences', label: '句子', icon: PenLine },
  { to: '/settings', label: '我的', icon: User },
];

interface Summary {
  daysLeft: number; examDate: string; streakDays: number; estimated: number; scoreLabel: string; level: number;
  avgRetention: number; mastered: number; tracked: number; wordCount: number;
}

function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const [summary, setSummary] = useState<Summary | null>(null);

  const load = useCallback(() => {
    apiGet('/api/today').then((d) => {
      const s = d.summary;
      setSummary({ daysLeft: s.daysLeft, examDate: s.examDate, streakDays: s.streakDays, estimated: s.estimated, scoreLabel: s.scoreLabel, level: s.level, avgRetention: s.avgRetention, mastered: s.mastered, tracked: s.tracked, wordCount: s.wordCount });
    }).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [location.pathname, load]);
  useEffect(() => {
    const fn = () => load();
    window.addEventListener('shell:refresh', fn);
    return () => window.removeEventListener('shell:refresh', fn);
  }, [load]);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">Aa</div>
          <div>
            <div className="brand-name">百日逆袭</div>
            <div className="brand-sub">高考英语 · 图景学习系统</div>
          </div>
        </div>
        <nav className="nav">
          <div className="nav-sep">学习闭环</div>
          {NAV_LEARN.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          ))}
          <div className="nav-sep">输入与输出</div>
          {NAV_INPUT.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          ))}
          <div className="nav-sep">游戏化学习</div>
          {NAV_RELAX.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          ))}
          <div className="nav-sep">反馈与设置</div>
          {NAV_FEEDBACK.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <n.icon size={18} /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="count-card">
            <div className="cc-label">距 {summary?.examDate ? summary.examDate.slice(0, 4) : '2027'} 年高考</div>
            <div className="cc-num">{summary ? summary.daysLeft : '—'}<small>天</small></div>
            <div className="cc-meter"><div style={{ width: `${Math.round((summary?.avgRetention || 0) * 100)}%` }} /></div>
            <div className="cc-date">{summary ? `记忆保持率 ${Math.round(summary.avgRetention * 100)}% · ${summary.estimated || '—'} 分` : '加载中…'}</div>
          </div>
        </div>
      </aside>

      <div className="main">
        <div className="mobile-top">
          <div className="mt-brand">
            <div className="brand-mark">Aa</div>
            <div className="mt-name">百日逆袭 · 高考英语</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {summary && <span className="badge badge-amber"><Flame size={12} /> {summary.streakDays} 天</span>}
            <span className="badge badge-green"><GraduationCap size={12} /> {summary ? summary.estimated || '—' : '—'} 分</span>
          </div>
        </div>
        <div className="main-inner">{children}</div>
      </div>

      <nav className="bottom-nav">
        {BOTTOM.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `bottom-item ${isActive ? 'active' : ''}`}>
            <n.icon size={20} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <PetDock />
    </div>
  );
}

function Gated() {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="auth-loading"><div className="brand-mark" style={{ width: 48, height: 48, fontSize: 22 }}>Aa</div><div>正在进入…</div></div>;
  }
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<TodayPage />} />
        <Route path="/words" element={<WordsPage />} />
        <Route path="/words/:id" element={<WordDetailPage />} />
        <Route path="/study" element={<StudyPage />} />
        <Route path="/spelling" element={<SpellingPage />} />
        <Route path="/memory" element={<MemoryPage />} />
        <Route path="/plan" element={<PlanPage />} />
        <Route path="/campaign" element={<CampaignPage />} />
        <Route path="/reading" element={<ReadingListPage />} />
        <Route path="/reading/:id" element={<ReadingPage />} />
        <Route path="/listen" element={<ListenSpeakPage />} />
        <Route path="/sentences" element={<SentencesPage />} />
        <Route path="/grammar" element={<GrammarPage />} />
        <Route path="/grammar/:id" element={<GrammarDetailPage />} />
        <Route path="/exam" element={<ExamsPage />} />
        <Route path="/exam/:id" element={<ExamPage />} />
        <Route path="/tutor" element={<TutorPage />} />
        <Route path="/relax" element={<RelaxPage />} />
        <Route path="/relax/:gameId" element={<GamePlayPage />} />
        <Route path="/mistake-drill" element={<MistakeDrillPage />} />
        <Route path="/report" element={<ReportPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}

function NotFound() {
  return (
    <div className="card nf-card">
      <div className="nf-code" aria-hidden="true">404</div>
      <div className="nf-title">页面走丢了</div>
      <div className="nf-sub">这个地址不存在，可能是链接写错或页面已调整。可以回到今日学习继续，或者去单词游乐场放松一下。</div>
      <div className="row nf-actions">
        <Link className="btn btn-primary" to="/">返回今日学习</Link>
        <Link className="btn btn-soft" to="/relax">去单词游乐场</Link>
        <Link className="btn btn-ghost" to="/words">去词库</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <Gated />
          <LicenseRequiredModal />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
