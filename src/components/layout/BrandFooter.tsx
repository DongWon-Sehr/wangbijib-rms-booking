import { useTranslation } from 'react-i18next';

/** Logo only (booking-spec.md 1.2): the official footer and its ticker are intentionally not mirrored. */
export function BrandFooter() {
  const { t } = useTranslation('common');
  return (
    <footer className="mt-16 bg-white py-12">
      <img src="/brand/wangbijib-logo.png" alt={t('brandName')} className="mx-auto h-[70px] w-auto" />
    </footer>
  );
}
