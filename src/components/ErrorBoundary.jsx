import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled React Error Caught by ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen canvas-atmospheric text-[#1E293B] flex flex-col items-center justify-center p-6 text-center">
          <div className="glass max-w-md w-full p-8 flex flex-col items-center">
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 mb-4 shadow-sm">
              <AlertTriangle className="w-10 h-10 mx-auto" />
            </div>
            <h2 className="text-xl font-bold text-[#090D16] mb-2">Platform Initialization Notice</h2>
            <p className="text-xs text-[#334155] max-w-md mb-6 leading-relaxed">
              {this.state.error?.message || 'A transient rendering error occurred. Click below to reload.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl btn-indigo text-white text-xs font-bold shadow-md transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Platform</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
