import { Clock, Info } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatKstClock } from '../../utils/kst';

/** Every time on the site is Seoul time; shown on all pages (LocaleBar) instead of a suffix after each time. */
export function LiveKstClock({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation('common');
  const lang = i18n.language;
  const [time, setTime] = useState(() => formatKstClock(new Date(), lang));

  // Check every second; React re-renders only when the minute (the string) actually changes.
  useEffect(() => {
    const tick = () => setTime(formatKstClock(new Date(), lang));
    tick();
    const id = setInterval(tick, 1_000);
    return () => clearInterval(id);
  }, [lang]);

  return (
    <p
      data-testid="timezone-notice"
      className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-lg text-center sm:justify-start sm:text-left bg-amber-50 px-3 py-2 font-medium text-amber-950 ${className}`}
    >
      <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t('kstNotice')}</span>
      {/* Current Seoul time as a chip with a visible "Current time" label. */}
      <span
        data-testid="seoul-now"
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 font-semibold tabular-nums text-amber-950 ring-1 ring-amber-200"
      >
        <Clock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
        <span className="font-medium text-amber-800">{t('currentSeoulTime')}</span>
        <time>{time}</time>
      </span>
    </p>
  );
}
