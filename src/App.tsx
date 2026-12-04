import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandHeader } from './components/layout/BrandHeader';
import { LiveKstClock } from './components/ui/LiveKstClock';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PlaceholderHome() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
      <LiveKstClock />
      <div className="rounded-2xl border border-[#E7E2DA] bg-white p-6 text-center shadow-sm">
        <h1 className="text-xl font-bold text-stone-900">Wangbijib Reservations</h1>
        <p className="mt-2 text-sm text-stone-600">Booking flow scaffold ready.</p>
      </div>
    </main>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <div className="min-h-screen bg-[#FAF8F5]">
            <BrandHeader />
            <Routes>
              <Route path="/" element={<PlaceholderHome />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
