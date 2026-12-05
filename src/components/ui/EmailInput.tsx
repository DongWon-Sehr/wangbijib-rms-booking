import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EMAIL_DROPDOWN_DOMAINS } from '../../utils/emailTypo';
import { Combobox } from './Combobox';

const CUSTOM = '__custom__';
const DOMAIN_OPTIONS = EMAIL_DROPDOWN_DOMAINS.map((d) => ({ value: d, label: d }));

interface EmailInputProps {
  id: string;
  value: string;
  onChange: (fullEmail: string) => void;
  required?: boolean;
  /** Marks every part of the field invalid (aria-invalid + red style). */
  invalid?: boolean;
  describedBy?: string;
}

function splitEmail(full: string): { local: string; domain: string } {
  const at = full.indexOf('@');
  if (at === -1) return { local: full, domain: '' };
  return { local: full.slice(0, at), domain: full.slice(at + 1).toLowerCase() };
}

/** Focus without the browser's jump-scroll, then bring the field into view only if it is off-screen. */
export function focusField(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
}

export function EmailInput({ id, value, onChange, required, invalid, describedBy }: EmailInputProps) {
  const { t } = useTranslation();
  const wrapRef = useRef<HTMLDivElement>(null);
  const customRef = useRef<HTMLInputElement>(null);
  const focusCustomRef = useRef(false);
  const [localPart, setLocalPart] = useState(() => splitEmail(value).local);
  const [selectedDomain, setSelectedDomain] = useState<string>(() => {
    const d = splitEmail(value).domain;
    if (!d) return '';
    return (EMAIL_DROPDOWN_DOMAINS as readonly string[]).includes(d) ? d : CUSTOM;
  });
  const [customDomain, setCustomDomain] = useState(() => {
    const d = splitEmail(value).domain;
    return d && !(EMAIL_DROPDOWN_DOMAINS as readonly string[]).includes(d) ? d : '';
  });

  // Sync external updates (e.g. clicking one-click typo suggestion)
  useEffect(() => {
    const { local, domain } = splitEmail(value);
    const currentCombined =
      selectedDomain === CUSTOM
        ? customDomain
          ? `${localPart}@${customDomain}`
          : localPart
        : selectedDomain
          ? `${localPart}@${selectedDomain}`
          : localPart;
    if (value !== currentCombined) {
      setLocalPart(local);
      if (!domain) {
        setSelectedDomain('');
        setCustomDomain('');
      } else if ((EMAIL_DROPDOWN_DOMAINS as readonly string[]).includes(domain)) {
        setSelectedDomain(domain);
        setCustomDomain('');
      } else {
        setSelectedDomain(CUSTOM);
        setCustomDomain(domain);
      }
    }
  }, [value, localPart, selectedDomain, customDomain]);

  // Focus the custom field only after the user picks "Custom" (not when a pasted/suggested address restores it).
  useEffect(() => {
    if (selectedDomain === CUSTOM && focusCustomRef.current) {
      focusCustomRef.current = false;
      focusField(customRef.current);
    }
  }, [selectedDomain]);

  const emit = (nextLocal: string, nextSelect: string, nextCustom: string) => {
    const cleanLocal = nextLocal.trim();
    const dom = (nextSelect === CUSTOM ? nextCustom : nextSelect).trim().toLowerCase();
    onChange(dom ? `${cleanLocal}@${dom}` : cleanLocal);
  };

  const handleLocalChange = (raw: string) => {
    // Auto-split when user pastes or autofills a full email address (e.g. jane@gmail.com)
    if (raw.includes('@')) {
      const { local, domain } = splitEmail(raw);
      setLocalPart(local);
      if ((EMAIL_DROPDOWN_DOMAINS as readonly string[]).includes(domain)) {
        setSelectedDomain(domain);
        setCustomDomain('');
        emit(local, domain, '');
      } else {
        setSelectedDomain(CUSTOM);
        setCustomDomain(domain);
        emit(local, CUSTOM, domain);
      }
      return;
    }
    setLocalPart(raw);
    emit(raw, selectedDomain, customDomain);
  };

  // The next text field after this component in its form (Step 3: the phone dial code).
  const focusNextField = () => {
    const wrap = wrapRef.current;
    const fields = wrap?.closest('form')?.querySelectorAll<HTMLElement>(
      'input:not([type=hidden]):not([type=checkbox]):not([disabled]), textarea',
    );
    focusField(
      Array.from(fields ?? []).find(
        (el) => !wrap!.contains(el) && wrap!.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    );
  };

  const chooseDomain = (next: string) => {
    setSelectedDomain(next);
    if (next === CUSTOM) {
      focusCustomRef.current = true;
      emit(localPart, CUSTOM, customDomain);
      return;
    }
    setCustomDomain('');
    emit(localPart, next, '');
    focusNextField();
  };

  return (
    <div ref={wrapRef} className="space-y-2">
      <div className="grid grid-cols-[1fr_auto_1.25fr] items-center gap-2">
        <input
          id={id}
          type="text"
          inputMode="email"
          autoComplete="email"
          required={required}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          placeholder="jane.doe"
          value={localPart}
          onChange={(e) => handleLocalChange(e.target.value)}
          className="wbj-field h-12 min-w-0 w-full rounded-xl border border-stone-300 px-3 text-base"
        />
        <span className="font-mono text-base font-bold text-stone-600">@</span>
        <Combobox
          searchable
          label={t('common:emailDomainLabel')}
          testId="email-domain-select"
          inputMode="email"
          required={required}
          invalid={invalid}
          placeholder={t('common:selectDomain')}
          options={DOMAIN_OPTIONS}
          pinnedOption={{ value: CUSTOM, label: t('common:customDomain') }}
          value={selectedDomain}
          onSelect={chooseDomain}
          className="min-w-0"
          listClassName="right-0 w-56 max-w-[calc(100vw-2rem)]"
        />
      </div>

      {selectedDomain === CUSTOM && (
        <input
          ref={customRef}
          type="text"
          inputMode="url"
          required={required}
          aria-invalid={invalid}
          aria-label={t('common:customDomainPlaceholder')}
          data-testid="email-custom-domain"
          placeholder={t('common:customDomainPlaceholder')}
          value={customDomain}
          onChange={(e) => {
            const next = e.target.value.replace(/^@/, '');
            setCustomDomain(next);
            emit(localPart, CUSTOM, next);
          }}
          className="wbj-field h-12 w-full rounded-xl border border-stone-300 px-3 text-base"
        />
      )}
    </div>
  );
}
