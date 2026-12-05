import { ChevronDown } from 'lucide-react';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

export interface ComboboxOption {
  value: string;
  /** Shown in the field when selected; matched by the filter and typeahead. */
  label: string;
  /** Extra search terms for the searchable mode (e.g. country names, ISO code). */
  keywords?: string[];
  /** Custom row content; defaults to the label. */
  content?: ReactNode;
  lang?: string;
}

interface ComboboxProps {
  /** Accessible name of the field. */
  label: string;
  options: ComboboxOption[];
  value: string;
  onSelect: (value: string) => void;
  /** Text input that filters the list (WAI-ARIA editable combobox); otherwise a select-only button. */
  searchable?: boolean;
  /** Always listed last, whatever the filter (e.g. "Custom domain"). */
  pinnedOption?: ComboboxOption;
  /** Searchable mode: every keystroke (lets the caller accept a typed value that is not in the list). */
  onQueryChange?: (query: string) => void;
  placeholder?: string;
  /** Shown when the filter matches nothing (and there is no pinned option). */
  emptyText?: ReactNode;
  /** Icon/flag inside the field, left. */
  leading?: ReactNode;
  testId?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  required?: boolean;
  invalid?: boolean;
  className?: string;
  /** Replaces the default field look entirely. */
  fieldClassName?: string;
  listClassName?: string;
}

const matches = (o: ComboboxOption, q: string) =>
  [o.label, ...(o.keywords ?? [])].some((s) => s.toLowerCase().includes(q));

/**
 * Shared styled dropdown (no native <select>): WAI-ARIA combobox + listbox pattern.
 * Keys: ArrowUp/Down, Home/End, Enter, Esc, Tab, typeahead (select-only mode). Click outside closes.
 */
