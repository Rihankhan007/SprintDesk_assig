import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ToastViewport } from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { initialiseTheme } from '@/store/theme';
import { ErrorBoundary } from './app/ErrorBoundary';
import { queryClient } from './app/queryClient';
import { AppRoutes } from './app/routes';

export default function App() {
  const restoreSession = useAuthStore((state) => state.restoreSession);

  // Session restore and theme wiring both run exactly once, before any route
  // renders anything that depends on them.
  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  useEffect(() => initialiseTheme(), []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppRoutes />
          <ToastViewport />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
