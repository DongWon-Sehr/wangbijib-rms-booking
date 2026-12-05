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
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-base text-amber-950">
      <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{t('kstNotice')}</span>
      <span className="font-semibold tabular-nums">
        · {t('currentSeoulTime')} {time}
      </span>
    </p>
  );
}
