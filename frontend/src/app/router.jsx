
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import AppShell from '../layouts/AppShell.jsx';
import LandingPage from '../pages/LandingPage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';

const ProfilePage = lazy(() => import('../pages/ProfilePage.jsx'));
const CircularsFeedPage = lazy(() => import('../pages/CircularsFeedPage.jsx'));
const CircularRegisterPage = lazy(() => import('../pages/CircularRegisterPage.jsx'));
const AdminConsolePage = lazy(() => import('../pages/admin/AdminConsolePage.jsx'));

// Student Pages
const StudentHome = lazy(() => import('../pages/student/StudentHome.jsx'));
const StudentCourseDetail = lazy(() => import('../pages/student/StudentCourseDetail.jsx'));
const StudentCalendar = lazy(() => import('../pages/student/StudentCalendar.jsx'));
const StudentTimetable = lazy(() => import('../pages/student/StudentTimetable.jsx'));
const StudentTasks = lazy(() => import('../pages/student/StudentTasks.jsx'));
const StudentAssignmentDetail = lazy(() => import('../pages/student/StudentAssignmentDetail.jsx'));
const StudentRisk = lazy(() => import('../pages/student/StudentRisk.jsx'));
const StudentNotifications = lazy(() => import('../pages/student/StudentNotifications.jsx'));
const StudentPreferences = lazy(() => import('../pages/student/StudentPreferences.jsx'));
const StudentNotices = lazy(() => import('../pages/student/StudentNotices.jsx'));
const StudentAttendance = lazy(() => import('../pages/student/StudentAttendance.jsx'));
const StudentLeave = lazy(() => import('../pages/student/StudentLeave.jsx'));

// Legacy / Shared Pages
const AttendancePage = lazy(() => import('../pages/AttendancePage.jsx'));
const PressurePage = lazy(() => import('../pages/PressurePage.jsx'));

// Faculty Pages
const FacultyHome = lazy(() => import('../pages/faculty/FacultyHome.jsx'));
const FacultyCourseDetail = lazy(() => import('../pages/faculty/FacultyCourseDetail.jsx'));
const FacultyAttendanceUpload = lazy(() => import('../pages/faculty/FacultyAttendanceUpload.jsx'));
const FacultyAtRisk = lazy(() => import('../pages/faculty/FacultyAtRisk.jsx'));
const FacultyAssignments = lazy(() => import('../pages/faculty/FacultyAssignments.jsx'));
const FacultyMentees = lazy(() => import('../pages/faculty/FacultyMentees.jsx'));
const FacultyMenteeDetail = lazy(() => import('../pages/faculty/FacultyMenteeDetail.jsx'));
const FacultySections = lazy(() => import('../pages/faculty/FacultySections.jsx'));
const FacultyTimetable = lazy(() => import('../pages/faculty/FacultyTimetable.jsx'));
const FacultyLeaveInbox = lazy(() => import('../pages/faculty/FacultyLeaveInbox.jsx'));

// Coordinator Pages
const CoordinatorSummary = lazy(() => import('../pages/coordinator/CoordinatorSummary.jsx'));
const CoordinatorDeadlines = lazy(() => import('../pages/coordinator/CoordinatorDeadlines.jsx'));
const CoordinatorStudents = lazy(() => import('../pages/coordinator/CoordinatorStudents.jsx'));
const CoordinatorTeachers = lazy(() => import('../pages/coordinator/CoordinatorTeachers.jsx'));
const CoordinatorTimetable = lazy(() => import('../pages/coordinator/CoordinatorTimetable.jsx'));
const CoordinatorTimetableEditor = lazy(() => import('../pages/coordinator/CoordinatorTimetableEditor.jsx'));
const DeanCondonationQueue = lazy(() => import('../pages/dean/DeanCondonationQueue.jsx'));
const DeanTrends = lazy(() => import('../pages/dean/DeanTrends.jsx'));

// Admin Pages
const AdminDashboard = lazy(() => import('../pages/admin/AdminDashboard.jsx'));
const AdminRiskConfig = lazy(() => import('../pages/admin/AdminRiskConfig.jsx'));
const AdminUsers = lazy(() => import('../pages/admin/AdminUsers.jsx'));
const AdminAuditLog = lazy(() => import('../pages/admin/AdminAuditLog.jsx'));
const AdminML = lazy(() => import('../pages/admin/AdminML.jsx'));

// Notices Pages
const ComposeNotice = lazy(() => import('../pages/notices/ComposeNotice.jsx'));
const StaffNotices = lazy(() => import('../pages/notices/StaffNotices.jsx'));

function RouteFallback() {
  return (
    <div style={{ padding: '32px', color: 'var(--text-muted)', fontFamily: 'var(--font-sans)', fontSize: 14 }}>
      Loading workspace…
    </div>
  );
}

function NoticesDispatcher() {
  const { activeRole } = useAuth();
  if (activeRole === 'student') {
    return <StudentNotices />;
  }
  return <StaffNotices />;
}

function PrivateRoute({ children }) {
  const { isLoggedIn } = useAuth();
  const location = useLocation();

  if (!isLoggedIn) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return children;
}

function RoleGuard({ allowedRoles, children }) {
  const { activeRole } = useAuth();
  if (allowedRoles && !allowedRoles.includes(activeRole)) {
    return <Navigate to="/403" replace />;
  }
  return children;
}