export function Combobox({
  label,
  options,
  value,
  onSelect,
  searchable = false,
  pinnedOption,
  onQueryChange,
  placeholder,
  emptyText,
  leading,
  testId,
  inputMode,
  required,
  invalid,
  className = '',
  fieldClassName,
  listClassName = '',
}: ComboboxProps) {
  const baseId = useId();
  const listId = `${baseId}-list`;
  const optId = (i: number) => `${baseId}-opt-${i}`;
  const wrapRef = useRef<HTMLDivElement>(null);
  const typeahead = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  // null = not typing: the field shows the selected label.
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);

  const items = useMemo(() => {
    const q = query?.trim().toLowerCase() ?? '';
    const list = searchable && q ? options.filter((o) => matches(o, q)) : options;
    return pinnedOption ? [...list, pinnedOption] : list;
  }, [options, pinnedOption, query, searchable]);

  const selected = options.find((o) => o.value === value) ?? (pinnedOption?.value === value ? pinnedOption : undefined);
  const display = selected?.label ?? value;

  const close = () => {
    setOpen(false);
    setQuery(null);
    setActive(-1);
  };

  const openList = (at?: number) => {
    setOpen(true);
    setActive(at ?? Math.max(0, items.findIndex((o) => o.value === value)));
  };

  const choose = (o: ComboboxOption) => {
    close();
    onSelect(o.value);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  useEffect(() => {
    if (open && active >= 0) document.getElementById(optId(active))?.scrollIntoView?.({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  const onKeyDown = (e: KeyboardEvent) => {
    const last = items.length - 1;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!open) openList();
        else setActive((i) => Math.min(last, i + 1));
        return;
      case 'ArrowUp':
        e.preventDefault();
        if (!open) openList();
        else setActive((i) => Math.max(0, i - 1));
        return;
      case 'Home':
      case 'End':
        if (!open) return;
        e.preventDefault();
        setActive(e.key === 'Home' ? 0 : last);
        return;
      case 'Enter':
      case ' ':
        if (e.key === ' ' && searchable) return; // a space is text in the search field
        if (!open) {
          if (searchable) return; // Enter in a closed text field keeps its form behaviour
          e.preventDefault();
          openList();
          return;
        }
        e.preventDefault();
        if (items[active]) choose(items[active]);
        else close();
        return;
      case 'Escape':
        if (open) {
          e.preventDefault();
          close();
        }
        return;
      case 'Tab':
        if (open) close();
        return;
      default: {
        if (searchable || e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
        // Select-only typeahead: jump to the first option starting with the typed text.
        const now = Date.now();
        const t = typeahead.current;
        t.text = now - t.at > 500 ? e.key.toLowerCase() : t.text + e.key.toLowerCase();
        t.at = now;
        const hit = items.findIndex((o) => o.label.toLowerCase().startsWith(t.text));
        if (hit >= 0) {
          if (!open) setOpen(true);
          setActive(hit);
        }
      }
    }
  };

  const a11y = {
    role: 'combobox',
    'aria-label': label,
    'aria-expanded': open,
    'aria-controls': listId,
    'aria-haspopup': 'listbox' as const,
    'aria-invalid': invalid || undefined,
    'aria-activedescendant': open && active >= 0 ? optId(active) : undefined,
    'data-testid': testId,
    onKeyDown,
  };
  // fieldClassName replaces the whole look (size, border, padding, font) so Tailwind classes never conflict.
  const field = `w-full outline-none ${
    fieldClassName ??
    `wbj-field h-12 rounded-xl border border-stone-300 bg-white pr-9 text-base text-stone-900 ${leading ? 'pl-9' : 'pl-3'}`
  }`;

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      {leading && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center">
          {leading}
        </span>
      )}
      {searchable ? (
        <>
          <input
            {...a11y}
            type="text"
            aria-autocomplete="list"
            autoComplete="off"
            translate="no"
            inputMode={inputMode}
            required={required}
            placeholder={placeholder}
            value={query ?? display}
            onFocus={(e) => e.target.select()}
            onClick={() => (open ? undefined : openList())}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(-1);
              onQueryChange?.(e.target.value);
            }}
            className={field}
          />
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => (open ? close() : openList())}
            className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-stone-400 hover:text-stone-700"
          >
            <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
          </button>
        </>
      ) : (
        <button
          {...a11y}
          type="button"
          onClick={() => (open ? close() : openList())}
          className={`relative flex items-center text-left ${field}`}
        >
          <span className={`truncate ${selected ? '' : 'text-stone-400'}`} lang={selected?.lang}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`pointer-events-none absolute right-2.5 h-4 w-4 text-stone-400 transition ${open ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          data-testid={testId ? `${testId}-listbox` : undefined}
          className={`absolute top-full z-40 mt-1 max-h-64 min-w-full overflow-y-auto overscroll-contain rounded-xl border border-[#E7E2DA] bg-white py-1 shadow-lg ${listClassName}`}
        >
          {items.length === 0 && emptyText && <li className="px-3 py-2.5 text-sm text-stone-700">{emptyText}</li>}
          {items.map((o, i) => {
            const isSel = o.value === value;
            const isPinned = pinnedOption != null && o === pinnedOption;
            return (
              <li
                key={isPinned ? 'pinned' : `${i}-${o.value}`} // dial codes repeat (+1 US/CA)
                id={optId(i)}
                role="option"
                aria-selected={isSel}
                lang={o.lang}
                data-pinned={isPinned || undefined}
                onMouseDown={(e) => e.preventDefault()} // keep focus in the field
                onMouseMove={() => setActive(i)}
                onClick={() => choose(o)}
                className={`flex min-h-11 cursor-pointer items-center px-3 py-2 text-base ${
                  isPinned ? `sticky -bottom-1 ${i === active ? '' : 'bg-white'} ${i > 0 ? 'border-t border-stone-100' : ''}` : ''
                } ${i === active ? 'bg-[#FAF8F5]' : ''} ${isSel ? 'font-bold text-[#8B2635]' : 'text-stone-700'}`}
              >
                {o.content ?? o.label}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
