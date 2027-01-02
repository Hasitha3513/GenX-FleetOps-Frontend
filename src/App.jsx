import { CssBaseline, ThemeProvider } from '@mui/material';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './app/AuthContext';
import { ThemeContextProvider, useThemeMode } from './app/ThemeContext';
import { buildTheme } from './theme/theme';
import { Component, lazy, Suspense, useMemo } from 'react';

const AppRoutes = lazy(() => import('./app/AppRoutes'));

class WorkspaceBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <main role="alert">Workspace unavailable. <button onClick={() => window.location.reload()}>Reload workspace</button></main>;
    }
    return this.props.children;
  }
}

function ThemedApp() {
  const { themePrefs } = useThemeMode();
  const theme = useMemo(() => buildTheme(themePrefs), [themePrefs]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="*" element={
              <ProtectedRoute>
                <WorkspaceBoundary>
                  <Suspense fallback={<main role="status">Loading workspace…</main>}>
                    <AppRoutes />
                  </Suspense>
                </WorkspaceBoundary>
              </ProtectedRoute>
            } />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <ThemeContextProvider>
      <ThemedApp />
    </ThemeContextProvider>
  );
}
