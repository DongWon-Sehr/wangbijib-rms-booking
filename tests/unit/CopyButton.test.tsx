import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../src/i18n';
import { CopyButton } from '../../src/components/ui/CopyButton';

describe('CopyButton', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
  });

  it('reserves both labels (hidden) so the width never changes, and announces the copy', async () => {
    render(<CopyButton text="WBJ-1" />);
    const button = screen.getByRole('button', { name: 'Copy' });
    const hidden = button.querySelectorAll('[aria-hidden="true"].invisible');
    expect([...hidden].map((n) => n.textContent)).toEqual(['Copy', 'Copy again']);

    await act(async () => {
      fireEvent.click(button);
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('WBJ-1');
    expect(screen.getByRole('button', { name: 'Copy again' })).toBe(button);
    expect(screen.getByRole('status')).toHaveTextContent('Copied to clipboard');
  });
});
