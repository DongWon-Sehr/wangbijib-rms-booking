import { CalendarPlus, CheckCircle2, CreditCard, ExternalLink, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { BookingHelpNote } from '../../components/layout/BookingHelpNote';
import { CopyButton } from '../../components/ui/CopyButton';
import { OFFICIAL_SITE_URL } from '../../config/env';
import { downloadReservationIcs } from '../../utils/ics';
import { formatDateLabel, formatKstDateTime, formatTime12 } from '../../utils/kst';

export interface ConfirmedSummary {
  reservationCode: string;
  branchName: string;
  address: string;
  googleMapLink: string | null;
  reservedDate: string;
  slotTime: string;
  pax: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  notes: string | null;
  /** Set for 9+ group reservations after the deposit hold is authorized. */
  depositAmountUsd?: number;
  /** Set when the card was only saved: the hold is placed at this time (ISO), nothing is held yet. */
  depositHoldAt?: string | null;
  /** Opens the manage page (`/r/:token`, same as the email link); absent in older stored summaries. */
  manageToken?: string | null;
}

const CONFIRMED_KEY = 'wbj_confirmed_summary';

export function saveConfirmedSummary(summary: ConfirmedSummary): void {
  try {
    sessionStorage.setItem(CONFIRMED_KEY, JSON.stringify(summary));
  } catch {
    // Ignore
  }
}

function loadConfirmedSummary(code: string | undefined): ConfirmedSummary | null {
  if (!code) return null;
  try {
    const raw = sessionStorage.getItem(CONFIRMED_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConfirmedSummary;
    return parsed.reservationCode === code ? parsed : null;
  } catch {
    return null;
  }
}

export function Step5Confirmed() {
  const { code } = useParams();
  const { t, i18n } = useTranslation(['booking', 'common']);
  const days = t('common:days', { returnObjects: true }) as string[];
  const summary = loadConfirmedSummary(code);

  if (!summary) {
    return (
      <main className="mx-auto max-w-xl space-y-6 px-4 py-10">
        <div className="space-y-4 rounded-2xl border border-[#E7E2DA] bg-white p-6 text-center shadow-xs">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h1 className="text-xl font-bold text-stone-900">{t('booking:confirmedHeading')}</h1>
          {code && (
            <p className="font-mono text-lg font-bold tracking-wider text-[#8B2635]">{code}</p>
          )}
          <p className="text-sm text-stone-600">{t('booking:directConfirmedNotice')}</p>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
            <Link
              to="/manage/find"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#8B2635] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#711E2A]"
            >
              <Search className="h-4 w-4" />
              {t('booking:viewMyReservation')}
            </Link>
            <a
              href={OFFICIAL_SITE_URL}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              {t('booking:backToOfficial')}
            </a>
          </div>
        </div>
        <BookingHelpNote />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-xs">
        <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
        <h1 className="mt-3 text-2xl font-bold text-stone-900">{t('booking:confirmedHeading')}</h1>

        <div className="mt-4 inline-flex items-center gap-3 rounded-xl border border-[#8B2635]/20 bg-[#FAF8F5] px-4 py-2.5">
          <div className="text-left">
            <div className="text-[11px] font-medium text-stone-500">
              {t('booking:reservationCodeLabel')}
            </div>
            <div
              data-testid="confirmed-code"
              translate="no"
              className="font-mono text-xl font-bold tracking-wider text-[#8B2635]"
            >
              {summary.reservationCode}
            </div>
          </div>
          <CopyButton text={summary.reservationCode} />
        </div>

        <p className="mt-3 text-xs leading-relaxed text-stone-600">{t('booking:keepCodeNotice')}</p>
      </div>

      <div className="space-y-3 rounded-2xl border border-[#E7E2DA] bg-white p-5 text-sm">
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:step1Title')}</span>
          <span className="text-right font-semibold text-stone-900" translate="no">
            {summary.branchName}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:dateLabel')}</span>
          <span className="font-semibold text-stone-900">
            {formatDateLabel(summary.reservedDate, i18n.language)} · {formatTime12(summary.slotTime)}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:guestsLabel')}</span>
          <span className="font-semibold text-stone-900">{summary.pax}</span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:guestNameLabel')}</span>
          <span className="font-semibold text-stone-900">{summary.guestName}</span>
        </div>
        <div className="flex justify-between gap-4 border-b border-stone-100 pb-2.5">
          <span className="text-stone-500">{t('booking:guestEmailLabel')}</span>
          <span className="font-semibold text-stone-900">{summary.guestEmail}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-stone-500">{t('booking:guestPhoneLabel')}</span>
          <span className="font-semibold text-stone-900">{summary.guestPhone}</span>
        </div>
        {summary.googleMapLink && (
          <div className="pt-2">
            <a
              href={summary.googleMapLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B2635] underline"
            >
              {t('booking:viewOnMaps')}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>

      {summary.depositAmountUsd ? (
        <div
          data-testid="confirmed-deposit-card"
          className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs leading-relaxed text-amber-950"
        >
          <p className="flex items-center gap-2 text-sm font-bold">
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            {summary.depositHoldAt
              ? t('booking:cardSavedTitle', { amount: summary.depositAmountUsd, date: formatKstDateTime(summary.depositHoldAt, i18n.language) })
              : t('booking:depositActiveTitle', { amount: summary.depositAmountUsd })}
          </p>
          <p>{summary.depositHoldAt ? t('booking:cardSavedBody') : t('booking:depositActiveBody')}</p>
        </div>
      ) : null}

      <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs leading-relaxed text-stone-600">
        {t('booking:emailSentNotice', { email: summary.guestEmail })}
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={() => downloadReservationIcs(summary)}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
        >
          <CalendarPlus className="h-4 w-4" />
          {t('booking:addToCalendar')}
        </button>
        <Link
          to={summary.manageToken ? `/r/${summary.manageToken}` : '/manage/find'}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#8B2635] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#711E2A]"
        >
          <Search className="h-4 w-4" />
          {t('booking:viewMyReservation')}
        </Link>
      </div>

      <div className="text-center">
        <a
          href={OFFICIAL_SITE_URL}
          className="text-xs font-medium text-stone-500 underline underline-offset-2 hover:text-stone-800"
        >
          {t('booking:backToOfficial')}
        </a>
      </div>

      <BookingHelpNote />
    </main>
  );
}
