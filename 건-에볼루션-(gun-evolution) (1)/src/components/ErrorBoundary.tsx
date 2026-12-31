import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  constructor(props: React.PropsWithChildren) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '알 수 없는 오류가 발생했어요.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendly = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.includes('Quota exceeded')) {
          friendly = '클라우드 저장 일일 무료 할당량이 초과되었어요. 내일(태평양 자정) 다시 초기화됩니다.';
        } else if (parsed.error.includes('Missing or insufficient permissions')) {
          friendly = `클라우드 접근 권한 오류가 발생했어요 (${parsed.operationType || 'read'} ${parsed.path || ''}). 다시 로그인해 주세요.`;
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      // keep raw message
    }

    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#0f1220] p-6 text-center text-white">
        <div className="w-full max-w-md rounded-2xl border-2 border-[#ff5a5f]/60 bg-[#181c33] p-6 shadow-2xl">
          <h2 className="text-xl font-extrabold text-[#ffd166]">문제가 발생했어요</h2>
          <p className="mt-3 break-words text-sm leading-relaxed text-white/85">{friendly}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 w-full rounded-xl border-2 border-[#ffd166] bg-[#ffd166] px-4 py-2.5 text-sm font-extrabold text-[#222222] transition-transform active:scale-95"
          >
            다시 불러오기
          </button>
        </div>
      </div>
    );
  }
}
