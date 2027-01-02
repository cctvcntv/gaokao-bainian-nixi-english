import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props { children: ReactNode }
interface State { hasError: boolean; message: string }

/** 全局错误边界：渲染异常时展示可恢复的降级界面，避免整页白屏 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || '未知错误' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ui error]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="eb-mask" role="alert">
        <div className="eb-card">
          <div className="eb-icon" aria-hidden="true">🛠️</div>
          <div className="eb-title">页面遇到了一点意外</div>
          <div className="eb-sub">你的学习数据保存在本机数据库里，不会因为页面异常而丢失。可以先刷新重试，或返回今日学习继续。</div>
          <div className="eb-detail tiny muted">{this.state.message}</div>
          <div className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginTop: 14 }}>
            <button className="btn btn-primary" onClick={() => { window.location.reload(); }}>刷新页面</button>
            <button className="btn btn-soft" onClick={() => { window.location.href = '/'; }}>返回今日学习</button>
          </div>
        </div>
      </div>
    );
  }
}
