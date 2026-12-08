
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import AppShell from '../layouts/AppShell.jsx';
import LandingPage from '../pages/LandingPage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';
import ProfilePage from '../pages/ProfilePage.jsx';
import CircularsFeedPage from '../pages/CircularsFeedPage.jsx';
import CircularRegisterPage from '../pages/CircularRegisterPage.jsx';
import AdminConsolePage from '../pages/admin/AdminConsolePage.jsx';

// Student Pages
import StudentHome from '../pages/student/StudentHome.jsx';
import StudentCourseDetail from '../pages/student/StudentCourseDetail.jsx';
import StudentCalendar from '../pages/student/StudentCalendar.jsx';
import StudentTimetable from '../pages/student/StudentTimetable.jsx';
import StudentTasks from '../pages/student/StudentTasks.jsx';
import StudentAssignmentDetail from '../pages/student/StudentAssignmentDetail.jsx';
import StudentRisk from '../pages/student/StudentRisk.jsx';
import StudentNotifications from '../pages/student/StudentNotifications.jsx';
import StudentPreferences from '../pages/student/StudentPreferences.jsx';
import StudentNotices from '../pages/student/StudentNotices.jsx';
import StudentAttendance from '../pages/student/StudentAttendance.jsx';
import StudentLeave from '../pages/student/StudentLeave.jsx';

// Legacy / Shared Pages
import AttendancePage from '../pages/AttendancePage.jsx';
import PressurePage from '../pages/PressurePage.jsx';

// Faculty Pages
import FacultyHome from '../pages/faculty/FacultyHome.jsx';
import FacultyCourseDetail from '../pages/faculty/FacultyCourseDetail.jsx';
import FacultyAttendanceUpload from '../pages/faculty/FacultyAttendanceUpload.jsx';
import FacultyAtRisk from '../pages/faculty/FacultyAtRisk.jsx';
import FacultyAssignments from '../pages/faculty/FacultyAssignments.jsx';
import FacultyMentees from '../pages/faculty/FacultyMentees.jsx';
import FacultyMenteeDetail from '../pages/faculty/FacultyMenteeDetail.jsx';
import FacultySections from '../pages/faculty/FacultySections.jsx';
import FacultyTimetable from '../pages/faculty/FacultyTimetable.jsx';
import FacultyLeaveInbox from '../pages/faculty/FacultyLeaveInbox.jsx';

// Coordinator Pages
import CoordinatorSummary from '../pages/coordinator/CoordinatorSummary.jsx';
import CoordinatorDeadlines from '../pages/coordinator/CoordinatorDeadlines.jsx';
import CoordinatorStudents from '../pages/coordinator/CoordinatorStudents.jsx';
import CoordinatorTeachers from '../pages/coordinator/CoordinatorTeachers.jsx';
import CoordinatorTimetable from '../pages/coordinator/CoordinatorTimetable.jsx';
import CoordinatorTimetableEditor from '../pages/coordinator/CoordinatorTimetableEditor.jsx';
import DeanCondonationQueue from '../pages/dean/DeanCondonationQueue.jsx';
import DeanTrends from '../pages/dean/DeanTrends.jsx';

// Admin Pages
import AdminDashboard from '../pages/admin/AdminDashboard.jsx';
import AdminRiskConfig from '../pages/admin/AdminRiskConfig.jsx';
import AdminUsers from '../pages/admin/AdminUsers.jsx';
import AdminAuditLog from '../pages/admin/AdminAuditLog.jsx';
import AdminML from '../pages/admin/AdminML.jsx';

// Notices Pages
import ComposeNotice from '../pages/notices/ComposeNotice.jsx';
import StaffNotices from '../pages/notices/StaffNotices.jsx';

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
  if (!isLoggedIn) return <LandingPage />;
  if (activeRole === 'student') return <Navigate to="/student/home" replace />;
  if (activeRole === 'faculty' || activeRole === 'trainer' || activeRole === 'mentor') return <Navigate to="/faculty/home" replace />;
  if (activeRole === 'coordinator') return <Navigate to="/coordinator/summary" replace />;
  if (activeRole === 'admin') return <Navigate to="/admin" replace />;
  return <LandingPage />;
}

export default function AppRouter() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}
