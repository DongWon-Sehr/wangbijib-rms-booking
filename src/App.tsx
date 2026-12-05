import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandFooter } from './components/layout/BrandFooter';
import { BrandHeader } from './components/layout/BrandHeader';
import { LocaleBar } from './components/layout/LocaleBar';
import { BookingWizard } from './features/booking/BookingWizard';
import { Step5Confirmed } from './features/booking/Step5Confirmed';
import { FindReservationPage } from './features/manage/FindReservationPage';
import { ManageDetailPage } from './features/manage/ManageDetailPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function NotFoundPage() {
  const { t } = useTranslation(['common', 'booking']);
  return (
    <main className="mx-auto max-w-md px-4 py-14 text-center">
      <div className="space-y-4 rounded-2xl border border-[#E7E2DA] bg-white p-6">
        <h1 className="text-xl font-bold text-stone-900">{t('common:notFoundTitle')}</h1>
        <p className="text-sm text-stone-600">{t('common:notFoundBody')}</p>
        <div className="flex justify-center gap-3">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#8B2635] px-4 py-2 text-sm font-semibold text-white"
          >
            {t('common:newBooking')}
          </Link>
          <Link
            to="/manage/find"
            className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700"
          >
            {t('booking:lookupTabBtn')}
          </Link>
        </div>
      </div>
    </main>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <div className="min-h-screen bg-white">
            <BrandHeader />
            <LocaleBar />
            <Routes>
              <Route path="/" element={<BookingWizard />} />
              <Route path="/confirmed/:code" element={<Step5Confirmed />} />
              <Route path="/r/:token" element={<ManageDetailPage />} />
              <Route path="/manage/find" element={<FindReservationPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            <BrandFooter />
          </div>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
