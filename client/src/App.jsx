import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './stores/authStore';

// Pages
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import WorkspaceSelectorPage from './pages/WorkspaceSelectorPage';
import DashboardPage from './pages/DashboardPage';
import EmployeeListPage from './pages/EmployeeListPage';
import EmployeeDetailPage from './pages/EmployeeDetailPage';
import PayrollListPage from './pages/PayrollListPage';
import PayrollCreatePage from './pages/PayrollCreatePage';
import PayrollDetailPage from './pages/PayrollDetailPage';
import SettingsPage from './pages/SettingsPage';

// Components
import ProtectedLayout from './components/ProtectedLayout';
import ProtectedRoute from './components/ProtectedRoute';

function App() {
  const [isAuthRestored, setIsAuthRestored] = useState(false);

  useEffect(() => {
    // Restore auth from localStorage on app load
    try {
      useAuthStore.getState().restoreFromStorage();
    } catch (error) {
      console.error('Failed to restore saved session:', error);
    } finally {
      setIsAuthRestored(true);
    }
  }, []);

  return (
    <>
      <BrowserRouter>
        {isAuthRestored ? <Routes>
          {/* Public routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          {/* Protected routes */}
          <Route
            path="/workspaces"
            element={
              <ProtectedRoute>
                <WorkspaceSelectorPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/workspace/:workspaceId"
            element={
              <ProtectedRoute>
                <ProtectedLayout />
              </ProtectedRoute>
            }
          >
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="employees" element={<EmployeeListPage />} />
            <Route path="employees/:employeeId" element={<EmployeeDetailPage />} />
            <Route path="payroll" element={<PayrollListPage />} />
            <Route path="payroll/create" element={<PayrollCreatePage />} />
            <Route path="payroll/:payrollId" element={<PayrollDetailPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* Default & catch-all redirects */}
          <Route path="/" element={<Navigate to="/workspaces" replace />} />
          <Route path="*" element={<Navigate to="/workspaces" replace />} />
        </Routes> : (
          <div className="min-h-screen flex items-center justify-center text-gray-600">
            Loading...
          </div>
        )}
      </BrowserRouter>

      <Toaster position="top-right" />
    </>
  );
}

export default App;
