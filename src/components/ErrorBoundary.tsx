import { RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import i18n from '../i18n';
import { primaryBtn, secondaryBtn, StatusPage } from './StatusPage';

interface Props {
  children: ReactNode;
  /** A local fallback (e.g. the Step 4 payment area) instead of the full-page one; `retry` re-mounts the children. */
  fallback?: (retry: () => void) => ReactNode;
}
interface State {
  error: unknown;
}

// A deploy replaces hashed chunks: a tab opened before it can fail to load an old file.
export const isChunkLoadError = (e: unknown) =>
  e instanceof Error && /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(e.message);

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(() => this.setState({ error: null }));
    return (
      <StatusPage
        kind={isChunkLoadError(this.state.error) ? 'update' : 'error'}
        actions={
          <>
            <button type="button" onClick={() => window.location.reload()} className={primaryBtn}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {i18n.t('common:reload')}
            </button>
            <a href="/" className={secondaryBtn}>
              {i18n.t('common:goHome')}
            </a>
          </>
        }
      />
    );
  }
}
