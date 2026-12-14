// Every value comes from .env (build-time VITE_* variables); vite.config.ts refuses to start without the required ones.
const env = import.meta.env;
const rawBase = (env.VITE_API_BASE_URL as string).replace(/\/$/, '');

// openapi.json paths include /api/v1 prefix; strip trailing /api/v1 for openapi-fetch baseUrl.
export const API_ROOT_URL = rawBase.endsWith('/api/v1') ? rawBase.slice(0, -'/api/v1'.length) : rawBase;
export const API_BASE_URL = rawBase;
export const APP_ENV = env.VITE_APP_ENV as 'local' | 'dev' | 'prod';
// Optional (empty = feature off / local stub). PayPal and Stripe keys are read where the payment step renders.
export const TURNSTILE_SITE_KEY = ((env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '').trim();
export const OFFICIAL_SITE_URL = (env.VITE_OFFICIAL_SITE_URL as string).replace(/\/$/, '');
export const OFFICIAL_INSTAGRAM_URL = 'https://www.instagram.com/wangbijib_official/';
