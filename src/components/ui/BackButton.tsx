import { useTranslation } from 'react-i18next';

/** Top-right "Back" of the Step 2–4 summary header (same position and style on every step). */
export function BackButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation('common');
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-10 shrink-0 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B2635]"
    >
      {t('back')}
    </button>
  );
}
