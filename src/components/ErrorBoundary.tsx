import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen bg-[#051a12] text-white flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="max-w-md w-full bg-black/70 border-2 border-[#ffd700] rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
            <h2 className="text-lg font-black text-[#ffd700]">ایپ میں عارضی خرابی آ گئی</h2>
            <p className="text-xs text-gray-300 leading-relaxed">
              براہ کرم نیچے بٹن دبا کر ایپ کو دوبارہ لوڈ کریں۔ آپ کا محفوظ ڈیٹا بالکل محفوظ ہے۔
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#ffd700] text-black font-black text-xs rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>دوبارہ لوڈ کریں</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
