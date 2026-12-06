import React from 'react';
import { attemptChunkSelfHeal, isChunkLoadErrorMessage } from '../utils/chunkSelfHeal';

interface ErrorBoundaryState {
  hasError: boolean;
  recoveringChunk: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, recoveringChunk: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const isChunk = isChunkLoadErrorMessage(`${error?.message ?? ''} ${error?.stack ?? ''}`);
    return { hasError: true, recoveringChunk: isChunk };
  }

  componentDidCatch(error: Error): void {
    const combined = `${error?.message ?? ''} ${error?.stack ?? ''}`;
    if (isChunkLoadErrorMessage(combined)) {
      void attemptChunkSelfHeal(combined).then((started) => {
        if (!started) {
          this.setState({ recoveringChunk: false });
        }
      });
      return;
    }
    console.error('[ErrorBoundary] 未預期畫面錯誤：', error);
  }

  render() {
    if (this.state.hasError) {
      if (this.state.recoveringChunk) {
        return (
          <div className="fallback-screen">
            <div className="fallback-card">
              <h2>🚀 正在同步最新版本...</h2>
              <p>偵測到石門夜市遊戲剛更新完成，自動為您重新載入中。</p>
            </div>
          </div>
        );
      }
      return (
        <div className="fallback-screen">
          <div className="fallback-card">
            <h2>🏮 攤位暫時忙碌中</h2>
            <p>畫面遇到了一點小狀況，點下方按鈕重新整理即可恢復正常。</p>
            <button
              type="button"
              className="cta-start-btn"
              onClick={() => window.location.reload()}
            >
              重新載入遊戲
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
