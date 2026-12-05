import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '../../config/env';

interface TurnstileBoxProps {
  onToken: (token: string) => void;
  resetSignal?: number;
}

export function TurnstileBox({ onToken, resetSignal = 0 }: TurnstileBoxProps) {
  const ref = useRef<TurnstileInstance | undefined>(undefined);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) {
      // Local/E2E bypass token when VITE_TURNSTILE_SITE_KEY is not configured.
      onToken(`local-turnstile-token-${resetSignal}`);
    } else if (resetSignal > 0) {
      ref.current?.reset();
    }
  }, [onToken, resetSignal]);

  if (!TURNSTILE_SITE_KEY) {
    return null;
  }

  return (
    <div className="my-2 flex justify-center">
      <Turnstile
        ref={ref}
        siteKey={TURNSTILE_SITE_KEY}
        onSuccess={onToken}
        onExpire={() => onToken('')}
        onError={() => onToken('')}
      />
    </div>
  );
}
