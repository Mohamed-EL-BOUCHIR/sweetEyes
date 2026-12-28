import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import AuthProvider from './context/AuthProvider';
import LanguageProvider from './context/LanguageProvider';
import ThemeProvider from './context/ThemeProvider';
import AnalyzePage from './pages/AnalyzePage';
import DocumentDetailPage from './pages/DocumentDetailPage';
import ExamDetailPage from './pages/ExamDetailPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import ModelInfoPage from './pages/ModelInfoPage';
import PatientHistoryPage from './pages/PatientHistoryPage';
import PatientDetailPage from './pages/PatientDetailPage';
import ReportPrescriptionPage from './pages/ReportPrescriptionPage';
import DashboardPage from './pages/DashboardPage';

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <Layout>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/model" element={<ModelInfoPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/analyze"
                  element={
                    <ProtectedRoute>
                      <AnalyzePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/history"
                  element={
                    <ProtectedRoute>
                      <PatientHistoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/history/:cin"
                  element={
                    <ProtectedRoute>
                      <PatientDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/history/:cin/exams/:analysisId"
                  element={
                    <ProtectedRoute>
                      <ExamDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports"
                  element={<Navigate to="/history" replace />}
                />
                <Route
                  path="/reports/new"
                  element={
                    <ProtectedRoute>
                      <ReportPrescriptionPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports/:documentId"
                  element={
                    <ProtectedRoute>
                      <DocumentDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Layout>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
