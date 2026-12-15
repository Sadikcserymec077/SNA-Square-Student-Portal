import { MotionConfig } from "framer-motion";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { LiveSyncProvider } from "./context/LiveSyncContext";
import { ForceChangePasswordPage } from "./pages/ForceChangePasswordPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { PublicVerifyPage } from "./pages/PublicVerifyPage";
import { AdminAuditLogsPage } from "./pages/admin/AdminAuditLogsPage";
import { AdminBatchDetailPage } from "./pages/admin/AdminBatchDetailPage";
import { AdminBatchesPage } from "./pages/admin/AdminBatchesPage";
import { AdminBulkImportPage } from "./pages/admin/AdminBulkImportPage";
import { MentorDashboardPage } from "./pages/mentor/MentorDashboardPage";
import { MentorReadinessPage } from "./pages/mentor/MentorReadinessPage";
import { StaffAnalyticsPage } from "./pages/staff/StaffAnalyticsPage";
import { StaffAssignmentsPage } from "./pages/staff/StaffAssignmentsPage";
import { StaffAttendancePage } from "./pages/staff/StaffAttendancePage";
import { StaffCapstonePage } from "./pages/staff/StaffCapstonePage";
import { StaffCurriculumPage } from "./pages/staff/StaffCurriculumPage";
import { StaffDoubtsPage } from "./pages/staff/StaffDoubtsPage";
import { StudentAssignmentsPage } from "./pages/student/StudentAssignmentsPage";
import { StudentAttendancePage } from "./pages/student/StudentAttendancePage";
import { StudentCapstonePage } from "./pages/student/StudentCapstonePage";
import { StudentCertificatePage } from "./pages/student/StudentCertificatePage";
import { StudentCurriculumPage } from "./pages/student/StudentCurriculumPage";
import { StudentDashboardPage } from "./pages/student/StudentDashboardPage";
import { StudentDoubtsPage } from "./pages/student/StudentDoubtsPage";
import { StudentGradebookPage } from "./pages/student/StudentGradebookPage";
import { StudentOnboardingPage } from "./pages/student/StudentOnboardingPage";
import { StudentReadinessPage } from "./pages/student/StudentReadinessPage";

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <LiveSyncProvider>
          <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/verify/:credentialId" element={<PublicVerifyPage />} />

          <Route
            path="/change-password"
            element={
              <ProtectedRoute
                allowWhenMustChangePassword
                allowWhenOnboardingIncomplete
              >
                <ForceChangePasswordPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/onboarding"
            element={
              <ProtectedRoute
                allowedRoles={["STUDENT"]}
                allowWhenOnboardingIncomplete
              >
                <StudentOnboardingPage />
              </ProtectedRoute>
            }
          />

          <Route
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route
              path="/admin"
              element={<Navigate to="/admin/batches" replace />}
            />
            <Route path="/admin/batches" element={<AdminBatchesPage />} />
            <Route
              path="/admin/batches/:batchId"
              element={<AdminBatchDetailPage />}
            />
            <Route path="/admin/curriculum" element={<StaffCurriculumPage />} />
            <Route
              path="/admin/assignments"
              element={<StaffAssignmentsPage />}
            />
            <Route path="/admin/capstone" element={<StaffCapstonePage />} />
            <Route path="/admin/attendance" element={<StaffAttendancePage />} />
            <Route path="/admin/doubts" element={<StaffDoubtsPage />} />
            <Route path="/admin/analytics" element={<StaffAnalyticsPage />} />
            <Route
              path="/admin/bulk-import"
              element={<AdminBulkImportPage />}
            />
            <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
          </Route>

          <Route
            element={
              <ProtectedRoute allowedRoles={["MENTOR"]}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/mentor" element={<MentorDashboardPage />} />
            <Route path="/mentor/curriculum" element={<StaffCurriculumPage />} />
            <Route
              path="/mentor/assignments"
              element={<StaffAssignmentsPage />}
            />
            <Route path="/mentor/capstone" element={<StaffCapstonePage />} />
            <Route
              path="/mentor/attendance"
              element={<StaffAttendancePage />}
            />
            <Route path="/mentor/doubts" element={<StaffDoubtsPage />} />
            <Route path="/mentor/analytics" element={<StaffAnalyticsPage />} />
            <Route path="/mentor/readiness" element={<MentorReadinessPage />} />
          </Route>

          <Route
            element={
              <ProtectedRoute allowedRoles={["STUDENT"]}>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="/student" element={<StudentDashboardPage />} />
            <Route
              path="/student/curriculum"
              element={<StudentCurriculumPage />}
            />
            <Route
              path="/student/assignments"
              element={<StudentAssignmentsPage />}
            />
            <Route
              path="/student/gradebook"
              element={<StudentGradebookPage />}
            />
            <Route path="/student/capstone" element={<StudentCapstonePage />} />
            <Route
              path="/student/attendance"
              element={<StudentAttendancePage />}
            />
            <Route path="/student/doubts" element={<StudentDoubtsPage />} />
            <Route
              path="/student/certificate"
              element={<StudentCertificatePage />}
            />
            <Route path="/student/setup" element={<StudentReadinessPage />} />
            <Route
              path="/student/readiness"
              element={<Navigate to="/student/setup" replace />}
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </LiveSyncProvider>
    </AuthProvider>
    </MotionConfig>
  );
}

export default App;
