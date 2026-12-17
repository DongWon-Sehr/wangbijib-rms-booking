import { APP_ENV } from '../../config/env';

// Non-prod marker on every page, same as the console. Fixed and click-through so no layout or tap target moves;
// amber = warning, not the brand colour.
export function EnvBanner({ env = APP_ENV }: { env?: typeof APP_ENV }) {
  if (env !== 'dev' && env !== 'local') return null;
  return (
    <div
      data-testid="env-banner"
      className="pointer-events-none fixed top-0 left-1/2 z-[100] -translate-x-1/2 rounded-b-md border border-t-0 border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold leading-4 text-amber-900"
    >
      {env === 'local' ? 'LOCAL 환경' : 'DEV 환경'}
    </div>
  );
}
