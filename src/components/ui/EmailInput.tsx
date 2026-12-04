import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EMAIL_DROPDOWN_DOMAINS } from '../../utils/emailTypo';

const CUSTOM = '__custom__';

interface EmailInputProps {
  id: string;
  value: string;
  onChange: (fullEmail: string) => void;
  required?: boolean;
}

function splitEmail(full: string): { local: string; domain: string } {
  const at = full.indexOf('@');
  if (at === -1) return { local: full, domain: '' };
  return { local: full.slice(0, at), domain: full.slice(at + 1).toLowerCase() };
}

export function EmailInput({ id, value, onChange, required }: EmailInputProps) {
  const { i18n } = useTranslation();
  const isKo = i18n.language.startsWith('ko');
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

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <input
          id={id}
          type="text"
          inputMode="email"
          autoComplete="email"
          required={required}
          placeholder="jane.doe"
          value={localPart}
          onChange={(e) => handleLocalChange(e.target.value)}
          className="h-11 min-w-0 w-full rounded-xl border border-stone-200 px-3 text-sm outline-none focus:border-[#8B2635]"
        />
        <span className="font-mono text-sm font-bold text-stone-400">@</span>
        <div className="relative min-w-0">
          <select
            aria-label="Email domain"
            data-testid="email-domain-select"
            required={required}
            value={selectedDomain}
            onChange={(e) => {
              const next = e.target.value;
              setSelectedDomain(next);
              if (next !== CUSTOM) {
                setCustomDomain('');
                emit(localPart, next, '');
              } else {
                emit(localPart, CUSTOM, customDomain);
              }
            }}
            className="h-11 w-full appearance-none rounded-xl border border-stone-200 bg-white pr-9 pl-3 text-sm font-medium text-stone-800 outline-none focus:border-[#8B2635]"
          >
            <option value="" disabled>
              {isKo ? '도메인 선택' : 'Select domain'}
            </option>
            {EMAIL_DROPDOWN_DOMAINS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value={CUSTOM}>{isKo ? '직접 입력' : 'Custom domain'}</option>
          </select>
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-stone-400"
          />
        </div>
      </div>

      {selectedDomain === CUSTOM && (
        <input
          type="text"
          inputMode="url"
          required={required}
          data-testid="email-custom-domain"
          placeholder={isKo ? '도메인 직접 입력 (예: company.com)' : 'Enter domain (e.g. company.com)'}
          value={customDomain}
          onChange={(e) => {
            const next = e.target.value.replace(/^@/, '');
            setCustomDomain(next);
            emit(localPart, CUSTOM, next);
          }}
          className="h-11 w-full rounded-xl border border-stone-200 px-3 text-sm outline-none focus:border-[#8B2635]"
        />
      )}
    </div>
  );
}
