import React from 'react';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  section?: string;
  fallbackTitle?: string;
  fallbackTitleEn?: string;
  fallbackDescription?: string;
  fallbackDescriptionEn?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  requestId: string | null;
}

export function reportClientError(payload: {
  source: string;
  name?: string;
  message: string;
  stack?: string;
  componentStack?: string;
  route?: string;
}): Promise<string | null> {
  try {
    const body = JSON.stringify({
      source: payload.source,
      name: payload.name || 'ClientError',
      message: payload.message || 'Unknown client error',
      stack: payload.stack,
      componentStack: payload.componentStack,
      route: payload.route || (typeof window !== 'undefined' ? window.location.pathname : '/'),
    });
    return fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    })
      .then((res) => res.json().catch(() => null))
      .then((data) => (typeof data?.requestId === 'string' ? data.requestId : null))
      .catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  declare state: ErrorBoundaryState;
  declare setState: (
    updater:
      | Partial<ErrorBoundaryState>
      | ((prevState: Readonly<ErrorBoundaryState>) => Partial<ErrorBoundaryState> | null)
      | null
  ) => void;
  private mounted = true;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      requestId: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'خطای غیرمنتظره در نمایش بخش',
    };
  }

  componentWillUnmount(): void {
    this.mounted = false;
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    const source = this.props.section || 'ErrorBoundary';
    void reportClientError({
      source,
      name: error?.name || 'RenderError',
      message: error?.message || 'Unknown render error',
      stack: error?.stack,
      componentStack: errorInfo?.componentStack || undefined,
      route: typeof window !== 'undefined' ? window.location.pathname : '/',
    }).then((requestId) => {
      if (this.mounted && requestId) {
        this.setState({ requestId });
      }
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '', requestId: null });
    this.props.onReset?.();
  };

  private handleGoHome = (): void => {
    if (typeof window !== 'undefined') {
      window.location.assign('/dotkala');
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEn =
      typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const title = isEn
      ? this.props.fallbackTitleEn || 'Something went wrong in this section'
      : this.props.fallbackTitle || 'در نمایش این بخش مشکلی پیش آمد';
    const description = isEn
      ? this.props.fallbackDescriptionEn ||
        'This error was logged automatically. Please retry or return to the storefront.'
      : this.props.fallbackDescription ||
        'این خطا به‌صورت خودکار ثبت شد. می‌توانید دوباره تلاش کنید یا به صفحه اصلی فروشگاه برگردید.';

    return (
      <div
        dir={isEn ? 'ltr' : 'rtl'}
        role="alert"
        className="flex min-h-[320px] w-full items-center justify-center bg-[#f7f6f2] px-4 py-10 text-[#25332d]"
      >
        <div className="w-full max-w-md rounded-2xl border border-[#e3dfd4] bg-white p-6 shadow-sm">
          <div className="mb-3 text-base font-bold text-[#25332d]">{title}</div>
          <p className="mb-4 text-sm leading-6 text-[#5f6e65]">{description}</p>
          {this.state.requestId && (
            <div className="mb-4 rounded-xl border border-[#e8e4da] bg-[#f7f6f2] px-3 py-2 text-xs text-[#43554b]">
              <span>{isEn ? 'Reference ID: ' : 'کد پیگیری: '}</span>
              <code dir="ltr" className="font-mono font-semibold text-[#25332d]">
                {this.state.requestId}
              </code>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReset}
              className="cursor-pointer rounded-xl bg-[#304b3d] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#243b2f]"
            >
              {isEn ? 'Try Again' : 'تلاش مجدد'}
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="cursor-pointer rounded-xl border border-[#d6d1c4] bg-white px-4 py-2.5 text-xs font-semibold text-[#25332d] transition-colors hover:bg-[#f7f6f2]"
            >
              {isEn ? 'Back to Storefront' : 'بازگشت به صفحه اصلی'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
