import { ChevronDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { COUNTRY_DIAL_CODES } from '../../utils/phone';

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
  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [search, setSearch] = useState(dialCode);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isTyping) setSearch(dialCode);
  }, [dialCode, isTyping]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setIsTyping(false);
        const digits = search.replace(/[^\d]/g, '');
        const normalized = digits ? `+${digits}` : dialCode;
        setSearch(normalized);
        if (normalized !== dialCode) onChangeDialCode(normalized);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [search, dialCode, onChangeDialCode]);

  const matchedFlag = useMemo(
    () => COUNTRY_DIAL_CODES.find((c) => c.dial === dialCode)?.flag ?? '🌐',
    [dialCode],
  );

  const filtered = useMemo(() => {
    if (!isTyping) return COUNTRY_DIAL_CODES;
    const q = search.trim().toLowerCase();
    if (!q || q === '+') return COUNTRY_DIAL_CODES;
    const qDigits = q.replace(/^\+/, '');
    return COUNTRY_DIAL_CODES.filter(
      (c) =>
        c.dial.includes(q) ||
        (qDigits.length > 0 && c.dial.slice(1).includes(qDigits)) ||
        c.iso.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.nameKo.toLowerCase().includes(q),
    );
  }, [search, isTyping]);

  const handleDialInput = (val: string) => {
    setIsTyping(true);
    setSearch(val);
    setOpen(true);
    const digits = val.replace(/[^\d]/g, '');
    if (digits) {
      onChangeDialCode(`+${digits}`);
    }
  };

  return (
    <div ref={containerRef} className="relative flex gap-2">
      <div className="relative w-36 shrink-0">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-base"
        >
          {matchedFlag}
        </span>
        <input
          type="text"
          inputMode="tel"
          aria-label={t('common:dialCodeLabel')}
          translate="no"
          data-testid="dial-code-input"
          value={search}
          placeholder="+1"
          onFocus={() => setOpen(true)}
          onChange={(e) => handleDialInput(e.target.value)}
          className="h-11 w-full rounded-xl border border-stone-200 bg-white pr-8 pl-9 font-mono text-xs font-semibold text-stone-800 outline-none focus:border-[#8B2635]"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('common:toggleDialCodes')}
          data-testid="dial-code-toggle"
          onClick={() => setOpen((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-stone-400 hover:text-stone-700"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>

        {open && (
          <ul
            role="listbox"
            data-testid="dial-code-listbox"
            className="absolute left-0 z-40 mt-1 max-h-60 w-72 overflow-y-auto rounded-xl border border-[#E7E2DA] bg-white py-1 shadow-lg"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-xs text-stone-500">
                {t('common:useTypedDialCode')} <span className="font-mono font-bold text-stone-800">{dialCode}</span>
              </li>
            ) : (
              filtered.map((c) => (
                <li key={c.iso}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={dialCode === c.dial}
                    onClick={() => {
                      onChangeDialCode(c.dial);
                      setSearch(c.dial);
                      setIsTyping(false);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#FAF8F5] ${
                      dialCode === c.dial ? 'font-bold text-[#8B2635]' : 'text-stone-700'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-sm">{c.flag}</span>
                      <span className="truncate">{isKo ? c.nameKo : c.nameEn}</span>
                    </span>
                    <span className="shrink-0 font-mono font-semibold text-stone-500">{c.dial}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      <input
        id={id}
        type="tel"
        translate="no"
        required={required}
        placeholder={placeholder}
        value={localPhone}
        onChange={(e) => onChangeLocalPhone(e.target.value)}
        className="h-11 w-full rounded-xl border border-stone-200 px-3 text-sm outline-none focus:border-[#8B2635]"
      />
    </div>
  );
}
