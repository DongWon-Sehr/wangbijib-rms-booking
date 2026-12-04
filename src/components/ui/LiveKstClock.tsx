import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatKstClock } from '../../utils/kst';

export function LiveKstClock() {
  const { t } = useTranslation('common');
  const [time, setTime] = useState(() => formatKstClock());

  useEffect(() => {
    const id = setInterval(() => setTime(formatKstClock()), 15_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
      <span>{t('kstNotice')}</span>
      <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        {t('currentSeoulTime')}: {time} KST
      </span>
    </div>
  );
}
