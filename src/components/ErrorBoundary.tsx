import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8] dark:bg-[#0F1920] p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#182630] border-2 border-[#DCE2E8] dark:border-[#293B47] border-b-4 rounded-2xl p-6 text-center space-y-4 shadow-lg">
            <h2 className="text-xl font-display font-black text-[#1E293B] dark:text-white">
              Something went wrong
            </h2>
            <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#58CC02] hover:bg-[#4FB802] border-b-4 border-[#46A302] text-white text-sm font-display font-black cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
