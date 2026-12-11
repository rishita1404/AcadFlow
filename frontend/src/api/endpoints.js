import apiClient from '../api/client';

// ── Auth ────────────────────────────────────────────────────────────────────
export const authApi = {
  login: (email, password) =>
    apiClient.post('/auth/login', { email, password }),
  me: () => apiClient.get('/me'),
};

// ── Dashboard ────────────────────────────────────────────────────────────────
export const dashboardApi = {
  getDashboard: () => apiClient.get('/me/dashboard'),
  getWarnings: () => apiClient.get('/me/warnings'),
  simulate: (course_id, miss_count) =>
    apiClient.post('/me/simulate', { course_id, miss_count }),
};

// ── Attendance ───────────────────────────────────────────────────────────────
export const attendanceApi = {
  getBuffer: (studentId, courseId) =>
    apiClient.get(`/attendance/students/${studentId}/courses/${courseId}/buffer`),
  getHistory: (studentId, courseId) =>
    apiClient.get(`/attendance/students/${studentId}/courses/${courseId}/history`),
  getCalendar: (year, month) =>
    apiClient.get(`/me/calendar/${year}/${month}`),
  uploadFile: (courseId, file, changeReason = null) => {
    const form = new FormData();
    form.append('file', file);
    form.append('course_id', courseId);
    if (changeReason) form.append('change_reason', changeReason);
    return apiClient.post(`/attendance/upload?course_id=${courseId}`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  downloadTemplate: (courseId, sessionDate = null) =>
    apiClient.get(`/attendance/upload/template?course_id=${courseId}${sessionDate ? `&session_date=${sessionDate}` : ''}`, {
      responseType: 'blob',
    }),
  downloadExcelTemplate: (courseId, sessionDate = null) =>
    apiClient.get(`/attendance/upload/template/excel?course_id=${courseId}${sessionDate ? `&session_date=${sessionDate}` : ''}`, {
      responseType: 'blob',
    }),
  preview: (courseId, file) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post(`/courses/${courseId}/attendance/preview`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  undo: (courseId, batchId = null) =>
    apiClient.post(`/courses/${courseId}/attendance/undo${batchId ? `?batch_id=${batchId}` : ''}`),
  getDateAttendance: (courseId, sessionDate) =>
    apiClient.get(`/attendance/courses/${courseId}/date/${sessionDate}`),
  directMark: (payload) =>
    apiClient.post('/attendance/direct-mark', payload),
  createSession: (payload) => apiClient.post('/attendance/sessions', payload),
  markSession: (sessionId, payload) =>
    apiClient.post(`/attendance/sessions/${sessionId}/mark`, payload),
};

// ── Holidays (Student-planned absences) ──────────────────────────────────────
export const holidayApi = {
  list: () => apiClient.get('/me/holidays'),
  mark: (holiday_date, reason) =>
    apiClient.post('/me/holidays', { holiday_date, reason }),
  delete: (holiday_date) => apiClient.delete(`/me/holidays/${holiday_date}`),
  unmark: (holiday_date) => apiClient.delete('/me/holidays/' + holiday_date),
  resetAll: () => apiClient.delete('/me/holidays'),
};

// ── Deadlines ────────────────────────────────────────────────────────────────
export const deadlineApi = {
  getDeadlines: (days = 30, include_past = false) =>
    apiClient.get(`/me/deadlines?days=${days}&include_past=${include_past}`),
  getPressureForecast: (year, month) =>
    apiClient.get(`/me/pressure-forecast/${year}/${month}`),
  getForecast: (monthStr) =>
    apiClient.get('/me/forecast', { params: { month: monthStr } }),
};

// ── Assignments ──────────────────────────────────────────────────────────────
export const assignmentApi = {
  list: (params = {}) => apiClient.get('/assignments', { params }),
  get: (id) => apiClient.get(`/assignments/${id}`),
  create: (payload) => apiClient.post('/assignments', payload),
  update: (id, payload) => apiClient.patch(`/assignments/${id}`, payload),
  delete: (id) => apiClient.delete(`/assignments/${id}`),
  collisionPreview: (payload) => apiClient.post('/assignments/collision-preview', payload),
};

// ── Submissions ──────────────────────────────────────────────────────────────
export const submissionApi = {
  list: (params = {}) => apiClient.get('/submissions', { params }),
  uploadFile: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiClient.post('/submissions/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  submit: (payload) => apiClient.post('/submissions', payload),
  grade: (submissionId, payload) =>
    apiClient.post(`/submissions/${submissionId}/grade`, payload),
  getFileBlob: (submissionId) =>
    apiClient.get(`/submissions/${submissionId}/file`, { responseType: 'blob' }),
};

// ── Notifications ────────────────────────────────────────────────────────────
export const notificationApi = {
  list: (params = {}) => apiClient.get('/notifications', { params }),
  unreadCount: () => apiClient.get('/notifications/unread-count'),
  markRead: (id) => apiClient.post(`/notifications/${id}/read`),
  markAllRead: () => apiClient.post('/notifications/read-all'),
  delete: (id) => apiClient.delete(`/notifications/${id}`),
  checkReminders: () => apiClient.post('/me/check-reminders'),
};

// ── Courses ───────────────────────────────────────────────────────────────────
export const courseApi = {
  getCourse: (id) => apiClient.get(`/courses/${id}`),
  list: (params = {}) => apiClient.get('/courses', { params }),
  get: (id) => apiClient.get(`/courses/${id}`),
  enrol: (courseId, payload) =>
    apiClient.post(`/courses/${courseId}/enrolments`, payload),
};

// ── Risk ──────────────────────────────────────────────────────────────────────
export const riskApi = {
  getStudentRisk: (studentId) => apiClient.get(`/risk/students/${studentId}`),
  getCourseRisk: (courseId, band) =>
    apiClient.get(`/risk/courses/${courseId}`, { params: band ? { band } : {} }),
  getConfig: () => apiClient.get('/risk/config'),
};

// ── Students ──────────────────────────────────────────────────────────────────
export const studentApi = {
  list: (params = {}) => apiClient.get('/students', { params }),
  get: (id) => apiClient.get(`/students/${id}`),
  getDashboard: () => apiClient.get('/me/dashboard'),
};

// ── Health ────────────────────────────────────────────────────────────────────
export const healthApi = {
  ping: () => apiClient.get('/health/'),
  ready: () => apiClient.get('/health/ready'),
};

// ── Preferences & Profile ─────────────────────────────────────────────────────
export const preferencesApi = {
  get: () => apiClient.get('/me/preferences'),
  update: (payload) => apiClient.put('/me/preferences', payload),
};

export const profileApi = {
  getProfile: () => apiClient.get('/me/profile'),
  updatePhone: (phone) => apiClient.patch('/me/profile', { phone }),
  changePassword: (payload) => apiClient.post('/me/change-password', payload),
  signOutAll: () => apiClient.post('/me/sign-out-all'),
};

// Leave Planner & Tasks
export const planApi = {
  projectLeavePlan: (planned_dates, course_id = null) =>
    apiClient.post('/me/plan/project', { planned_dates, ...(course_id ? { course_id } : {}) }),
};

export const tasksApi = {
  getMyTasks: (days = 60, course_id = null) =>
    apiClient.get('/me/tasks', { params: { days, ...(course_id ? { course_id } : {}) } }),
};

// Timetable
export const timetableApi = {
  getMyTimetable: () => apiClient.get('/timetable/me'),
  getVersions: (department_id = null) => apiClient.get('/timetable/versions', { params: department_id ? { department_id } : {} }),
  getVersionDetails: (version_id) => apiClient.get(`/timetable/versions/${version_id}`),
  createVersion: (payload) => apiClient.post('/timetable/versions', payload),
  restoreVersion: (version_id) => apiClient.post(`/timetable/versions/${version_id}/restore`),
  getSlots: (version_id) => apiClient.get('/timetable/slots', { params: { version_id } }),
  getRooms: (department_id = null) => apiClient.get('/timetable/rooms', { params: department_id ? { department_id } : {} }),
  createRoom: (payload) => apiClient.post('/timetable/rooms', payload),
  updateRoom: (room_id, payload) => apiClient.patch(`/timetable/rooms/${room_id}`, payload),
  deleteRoom: (room_id) => apiClient.delete(`/timetable/rooms/${room_id}`),
  getDraft: (department_id = null, semester_id = null) => apiClient.get('/timetable/draft', { params: { ...(department_id ? { department_id } : {}), ...(semester_id ? { semester_id } : {}) } }),
  saveDraft: (payload) => apiClient.put('/timetable/draft', payload),
  validateDraft: (payload) => apiClient.post('/timetable/draft/validate', payload),
  publishPreview: (payload) => apiClient.post('/timetable/publish-preview', payload),
  publish: (payload) => apiClient.post('/timetable/publish', payload),
  copyDay: (payload) => apiClient.post('/timetable/slots/copy-day', payload),
};

// Notices
export const noticeApi = {
  list: () => apiClient.get('/notices'),
  getMyNotices: () => apiClient.get('/notices/me'),
  get: (id) => apiClient.get(`/notices/${id}`),
  create: (payload) => apiClient.post('/notices', payload),
  previewAudience: (payload) => apiClient.post('/notices/audience/preview', payload),
  extractDeadlines: (payload) => apiClient.post('/notices/extract', payload),
  getRecipients: (id, statusFilter) => apiClient.get(`/notices/${id}/recipients`, { params: statusFilter ? { status_filter: statusFilter } : {} }),
  nudge: (id) => apiClient.post(`/notices/${id}/nudge`),
  update: (id, payload) => apiClient.patch(`/notices/${id}`, payload),
  withdraw: (id) => apiClient.delete(`/notices/${id}`),
  markSeen: (id) => apiClient.post(`/notices/${id}/seen`),
  markDone: (id) => apiClient.post(`/notices/${id}/done`),
  delete: (id) => apiClient.delete(`/notices/${id}`),
  getPresets: () => apiClient.get('/notices/presets'),
  savePreset: (payload) => apiClient.post('/notices/presets', payload),
  getRecentAudiences: () => apiClient.get('/notices/recent-audiences'),
  sendCorrection: (id, payload) => apiClient.post(`/notices/${id}/correction`, payload),
  getUnread: (id) => apiClient.get(`/notices/${id}/unread`),
  uploadAttachment: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiClient.post('/notices/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

// Faculty
export const facultyApi = {
  getCourses: () => apiClient.get('/courses'),
  getAtRisk: (courseId) => apiClient.get(`/risk/courses/${courseId}`),
  getMentees: () => apiClient.get('/mentor/students'),
  getMenteeDetail: (studentId) => apiClient.get(`/mentor/students/${studentId}`),
  getMenteeCourses: (studentId) => apiClient.get(`/mentor/students/${studentId}/courses`),
  getMenteeNotes: (studentId) => apiClient.get(`/mentor/students/${studentId}/notes`),
  addMenteeNote: (studentId, note) => apiClient.post(`/mentor/students/${studentId}/notes`, { note }),
  previewUpload: (courseId, file) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post(`/courses/${courseId}/attendance/preview`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  uploadAttendance: (courseId, file, changeReason = null) => {
    const form = new FormData();
    form.append('file', file);
    form.append('course_id', courseId);
    if (changeReason) form.append('change_reason', changeReason);
    return apiClient.post('/attendance/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  undoUpload: (courseId, batchId = null) =>
    apiClient.post(`/courses/${courseId}/attendance/undo${batchId ? `?batch_id=${batchId}` : ''}`),
  getNeedsAttention: (courseId = null) =>
    apiClient.get(`/faculty/needs-attention${courseId ? `?course_id=${courseId}` : ''}`),
  correctAttendance: (recordId, status, reason = '') =>
    apiClient.patch(`/attendance/records/${recordId}`, { status, reason }),
  getAssignments: (courseId) =>
    apiClient.get(`/assignments?course_id=${courseId}`),
  createAssignment: (payload) => apiClient.post('/assignments', payload),
  updateAssignment: (id, payload) => apiClient.patch(`/assignments/${id}`, payload),
  getSubmissions: (assignmentId) =>
    apiClient.get(`/submissions?assignment_id=${assignmentId}`),
  excuseSubmission: (submissionId, reason) =>
    apiClient.post(`/submissions/${submissionId}/excuse`, { reason }),
  excuseAssignmentForStudent: (assignmentId, studentId, reason) =>
    apiClient.post(`/submissions/assignments/${assignmentId}/students/${studentId}/excuse`, { reason }),
  nudgeStudent: (studentId, title, message) =>
    apiClient.post('/notifications', { user_id: studentId, title, message, type: 'warning' }),
};

// Coordinator
export const coordinatorApi = {
  getOverview: (department_id = null) =>
    apiClient.get('/coordinator/overview', { params: department_id ? { department_id } : {} }),
  getSummary: (department_id = null) =>
    apiClient.get('/coordinator/summary', { params: department_id ? { department_id } : {} }),
  getDeadlineLoad: (department_id = null) =>
    apiClient.get('/coordinator/deadline-load', { params: department_id ? { department_id } : {} }),
  getStudents: (params = {}) => apiClient.get('/coordinator/students', { params }),
  getStudentDetail: (id) => apiClient.get(`/coordinator/students/${id}`),
  getTeachers: (params = {}) => apiClient.get('/coordinator/teachers', { params }),
  getTeacherDetail: (id) => apiClient.get(`/coordinator/teachers/${id}`),
  getAtRisk: () => apiClient.get('/coordinator/at-risk'),
};

// Admin
export const adminApi = {
  getStats: () => apiClient.get('/admin/stats'),
  getUsers: (params = {}) => apiClient.get('/admin/users', { params }),
  createUser: (payload) => apiClient.post('/admin/users', payload),
  deleteUser: (userId) => apiClient.delete(`/admin/users/${userId}`),
  getMeta: () => apiClient.get('/admin/meta'),
  getCourses: () => apiClient.get('/admin/courses'),
  createCourse: (payload) => apiClient.post('/admin/courses', payload),
  deleteCourse: (courseId) => apiClient.delete(`/admin/courses/${courseId}`),
  getCourseEnrolments: (courseId) => apiClient.get(`/admin/courses/${courseId}/enrolments`),
  enrolStudent: (courseId, studentId) => apiClient.post(`/admin/courses/${courseId}/enrol`, { student_id: studentId }),
  unenrolStudent: (courseId, studentId) => apiClient.post(`/admin/courses/${courseId}/unenrol`, { student_id: studentId }),
  getAuditLogs: (params = {}) => apiClient.get('/admin/audit-logs', { params }),
  getRiskConfig: () => apiClient.get('/admin/risk-config'),
  updateRiskConfig: (payload) => apiClient.put('/admin/risk-config', payload),
};

export const adminConsoleApi = {
  getOverview: () => apiClient.get('/admin/overview'),
  getSystemHealth: () => apiClient.get('/admin/system-health'),
  getUsersPaged: (params) => apiClient.get('/admin/users/paged', { params }),
  getUserDetail: (id) => apiClient.get(`/admin/users/${id}/detail`),
  createUser: (payload) => apiClient.post('/admin/users/create', payload),
  updateUser: (id, payload) => apiClient.patch(`/admin/users/${id}`, payload),
  bulkUsers: (payload) => apiClient.post('/admin/users/bulk', payload),
  downloadUsersTemplate: () => apiClient.get('/admin/users/import/template', { responseType: 'blob' }),
  previewUsersCsv: (csv_text) => apiClient.post('/admin/users/import/preview', { csv_text }),
  commitUsersCsv: (csv_text) => apiClient.post('/admin/users/import/commit', { csv_text }),
  exportUsersCsv: (params) => apiClient.get('/admin/users/export', { params, responseType: 'blob' }),
  getDepartments: () => apiClient.get('/admin/departments'),
  createDepartment: (payload) => apiClient.post('/admin/departments', payload),
  updateDepartment: (id, payload) => apiClient.patch(`/admin/departments/${id}`, payload),
  deleteDepartment: (id) => apiClient.delete(`/admin/departments/${id}`),
  getCoursesPaged: (params) => apiClient.get('/admin/courses/paged', { params }),
  updateCourse: (id, payload) => apiClient.patch(`/admin/courses/${id}`, payload),
  getAssignmentsHub: () => apiClient.get('/admin/assignments-hub'),
  assignCourseStaff: (payload) => apiClient.post('/admin/course-staff', payload),
  revokeCourseStaff: (courseId, userId) => apiClient.delete(`/admin/course-staff/${courseId}/${userId}`),
  assignMentor: (mentorId, studentId) => apiClient.post('/admin/mentors', null, { params: { mentor_id: mentorId, student_id: studentId } }),
  revokeMentor: (mentorId, studentId) => apiClient.delete(`/admin/mentors/${mentorId}/students/${studentId}`),
  bulkMentorsCsv: (csv_text) => apiClient.post('/admin/mentors/bulk-csv', { csv_text }),
  getRooms: (params) => apiClient.get('/admin/rooms', { params }),
  createRoom: (payload) => apiClient.post('/admin/rooms', payload),
  updateRoom: (id, payload) => apiClient.patch(`/admin/rooms/${id}`, payload),
  deleteRoom: (id) => apiClient.delete(`/admin/rooms/${id}`),
  getPolicies: () => apiClient.get('/admin/policies'),
  previewPolicyImpact: (payload) => apiClient.post('/admin/policies/preview-impact', payload),
  updatePolicies: (payload) => apiClient.put('/admin/policies', payload),
  restorePolicy: (id) => apiClient.post(`/admin/policies/restore/${id}`),
  getCirculars: (params) => apiClient.get('/admin/circulars', { params }),
  getAuditLogsPaged: (params) => apiClient.get('/admin/audit-logs/paged', { params }),
  exportAuditLogsCsv: (params) => apiClient.get('/admin/audit-logs/export', { params, responseType: 'blob' }),
};

// Phase 2: Leave & Condonation
export const leaveApi = {
  submit: ({ medical_file, ...fields }) => {
    // Always use FormData so the backend receives the file when present
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        form.append(k, Array.isArray(v) ? JSON.stringify(v) : v);
      }
    });
    if (medical_file) form.append('medical_file', medical_file);
    return apiClient.post('/leave/requests', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getMyRequests: () => apiClient.get('/leave/my-requests'),
  getInbox: (params = {}) => apiClient.get('/leave/inbox', { params }),
  getDetail: (id) => apiClient.get(`/leave/requests/${id}`),
  decide: (id, data) => apiClient.post(`/leave/requests/${id}/decide`, data),
};

export const condonationApi = {
  recommend: (data) => apiClient.post('/condonation/recommend', data),
  getQueue: (params = {}) => apiClient.get('/condonation/queue', { params }),
  getMyRequests: () => apiClient.get('/condonation/my-requests'),
  decide: (id, data) => apiClient.post(`/condonation/${id}/decide`, data),
};

// Phase 3: Interventions
export const interventionApi = {
  create: (data) => apiClient.post('/interventions', data),
  getStudentInterventions: (studentId) => apiClient.get(`/interventions/students/${studentId}`),
  update: (id, data) => apiClient.patch(`/interventions/${id}`, data),
  getFollowUpsDue: (daysAhead = 7) => apiClient.get('/interventions/follow-ups-due', { params: { days_ahead: daysAhead } }),
};

// Phase 4: Department Trends & Dean Views
export const departmentApi = {
  getTrends: (departmentId, weeks = 8) =>
    apiClient.get(`/departments/${departmentId}/trends`, { params: { weeks } }),
  getMentorLoad: (departmentId) =>
    apiClient.get(`/departments/${departmentId}/mentor-load`),
  exportTrends: (departmentId, weeks = 8) =>
    apiClient.get(`/departments/${departmentId}/trends/export`, {
      params: { weeks },
      responseType: 'blob',
    }),
};

// Official Department-wise Circulars
export const circularsApi = {
  getMeta: () => apiClient.get('/circulars/meta'),
  preview: (payload) => apiClient.post('/circulars/preview', payload),
  create: (payload) => apiClient.post('/circulars', payload),
  getFeed: (params = {}) => apiClient.get('/circulars/feed', { params }),
  getRegister: (params = {}) => apiClient.get('/circulars/register', { params }),
  getDetail: (id) => apiClient.get(`/circulars/${id}`),
  markRead: (id) => apiClient.post(`/circulars/${id}/read`),
  update: (id, payload) => apiClient.patch(`/circulars/${id}`, payload),
  withdraw: (id) => apiClient.post(`/circulars/${id}/withdraw`),
};


