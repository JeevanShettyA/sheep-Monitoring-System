import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext.js';
import { AppLayout } from './components/layout/AppLayout.js';

// Core Pages
import { Overview } from './pages/Overview.js';
import { LiveMonitoring } from './pages/LiveMonitoring.js';
import { SheepManagement } from './pages/SheepManagement.js';
import { SheepDetail } from './pages/SheepDetail.js';
import { HealthAlerts } from './pages/HealthAlerts.js';
import { DatasetStudio } from './pages/DatasetStudio.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 4000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<AppLayout />}>
              <Route index element={<Overview />} />
              <Route path="live" element={<LiveMonitoring />} />
              <Route path="sheep" element={<SheepManagement />} />
              <Route path="sheep/:id" element={<SheepDetail />} />
              <Route path="alerts" element={<HealthAlerts />} />
              <Route path="dataset" element={<DatasetStudio />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
