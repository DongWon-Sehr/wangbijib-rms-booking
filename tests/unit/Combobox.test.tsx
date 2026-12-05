import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import '../../src/i18n';
import { Combobox } from '../../src/components/ui/Combobox';
import { EmailInput } from '../../src/components/ui/EmailInput';
import { sanitizePaxInput } from '../../src/utils/policy';

const LANGS = [
  { value: 'en', label: 'English' },
  { value: 'ko', label: '한국어' },
  { value: 'ja', label: 'Japanese' },
];

function Select({ onSelect = vi.fn() }: { onSelect?: (v: string) => void }) {
  const [value, setValue] = useState('en');
  return (
    <Combobox
      label="Language"
      options={LANGS}
      value={value}
      onSelect={(v) => {
        setValue(v);
        onSelect(v);
      }}
    />
  );
}

describe('Combobox (select-only)', () => {
  it('opens with the keyboard, moves with arrows/Home/End and selects with Enter', () => {
    const onSelect = vi.fn();
    render(<Select onSelect={onSelect} />);
    const box = screen.getByRole('combobox', { name: 'Language' });
    expect(box).toHaveAttribute('aria-expanded', 'false');

    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box).toHaveAttribute('aria-expanded', 'true');
    const options = screen.getAllByRole('option');
    // Opens on the selected option.
    expect(box).toHaveAttribute('aria-activedescendant', options[0]!.id);
    fireEvent.keyDown(box, { key: 'End' });
    expect(box).toHaveAttribute('aria-activedescendant', options[2]!.id);
    fireEvent.keyDown(box, { key: 'Home' });
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('ko');
    expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(box).toHaveTextContent('한국어');
  });

  it('typeahead jumps to a matching option; Escape closes without selecting', () => {
    const onSelect = vi.fn();
    render(<Select onSelect={onSelect} />);
    const box = screen.getByRole('combobox', { name: 'Language' });
    fireEvent.keyDown(box, { key: 'j' });
    expect(box).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[2]!.id);
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('closes on a click outside and selects on option click', () => {
    const onSelect = vi.fn();
    render(<Select onSelect={onSelect} />);
    const box = screen.getByRole('combobox', { name: 'Language' });
    fireEvent.click(box);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('option', { name: 'Japanese' }));
    expect(onSelect).toHaveBeenCalledWith('ja');
  });
});

describe('Combobox (searchable) via EmailInput', () => {
  function Email({ onChange = vi.fn() }: { onChange?: (v: string) => void }) {
    const [v, setV] = useState('');
    return (
      <form>
        <EmailInput
          id="email"
          value={v}
          onChange={(next) => {
            setV(next);
            onChange(next);
          }}
        />
        <input aria-label="next field" />
      </form>
    );
  }

  it('filters domains while typing and always pins Custom at the bottom', () => {
    render(<Email />);
    const domain = screen.getByRole('combobox', { name: 'Email domain' });
    fireEvent.change(domain, { target: { value: 'gm' } });
    const list = screen.getByRole('listbox');
    const opts = within(list).getAllByRole('option');
    expect(opts.map((o) => o.textContent)).toEqual(['gmail.com', 'Custom domain']);
    expect(opts.at(-1)).toHaveAttribute('data-pinned', 'true');

    fireEvent.change(domain, { target: { value: 'zzz-no-match' } });
    expect(within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Custom domain',
    ]);
  });

  it('choosing a domain emits the address and moves focus to the next field', () => {
    const onChange = vi.fn();
    render(<Email onChange={onChange} />);
    fireEvent.change(document.getElementById('email')!, { target: { value: 'jane' } });
    const domain = screen.getByRole('combobox', { name: 'Email domain' });
    domain.focus();
    fireEvent.change(domain, { target: { value: 'gm' } });
    fireEvent.keyDown(domain, { key: 'ArrowDown' });
    fireEvent.keyDown(domain, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('jane@gmail.com');
    expect(domain).toHaveValue('gmail.com');
    expect(screen.getByLabelText('next field')).toHaveFocus();
  });

  it('choosing Custom focuses the custom-domain field', () => {
    render(<Email />);
    const domain = screen.getByRole('combobox', { name: 'Email domain' });
    fireEvent.click(domain);
    fireEvent.click(screen.getByRole('option', { name: 'Custom domain' }));
    expect(screen.getByTestId('email-custom-domain')).toHaveFocus();
  });

  it('a pasted full address with an unknown domain does not steal focus', () => {
    render(<Email />);
    const local = document.getElementById('email')!;
    local.focus();
    fireEvent.change(local, { target: { value: 'jane@company.com' } });
    expect(screen.getByTestId('email-custom-domain')).toHaveValue('company.com');
    expect(local).toHaveFocus();
  });
});

describe('sanitizePaxInput', () => {
  it('keeps digits only and drops leading zeros', () => {
    expect(sanitizePaxInput('012', 38)).toBe('12');
    expect(sanitizePaxInput('-5', 38)).toBe('5');
    expect(sanitizePaxInput('2.5', 38)).toBe('25');
    expect(sanitizePaxInput('1e1', 38)).toBe('11');
    expect(sanitizePaxInput('0', 38)).toBe('');
    expect(sanitizePaxInput('', 38)).toBe('');
    expect(sanitizePaxInput(' 7 guests', 38)).toBe('7');
  });

  it('caps at the branch max (typed or pasted)', () => {
    expect(sanitizePaxInput('50', 38)).toBe('38');
    expect(sanitizePaxInput('999999', 38)).toBe('38');
    expect(sanitizePaxInput('38', 38)).toBe('38');
  });
});
