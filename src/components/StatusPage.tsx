import { RefreshCw, SearchX, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import i18n from '../i18n';

export type StatusKind = 'notFound' | 'error' | 'update';

const VISUAL: Record<StatusKind, { code?: string; icon: ReactNode; ring: string }> = {
  notFound: { code: '404', icon: <SearchX className="h-6 w-6" aria-hidden="true" />, ring: 'bg-stone-100 text-stone-500' },
  error: { code: '500', icon: <TriangleAlert className="h-6 w-6" aria-hidden="true" />, ring: 'bg-rose-50 text-rose-600' },
  update: { icon: <RefreshCw className="h-6 w-6" aria-hidden="true" />, ring: 'bg-amber-50 text-amber-600' },
};

// i18n.t (not the hook): the error boundary renders this outside React context updates.
const defaultText = (kind: StatusKind) =>
  kind === 'notFound'
    ? { title: i18n.t('common:notFoundTitle'), body: i18n.t('common:notFoundBody') }
    : kind === 'update'
      ? { title: i18n.t('common:updateTitle'), body: i18n.t('common:updateBody') }
      : { title: i18n.t('common:unexpectedErrorTitle'), body: i18n.t('common:unexpectedErrorBody') };

export const primaryBtn =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#8B2635] px-5 text-sm font-semibold text-white hover:bg-[#711E2A] disabled:bg-stone-300';
export const secondaryBtn =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 bg-white px-5 text-sm font-semibold text-stone-700 hover:bg-stone-50';

/** Shared 404 / error / new-version screen (same look as the admin console's). Never shows raw error text. */
export function StatusPage({ kind, title, body, actions }: { kind: StatusKind; title?: string; body?: ReactNode; actions?: ReactNode }) {
  const v = VISUAL[kind];
  const text = defaultText(kind);
  return (
    <section data-testid="status-page" data-kind={kind} role={kind === 'notFound' ? undefined : 'alert'} className="flex justify-center px-4 py-14">
      <div className="w-full max-w-md rounded-3xl border border-[#E7E2DA] bg-white px-8 py-10 text-center shadow-sm">
        <div className="flex items-center justify-center gap-3">
          <span className={`inline-flex h-12 w-12 items-center justify-center rounded-full ${v.ring}`}>{v.icon}</span>
          {v.code && <span className="font-mono text-4xl font-bold tracking-tight text-[#8B2635]/25">{v.code}</span>}
        </div>
        <h1 className="mt-5 text-lg font-bold text-stone-900">{title ?? text.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">{body ?? text.body}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">{actions}</div>
      </div>
    </section>
  );
}
