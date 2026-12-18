import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface StepperProps {
  currentStep: 1 | 2 | 3 | 4 | 5;
  requiresDeposit?: boolean;
}

export function Stepper({ currentStep, requiresDeposit = false }: StepperProps) {
  const { t } = useTranslation('booking');
  const steps: Array<{ id: 1 | 2 | 3 | 4 | 5; num: number; label: string }> = requiresDeposit
    ? [
        { id: 1, num: 1, label: t('step1Title') },
        { id: 2, num: 2, label: t('step2Title') },
        { id: 3, num: 3, label: t('step3Title') },
        { id: 4, num: 4, label: t('step4Title') },
        { id: 5, num: 5, label: t('step5Title') },
      ]
    : [
        { id: 1, num: 1, label: t('step1Title') },
        { id: 2, num: 2, label: t('step2Title') },
        { id: 3, num: 3, label: t('step3Title') },
        { id: 5, num: 4, label: t('step5Title') },
      ];

  const activeIdx = steps.findIndex((s) => s.id === currentStep);

  return (
    <ol
      aria-label={t('bookingProgress')}
      className={`grid gap-2 ${requiresDeposit ? 'grid-cols-5' : 'grid-cols-4'}`}
    >
      {steps.map((step, idx) => {
        const done = idx < activeIdx;
        const active = idx === activeIdx;
        return (
          <li
            key={step.id}
            aria-current={active ? 'step' : undefined}
            className="flex flex-col items-center text-center"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition ${
                active
                  ? 'bg-[var(--select-bg)] text-[var(--select-fg)]'
                  : done
                    ? 'bg-[var(--brand-step-done)] text-white'
                    : 'bg-stone-200 text-stone-600'
              }`}
            >
              {done ? (
                <>
                  {/* The check is decorative; the number stays for screen readers. */}
                  <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                  <span className="sr-only">{step.num}</span>
                </>
              ) : (
                step.num
              )}
            </span>
            <span
              className={`mt-1.5 text-xs leading-tight sm:text-sm ${
                active ? 'font-bold text-[var(--select-fg)]' : done ? 'font-medium text-stone-500' : 'font-medium text-stone-600'
              }`}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
