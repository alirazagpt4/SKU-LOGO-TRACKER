import { ThemeProvider, CssBaseline } from '@mui/material';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { theme } from './theme/theme';
import { AuthProvider, useAuth } from './context/AuthContext';
import SpaLayout from './layout/SpaLayout';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import ArticlesPage from './pages/ArticlesPage';
import WorkOrdersPage from './pages/WorkOrdersPage';
import SocialMediaTrackerPage from './pages/SocialMediaTrackerPage';
import MasterDataPage from './pages/MasterDataPage';
import AgenciesPage from './pages/AgenciesPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PublicOnlyLogin() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/articles" replace /> : <LoginPage />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<PublicOnlyLogin />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<SpaLayout />}>
                  <Route path="/" element={<Navigate to="/articles" replace />} />
                  <Route path="/articles" element={<ArticlesPage />} />
                  <Route path="/social-media-tracker" element={<SocialMediaTrackerPage />} />
                  <Route path="/work-orders" element={<WorkOrdersPage />} />
                  <Route path="/agencies" element={<AgenciesPage />} />
                  <Route path="/master-data" element={<MasterDataPage />} />
                  <Route path="/content-types" element={<Navigate to="/master-data?tab=content-types" replace />} />
                  <Route path="/users" element={<Navigate to="/master-data?tab=users" replace />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/articles" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
