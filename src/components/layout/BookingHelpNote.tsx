import { Trans } from 'react-i18next';
import { CONTACT_EMAIL } from '../../utils/policy';

/** Bottom-of-page contact line shown on every booking step, Step 5 included (booking-spec.md 1.2). */
export function BookingHelpNote() {
  return (
    <p data-testid="booking-help-note" className="rounded-xl border border-[#E7E2DA] bg-white p-4 text-center text-base leading-relaxed text-stone-800">
      <Trans
        i18nKey="booking:helpContactNotice"
        components={{ mail: <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-[#8B2635] underline" translate="no" /> }}
      />
    </p>
  );
}
