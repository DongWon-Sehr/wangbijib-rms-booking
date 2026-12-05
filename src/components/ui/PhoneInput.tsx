import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { COUNTRY_DIAL_CODES } from '../../utils/phone';
import { Combobox, type ComboboxOption } from './Combobox';

interface PhoneInputProps {
  id: string;
  dialCode: string;
  localPhone: string;
  onChangeDialCode: (dial: string) => void;
  onChangeLocalPhone: (phone: string) => void;
  required?: boolean;
  placeholder?: string;
}

export function PhoneInput({
  id,
  dialCode,
  localPhone,
  onChangeDialCode,
  onChangeLocalPhone,
  required,
  placeholder = '4155550199',
}: PhoneInputProps) {
  const { t, i18n } = useTranslation();
  const isKo = i18n.language.startsWith('ko');

  const options = useMemo<ComboboxOption[]>(
    () =>
      COUNTRY_DIAL_CODES.map((c) => ({
        value: c.dial,
        label: c.dial,
        keywords: [c.dial.slice(1), c.iso, c.nameEn, c.nameKo],
        content: (
          <span className="flex w-full items-center justify-between gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-2">
              <span className="text-sm">{c.flag}</span>
              <span className="truncate">{isKo ? c.nameKo : c.nameEn}</span>
            </span>
            <span className="shrink-0 font-mono font-semibold text-stone-500">{c.dial}</span>
          </span>
        ),
      })),
    [isKo],
  );
  const matchedFlag = COUNTRY_DIAL_CODES.find((c) => c.dial === dialCode)?.flag ?? '🌐';

  return (
    <div className="flex gap-2">
      <Combobox
        searchable
        label={t('common:dialCodeLabel')}
        testId="dial-code-input"
        inputMode="tel"
        placeholder="+1"
        options={options}
        value={dialCode}
        onSelect={onChangeDialCode}
        // A typed code is accepted as-is even when it is not in the list.
        onQueryChange={(q) => {
          const digits = q.replace(/[^\d]/g, '');
          if (digits) onChangeDialCode(`+${digits}`);
        }}
        leading={<span className="text-base">{matchedFlag}</span>}
        emptyText={
          <>
            {t('common:useTypedDialCode')} <span className="font-mono font-bold text-stone-800">{dialCode}</span>
          </>
        }
        className="w-36 shrink-0"
        fieldClassName="h-11 rounded-xl border border-stone-200 bg-white pr-9 pl-9 font-mono text-xs font-semibold text-stone-800 focus:border-[#8B2635] focus-visible:ring-2 focus-visible:ring-[#8B2635]/30"
        listClassName="w-72"
      />

      <input
        id={id}
        type="tel"
        translate="no"
        required={required}
        placeholder={placeholder}
        value={localPhone}
        onChange={(e) => onChangeLocalPhone(e.target.value)}
        className="h-11 w-full rounded-xl border border-stone-200 px-3 text-sm outline-none focus:border-[#8B2635] focus-visible:ring-2 focus-visible:ring-[#8B2635]/30"
      />
    </div>
  );
}
