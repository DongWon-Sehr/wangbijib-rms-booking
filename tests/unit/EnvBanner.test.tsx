import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EnvBanner } from '../../src/components/layout/EnvBanner';

describe('EnvBanner', () => {
  it('shows LOCAL / DEV outside prod', () => {
    const { unmount } = render(<EnvBanner env="local" />);
    expect(screen.getByTestId('env-banner')).toHaveTextContent('LOCAL 환경');
    unmount();
    render(<EnvBanner env="dev" />);
    expect(screen.getByTestId('env-banner')).toHaveTextContent('DEV 환경');
  });

  it('renders nothing in prod', () => {
    const { container } = render(<EnvBanner env="prod" />);
    expect(container).toBeEmptyDOMElement();
  });
});
