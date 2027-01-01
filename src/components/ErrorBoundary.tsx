import React from 'react';
import { clearTransientClientCachesPreservingAccount } from '../services/progression';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('[ErrorBoundary] Uncaught render error:', {
      name: error?.name,
      message: error?.message,
      stack: error?.stack,
      componentStack: errorInfo?.componentStack,
    });
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleClearCacheAndReload = (): void => {
    try {
      clearTransientClientCachesPreservingAccount();
    } catch {
      // Proceed with reload even if storage access is restricted
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="absolute inset-0 flex items-center justify-center bg-[#231208] text-[#fff8eb] p-5">
          <div className="max-w-md w-full rounded-2xl border-2 border-[#f59e0b] bg-[#311a0c] p-6 shadow-2xl">
            <h1 className="text-xl font-bold text-[#fde047] mb-2">Something spilled the ሲኒ!</h1>
            <p className="text-sm text-[#fde68a] mb-4 break-words">{this.state.message}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="error-boundary-reload-btn"
                onClick={this.handleReload}
                className="px-5 py-2.5 rounded-xl bg-[#f59e0b] text-[#231208] font-bold hover:bg-[#fbbf24] cursor-pointer whitespace-nowrap"
              >
                Reload Buna Bolt
              </button>
              <button
                type="button"
                data-testid="error-boundary-clear-cache-btn"
                onClick={this.handleClearCacheAndReload}
                className="px-4 py-2.5 rounded-xl border border-[#f59e0b]/60 bg-[#231208] text-[#fde68a] font-semibold hover:bg-[#3f2210] cursor-pointer whitespace-nowrap"
              >
                Clear Cache &amp; Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
