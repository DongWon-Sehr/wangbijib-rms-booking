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
  invalid?: boolean;
  describedBy?: string;
}

export function PhoneInput({
  id,
  dialCode,
  localPhone,
  onChangeDialCode,
  onChangeLocalPhone,
  required,
  placeholder = '4155550199',
  invalid,
  describedBy,
}: PhoneInputProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  const options = useMemo<ComboboxOption[]>(() => {
    // Country names in the UI language (ja/zh too); en/ko keep the precomputed names.
    const regionNames =
      lang !== 'en' && lang !== 'ko' && typeof Intl.DisplayNames !== 'undefined'
        ? new Intl.DisplayNames([lang, 'en'], { type: 'region' })
        : null;
    return COUNTRY_DIAL_CODES.map((c) => {
      const name = regionNames?.of(c.iso) ?? (lang === 'ko' ? c.nameKo : c.nameEn);
      return {
        value: c.dial,
        label: c.dial,
        keywords: [c.dial.slice(1), c.iso, c.nameEn, c.nameKo, name],
        content: (
          <span className="flex w-full items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="text-sm">{c.flag}</span>
              <span className="truncate">{name}</span>
            </span>
            <span className="shrink-0 font-mono font-semibold text-stone-700">{c.dial}</span>
          </span>
        ),
      };
    });
  }, [lang]);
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
        fieldClassName="wbj-field h-12 rounded-xl border border-stone-300 bg-white pr-9 pl-9 font-mono text-base font-semibold text-stone-900"
        listClassName="w-72"
      />

      <input
        id={id}
        type="tel"
        translate="no"
        required={required}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={localPhone}
        onChange={(e) => onChangeLocalPhone(e.target.value)}
        className="wbj-field h-12 w-full rounded-xl border border-stone-300 px-3 text-base"
      />
    </div>
  );
}
