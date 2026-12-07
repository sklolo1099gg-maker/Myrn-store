import React from 'react';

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
      message: error.message || 'حدث خطأ غير متوقع في التطبيق.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'حدث خطأ أثناء تنفيذ العملية. يرجى إعادة تحميل الصفحة.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          if (String(parsed.error).includes('insufficient permissions')) {
            friendly =
              'صلاحيات الوصول غير كافية لهذه العملية. تأكد من تسجيل الدخول بحساب مالك المتجر.';
          } else {
            friendly = String(parsed.error);
          }
        }
      } catch {
        if (this.state.message) {
          friendly = this.state.message;
        }
      }

      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#09090B] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-[#121217] border border-zinc-800 rounded-xl p-8 text-center">
            <h2 className="text-xl font-bold text-white mb-3">
              تعذر إكمال الإجراء
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed mb-6">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-violet-600 text-white text-sm font-medium rounded-lg hover:bg-violet-500 transition-colors cursor-pointer"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
