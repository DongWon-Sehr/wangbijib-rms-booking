import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { primaryBtn, secondaryBtn, StatusPage } from './components/StatusPage';
import { BrandFooter } from './components/layout/BrandFooter';
import { BrandHeader } from './components/layout/BrandHeader';
import { EnvBanner } from './components/layout/EnvBanner';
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
    <StatusPage
      kind="notFound"
      actions={
        <>
          <Link to="/" className={primaryBtn}>
            {t('common:newBooking')}
          </Link>
          <Link to="/manage/find" className={secondaryBtn}>
            {t('booking:lookupTabBtn')}
          </Link>
        </>
      }
    />
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <div className="min-h-screen bg-white">
            <EnvBanner />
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
