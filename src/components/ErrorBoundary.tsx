import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ALFINIX AI runtime boundary caught:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F6FB] dark:bg-[#101522] text-slate-900 dark:text-[#F5F7FF] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#151B2B] border border-slate-200 dark:border-[#8BA8E0]/15 p-6 space-y-4 shadow-lg">
            <h1 className="font-display text-xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-slate-600 dark:text-[#A6AEC0] leading-relaxed">
              ALFINIX AI encountered an unexpected issue while rendering this view. Reloading the workspace usually resolves it.
            </p>
            {this.state.errorMessage && (
              <pre className="text-xs font-mono text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/20 rounded-xl p-3 overflow-x-auto max-h-32">
                {this.state.errorMessage.slice(0, 320)}
              </pre>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="alfinix-send-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white font-medium text-sm transition-all"
            >
              <RefreshCw className="w-4 h-4" />
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
