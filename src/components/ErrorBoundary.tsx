import { Component, type ErrorInfo, type ReactNode } from 'react';
import i18n from '../i18n';

interface Props {
  children: ReactNode;
}
interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="mx-auto my-12 max-w-md rounded-2xl border border-[#E7E2DA] bg-white p-6 text-center shadow-sm">
        <h2 className="text-lg font-semibold text-stone-900">
          {i18n.t('common:unexpectedErrorTitle')}
        </h2>
        <p className="mt-2 text-sm text-stone-600">{i18n.t('common:unexpectedErrorBody')}</p>
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-lg bg-[#8B2635] px-4 py-2 text-sm font-medium text-white hover:bg-[#711E2A]"
          >
            {i18n.t('common:reload')}
          </button>
          <a
            href="/"
            className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            {i18n.t('common:goHome')}
          </a>
        </div>
      </div>
    );
  }
}
