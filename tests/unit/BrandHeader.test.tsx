import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it } from 'vitest';
import { BrandHeader } from '../../src/components/layout/BrandHeader';
import i18n from '../../src/i18n';

const OFFICIAL = 'https://www.wangbijib-restaurant.com';

function renderHeader() {
  return render(
    <MemoryRouter>
      <BrandHeader />
    </MemoryRouter>,
  );
}

describe('BrandHeader', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it('mirrors the official GNB: same order, same-tab official links, Reservations active', () => {
    renderHeader();
    const nav = screen.getAllByRole('navigation', { name: 'Main menu' })[0]!;
    const links = within(nav).getAllByRole('link');
    expect(links.slice(0, 3).map((a) => a.textContent)).toEqual(['Menu', 'Branches', 'Reservations']);
    expect(links[0]).toHaveAttribute('href', `${OFFICIAL}/menu`);
    expect(links[1]).toHaveAttribute('href', `${OFFICIAL}/branches`);
    expect(links[2]).toHaveAttribute('href', '/');
    expect(links[2]).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('brand-logo-link')).toHaveAttribute('href', `${OFFICIAL}/`);
    for (const a of screen.getAllByRole('link')) {
      if (a.getAttribute('href')?.startsWith(OFFICIAL)) expect(a).not.toHaveAttribute('target');
    }
    expect(screen.getByRole('link', { name: 'Instagram' })).toHaveAttribute('target', '_blank');
    expect(document.title).toBe('Reservations | Wangbijib Seoul');
    // Lookup + language live in LocaleBar, not the GNB (booking-spec.md 1.2).
    expect(screen.queryByRole('link', { name: 'Find My Reservation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('keeps the menu labels in English in other languages', async () => {
    await i18n.changeLanguage('ko');
    try {
      renderHeader();
      const links = within(screen.getAllByRole('navigation')[0]!).getAllByRole('link');
      expect(links.slice(0, 3).map((a) => a.textContent)).toEqual(['Menu', 'Branches', 'Reservations']);
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it('opens the mobile menu as a dialog and closes it on Escape', () => {
    renderHeader();
    const burger = screen.getByRole('button', { name: 'Open Menu' });
    expect(burger).toHaveAttribute('aria-expanded', 'false');
    burger.focus();
    fireEvent.click(burger);
    const dialog = screen.getByRole('dialog', { name: 'Main menu' });
    expect(within(dialog).getByRole('button', { name: 'Close Menu' })).toHaveFocus();
    expect(within(dialog).getByRole('link', { name: 'Menu' })).toHaveAttribute('href', `${OFFICIAL}/menu`);
    expect(within(dialog).queryByRole('link', { name: 'Find My Reservation' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(burger).toHaveFocus();
  });
});
