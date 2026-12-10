import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `Database access issue (${parsed.operationType || 'operation'}): ${parsed.error}`;
        }
      } catch {
        // Not JSON
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0A0A0C] p-6">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-[#FF3B30] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#111113] dark:text-[#F4F4F6]">
              Something interrupted VYBEX
            </h2>
            <p className="text-sm text-[#6B6B76] dark:text-[#9494A0] break-words">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload VYBEX
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
