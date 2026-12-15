import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Copy-to-clipboard button: "Copy", then "Copy again" (never reverts); the result is a short toast.
 * shortcut: the toast lives here because this is the only caller; lift it to a provider when a second one appears.
 */
export function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation('common');
  const [copiedOnce, setCopiedOnce] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; at: number } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(id);
  }, [toast]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOnce(true);
      setToast({ ok: true, at: Date.now() });
    } catch {
      setToast({ ok: false, at: Date.now() });
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
      >
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        {/* Both labels share one grid cell, hidden, so the width is the longer one in every locale and the code never shifts. */}
        <span className="grid text-center">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1">{t('copy')}</span>
          <span aria-hidden="true" className="invisible col-start-1 row-start-1">{t('copyAgain')}</span>
          <span className="col-start-1 row-start-1">{copiedOnce ? t('copyAgain') : t('copy')}</span>
        </span>
      </button>
      {/* Top-center so it never collides with the bottom selection bar; the live region stays mounted to announce. */}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
        {toast && (
          <div
            key={toast.at}
            data-testid="toast"
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg ${toast.ok ? 'bg-stone-900' : 'bg-red-600'}`}
          >
            {toast.ok ? t('copiedToast') : t('copyFailed')}
          </div>
        )}
      </div>
    </>
  );
}
