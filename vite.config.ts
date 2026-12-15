import { readFileSync, writeFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// Cloudflare's always-pass / always-block / interactive test sitekeys (1x…AA, 2x…AB, 3x…FF, …).
const TURNSTILE_TEST_KEY = /^[123]x0{20}[A-F]{2}$/;

/** A prod bundle must carry live keys: a test Stripe key or Turnstile test sitekey would take no real money / stop no bot. */
export function prodEnvErrors(env: Record<string, string | undefined>): string[] {
  if (env.VITE_APP_ENV !== 'prod') return [];
  const errors: string[] = [];
  const stripe = env.VITE_STRIPE_PUBLISHABLE_KEY?.trim() ?? '';
  const turnstile = env.VITE_TURNSTILE_SITE_KEY?.trim() ?? '';
  if (!stripe.startsWith('pk_live_')) errors.push('VITE_STRIPE_PUBLISHABLE_KEY must be a live key (pk_live_…)');
  if (!turnstile || TURNSTILE_TEST_KEY.test(turnstile)) errors.push('VITE_TURNSTILE_SITE_KEY must be the real sitekey, not empty or a test key');
  return errors;
}

// Dev-only hosts in public/_headers (one file serves both Pages projects): dropped from the prod bundle's CSP.
const DEV_ONLY_CSP_HOSTS = [' https://dev-api.wangbijib-restaurant.com', ' https://www.sandbox.paypal.com'];

export function prodHeaders(headers: string): string {
  return DEV_ONLY_CSP_HOSTS.reduce((text, host) => text.replaceAll(host, ''), headers);
}

function prodHeadersPlugin(appEnv: string | undefined): Plugin {
  return {
    name: 'wbj-prod-headers',
    apply: 'build',
    writeBundle(options) {
      if (appEnv !== 'prod') return;
      const file = `${options.dir ?? 'dist'}/_headers`;
      writeFileSync(file, prodHeaders(readFileSync(file, 'utf8')));
    },
  };
}

/**
 * .env is the only source of settings: no fallback values in code. .env.example lists every key;
 * a key that has a sample value there is required, an empty one is optional (feature off).
 */
export function checkEnv(mode: string): Record<string, string> {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const missing = readFileSync('.env.example', 'utf8')
    .split('\n')
    .map((line) => /^(VITE_\w+)=(.*)$/.exec(line))
    .filter((m) => m && m[2] !== '' && !env[m[1]!])
    .map((m) => m![1]);
  if (missing.length) throw new Error(`Missing env: ${missing.join(', ')} - copy .env.example to .env and fill it in.`);
  const prodErrors = prodEnvErrors(env);
  if (prodErrors.length) throw new Error(`Invalid prod env: ${prodErrors.join('; ')}`);
  return env;
}

export default defineConfig(({ mode }) => {
  const env = checkEnv(mode);
  return {
    plugins: [react(), tailwindcss(), prodHeadersPlugin(env.VITE_APP_ENV)],
    server: {
      port: 5174,
      strictPort: true,
    },
    preview: {
      port: 4174,
      strictPort: true,
    },
  };
});
