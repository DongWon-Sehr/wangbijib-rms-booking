// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { prodEnvErrors, prodHeaders } from '../../vite.config';

describe('prod build env', () => {
  const live = { VITE_APP_ENV: 'prod', VITE_STRIPE_PUBLISHABLE_KEY: 'pk_live_abc', VITE_TURNSTILE_SITE_KEY: '0x4AAAAAAAreal' };
  it('accepts live keys and ignores non-prod builds', () => {
    expect(prodEnvErrors(live)).toEqual([]);
    expect(prodEnvErrors({ VITE_APP_ENV: 'dev', VITE_STRIPE_PUBLISHABLE_KEY: 'pk_test_e2e' })).toEqual([]);
    expect(prodEnvErrors({ VITE_APP_ENV: 'local' })).toEqual([]);
  });
  it('refuses a missing or test Stripe key and a missing or Cloudflare test Turnstile key', () => {
    expect(prodEnvErrors({ ...live, VITE_STRIPE_PUBLISHABLE_KEY: 'pk_test_x' })).toHaveLength(1);
    expect(prodEnvErrors({ ...live, VITE_STRIPE_PUBLISHABLE_KEY: '' })).toHaveLength(1);
    for (const k of ['', '1x00000000000000000000AA', '2x00000000000000000000AB', '3x00000000000000000000FF', '1x00000000000000000000BB']) {
      expect(prodEnvErrors({ ...live, VITE_TURNSTILE_SITE_KEY: k }), k).toHaveLength(1);
    }
  });
  it('drops the dev API and PayPal sandbox hosts from the prod CSP only', () => {
    const src = readFileSync('public/_headers', 'utf8');
    expect(src).toContain('https://dev-api.wangbijib-restaurant.com');
    const prod = prodHeaders(src);
    expect(prod).not.toContain('dev-api.');
    expect(prod).not.toContain('sandbox.paypal.com');
    expect(prod).toContain('connect-src \'self\' https://api.stripe.com https://api.wangbijib-restaurant.com https://www.paypal.com');
    expect(prod).toContain('https://*.js.stripe.com');
  });
});