function LandingOrDashboard() {
  const { activeRole, isLoggedIn } = useAuth();
  const isMobileViewport =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(max-width: 767px)').matches || window.Capacitor?.isNativePlatform?.());
  if (!isLoggedIn) {
    return isMobileViewport ? <Navigate to="/login" replace /> : <LandingPage />;
  }
  if (activeRole === 'student') return <Navigate to="/student/home" replace />;
  if (activeRole === 'faculty' || activeRole === 'trainer' || activeRole === 'mentor') return <Navigate to="/faculty/home" replace />;
  if (activeRole === 'coordinator') return <Navigate to="/coordinator/summary" replace />;
  if (activeRole === 'admin') return <Navigate to="/admin" replace />;
  return isMobileViewport ? <Navigate to="/login" replace /> : <LandingPage />;
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
        <Route path="/" element={<LandingOrDashboard />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/403" element={<ForbiddenPage />} />

        <Route
          element={
            <PrivateRoute>
              <AppShell />
            </PrivateRoute>
          }
        >

          <Route path="profile" element={<ProfilePage />} />
          <Route path="circulars" element={<CircularsFeedPage />} />
          <Route
            path="circulars/register"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CircularRegisterPage />
              </RoleGuard>
            }
          />

          {/* Student Routes */}
          <Route
            path="student/attendance"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentAttendance />
              </RoleGuard>
            }
          />
          <Route
            path="student/home" 
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentHome />
              </RoleGuard>
            }
          />
          <Route
            path="student/courses"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentHome />
              </RoleGuard>
            }
          />
          <Route
            path="student/courses/:id"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentCourseDetail />
              </RoleGuard>
            }
          />
          <Route
            path="student/calendar"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentCalendar />
              </RoleGuard>
            }
          />
          <Route
            path="student/leave"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentLeave />
              </RoleGuard>
            }
          />
          <Route
            path="student/timetable"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentTimetable />
              </RoleGuard>
            }
          />
          <Route
            path="student/tasks"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentTasks />
              </RoleGuard>
            }
          />
          <Route
            path="student/assignments/:id"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentAssignmentDetail />
              </RoleGuard>
            }
          />
          <Route
            path="student/risk"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentRisk />
              </RoleGuard>
            }
          />
          <Route
            path="student/notifications"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentNotifications />
              </RoleGuard>
            }
          />
          <Route
            path="student/preferences"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentPreferences />
              </RoleGuard>
            }
          />
          <Route
            path="student/notices"
            element={
              <RoleGuard allowedRoles={['student', 'admin']}>
                <StudentNotices />
              </RoleGuard>
            }
          />

          {/* Faculty Routes */}
          <Route
            path="faculty/home"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyHome defaultTab="overview" />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/students" element={<RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}><FacultyHome defaultTab="assigned-students" /></RoleGuard>} />
          <Route path="faculty/courses" element={<RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}><FacultyHome defaultTab="overview" /></RoleGuard>} />
          <Route path="faculty/courses/:id"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyCourseDetail />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/attendance"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyAttendanceUpload />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/courses/:id/attendance"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyAttendanceUpload />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/courses/:id/at-risk"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyAtRisk />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/courses/:id/assignments"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyAssignments />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/courses/:id/sections"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'coordinator', 'admin']}>
                <FacultySections />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/mentees"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyMentees />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/mentees/:id"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin']}>
                <FacultyMenteeDetail />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/timetable"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'admin', 'coordinator']}>
                <FacultyTimetable />
              </RoleGuard>
            }
          />
          <Route
            path="faculty/leave-inbox"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'mentor', 'coordinator', 'admin']}>
                <FacultyLeaveInbox />
              </RoleGuard>
            }
          />

          {/* Coordinator Routes */}
          <Route
            path="coordinator/summary"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CoordinatorSummary />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/deadlines"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CoordinatorDeadlines />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/deadline-load"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CoordinatorDeadlines />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/students"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CoordinatorStudents />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/teachers"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CoordinatorTeachers />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/timetable"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CoordinatorTimetable />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/timetable/grid"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <CoordinatorTimetableEditor />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/condonation"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <DeanCondonationQueue />
              </RoleGuard>
            }
          />
          <Route
            path="dean/condonation"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <DeanCondonationQueue />
              </RoleGuard>
            }
          />
          <Route
            path="coordinator/trends"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <DeanTrends />
              </RoleGuard>
            }
          />
          <Route
            path="dean/trends"
            element={
              <RoleGuard allowedRoles={['coordinator', 'admin']}>
                <DeanTrends />
              </RoleGuard>
            }
          />

          {/* Admin Routes */}
          <Route
            path="admin"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <AdminConsolePage defaultSection="overview" />
              </RoleGuard>
            }
          />
          <Route
            path="admin/risk-config"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <AdminConsolePage defaultSection="policies" />
              </RoleGuard>
            }
          />
          <Route
            path="admin/users"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <AdminConsolePage defaultSection="users" />
              </RoleGuard>
            }
          />
          <Route
            path="admin/data"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <AdminConsolePage defaultSection="users" />
              </RoleGuard>
            }
          />
          <Route
            path="admin/audit"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <AdminConsolePage defaultSection="audit" />
              </RoleGuard>
            }
          />
          <Route
            path="admin/assignments"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <AdminConsolePage defaultSection="assignments" />
              </RoleGuard>
            }
          />
          <Route
            path="admin/ml"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <AdminML />
              </RoleGuard>
            }
          />
          <Route
            path="admin/timetable"
            element={
              <RoleGuard allowedRoles={['admin']}>
                <CoordinatorTimetable />
              </RoleGuard>
            }
          />

          {/* Shared / Shortcut Routes */}
          <Route path="notifications" element={<StudentNotifications />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="pressure" element={<PressurePage />} />
          <Route path="notices" element={<NoticesDispatcher />} />
          <Route
            path="notices/new"
            element={
              <RoleGuard allowedRoles={['faculty', 'trainer', 'coordinator', 'admin']}>
                <ComposeNotice />
              </RoleGuard>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
