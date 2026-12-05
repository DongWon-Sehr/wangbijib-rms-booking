const rawBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1').replace(/\/$/, '');

// openapi.json paths include /api/v1 prefix; strip trailing /api/v1 for openapi-fetch baseUrl.
export const API_ROOT_URL = rawBase.endsWith('/api/v1') ? rawBase.slice(0, -'/api/v1'.length) : rawBase;
export const API_BASE_URL = rawBase;
export const APP_ENV = (import.meta.env.VITE_APP_ENV || 'local') as 'local' | 'dev' | 'prod';
export const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();
export const OFFICIAL_SITE_URL =
  (import.meta.env.VITE_OFFICIAL_SITE_URL || 'https://www.wangbijib-restaurant.com').replace(/\/$/, '');
export const OFFICIAL_INSTAGRAM_URL = 'https://www.instagram.com/wangbijib_official/';
export const OFFICIAL_FACEBOOK_URL = 'https://www.facebook.com/profile.php?id=61557264915169';
