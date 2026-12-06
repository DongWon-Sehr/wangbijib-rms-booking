import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatKstClock } from '../../utils/kst';

/** Every time on the site is Seoul time; shown on all pages (LocaleBar) instead of a suffix after each time. */
export function LiveKstClock({ className = '' }: { className?: string }) {
  const { t } = useTranslation('common');
  const [time, setTime] = useState(() => formatKstClock());

  useEffect(() => {
    const id = setInterval(() => setTime(formatKstClock()), 15_000);
    return () => clearInterval(id);
  }, []);

  return (
    <p
      data-testid="timezone-notice"
      className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg bg-amber-50 px-3 py-2 font-medium text-amber-950 ${className}`}
    >
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t('kstNotice')}</span>
      <span className="font-semibold tabular-nums">
        · {t('currentSeoulTime')} {time}
      </span>
    </p>
  );
}
