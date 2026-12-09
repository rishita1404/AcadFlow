import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { courseApi, facultyApi, attendanceApi } from '../../api/endpoints.js';
import { invalidateAttendanceQueries, getLocalDateStr } from '../../utils/format.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { openOrDownloadBlob } from '../../utils/nativeFiles.js';
import { ArrowLeftRight, RotateCcw, X } from 'lucide-react';

export default function FacultyAttendanceUpload() {
  const { id: courseIdParam } = useParams();
  const qc = useQueryClient();
  const isMobile = useIsMobile();

  const [selectedCourseId, setSelectedCourseId] = useState(courseIdParam || '');
  const [sessionDate, setSessionDate] = useState(() => getLocalDateStr());
  const [activeTab, setActiveTab] = useState('direct'); // 'direct' | 'excel'

  // Direct marking state
  const [studentStatuses, setStudentStatuses] = useState({});
  const [bulkUndoStatuses, setBulkUndoStatuses] = useState(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSavingDirect, setIsSavingDirect] = useState(false);
  const [directSuccessMessage, setDirectSuccessMessage] = useState(null);
  const [directErrorMessage, setDirectErrorMessage] = useState(null);

  // Excel / CSV upload state
  const [file, setFile] = useState(null);
  const [changeReason, setChangeReason] = useState('');
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [uploadErrorMessage, setUploadErrorMessage] = useState(null);

  // Phase 5: Preview warnings & Undo state
  const [previewData, setPreviewData] = useState(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewErrorMessage, setPreviewErrorMessage] = useState(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [undoResult, setUndoResult] = useState(null);
  const [undoErrorMessage, setUndoErrorMessage] = useState(null);
  const [lastCommittedBatchId, setLastCommittedBatchId] = useState(null);

  // Load courses list for faculty
  const { data: rawCourses = [] } = useQuery({
    queryKey: ['faculty-courses-upload'],
    queryFn: () =>
      facultyApi
        .getCourses()
        .then(r => r.data?.items || (Array.isArray(r.data) ? r.data : []))
        .catch(() => []),
  });
  const courses = Array.isArray(rawCourses) ? rawCourses : rawCourses?.items || [];
  const activeCourseId = selectedCourseId ? Number(selectedCourseId) : courses.length > 0 ? courses[0].id : null;

  // Load course details
  const { data: courseDetail } = useQuery({
    queryKey: ['course-detail-upload', activeCourseId],
    queryFn: () => courseApi.getCourse(activeCourseId).then(r => r.data),
    enabled: !!activeCourseId,
  });

  // Load attendance data for this course & session date
  const {
    data: dateAttendanceData,
    isLoading: isLoadingDateAttendance,
    refetch: refetchDateAttendance,
  } = useQuery({
    queryKey: ['course-date-attendance', activeCourseId, sessionDate],
    queryFn: () => attendanceApi.getDateAttendance(activeCourseId, sessionDate).then(r => r.data),
    enabled: !!activeCourseId && !!sessionDate,
  });

  // Sync loaded roster records into local state
  useEffect(() => {
    if (dateAttendanceData?.records) {
      const map = {};
      dateAttendanceData.records.forEach(r => {
        map[r.student_id] = r.status === 'absent' ? 'absent' : 'present';
      });
      setStudentStatuses(map);
      setDirectSuccessMessage(null);
      setDirectErrorMessage(null);
    } else if (courseDetail?.students) {
      // Default all enrolled to present
      const map = {};
      courseDetail.students.forEach(s => {
        const sid = s.student_id || s.id;
        map[sid] = 'present';
      });
      setStudentStatuses(map);
    }
  }, [dateAttendanceData, courseDetail]);

  // Student list from query or course detail
  const studentList = useMemo(() => {
    if (dateAttendanceData?.records && dateAttendanceData.records.length > 0) {
      return dateAttendanceData.records;
    }
    if (courseDetail?.students && courseDetail.students.length > 0) {
      return courseDetail.students.map(s => ({
        student_id: s.student_id || s.id,
        roll_no: s.roll_no,
        name: s.name,
        status: 'present',
      }));
    }
    return [];
  }, [dateAttendanceData, courseDetail]);

  // Filtered students based on search query
  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return studentList;
    const q = searchQuery.toLowerCase();
    return studentList.filter(
      s =>
        (s.roll_no && s.roll_no.toLowerCase().includes(q)) ||
        (s.name && s.name.toLowerCase().includes(q))
    );
  }, [studentList, searchQuery]);

  // Toggle student status (Present <-> Absent)
  function handleToggleStatus(studentId) {
    setBulkUndoStatuses(null);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
    setStudentStatuses(prev => {
      const current = prev[studentId] || 'present';
      return {
        ...prev,
        [studentId]: current === 'present' ? 'absent' : 'present',
      };
    });
  }

  // Bulk: Mark All Present
  function handleMarkAllPresent() {
    setBulkUndoStatuses({ ...studentStatuses });
    const next = {};
    studentList.forEach(s => {
      next[s.student_id] = 'present';
    });
    setStudentStatuses(next);
  }

  // Bulk: Mark All Absent
  function handleMarkAllAbsent() {
    setBulkUndoStatuses({ ...studentStatuses });
    const next = {};
    studentList.forEach(s => {
      next[s.student_id] = 'absent';
    });
    setStudentStatuses(next);
  }

  function handleUndoBulk() {
    if (!bulkUndoStatuses) return;
    setStudentStatuses(bulkUndoStatuses);
    setBulkUndoStatuses(null);
  }

  // Save Direct Attendance (One-Click)
  async function handleSaveDirectAttendance() {
    if (!activeCourseId) return;
    setIsSavingDirect(true);
    setDirectSuccessMessage(null);
    setDirectErrorMessage(null);

    const records = studentList.map(s => ({
      student_id: s.student_id,
      status: studentStatuses[s.student_id] || 'present',
    }));

    try {
      const res = await attendanceApi.directMark({
        course_id: activeCourseId,
        session_date: sessionDate,
        records,
      });
      setDirectSuccessMessage(
        res.data?.message ||
          `Attendance successfully recorded for ${sessionDate}! Present: ${presentCount}, Absent: ${absentCount}.`
      );
      invalidateAttendanceQueries(qc);
      refetchDateAttendance();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setDirectErrorMessage(
        typeof detail === 'string'
          ? detail
          : detail?.message || 'Failed to save attendance. Please try again.'
      );
    } finally {
      setIsSavingDirect(false);
    }
  }

  // Download Templates
  async function handleDownloadExcelTemplate() {
    try {
      const res = await attendanceApi.downloadExcelTemplate(activeCourseId, sessionDate);
      await openOrDownloadBlob(
        new Blob([res.data]),
        `attendance_template_${courseDetail?.code || 'course'}_${sessionDate}.xlsx`
      );
    } catch {
      alert('Failed to download Excel template.');
    }
  }

  async function handleDownloadCsvTemplate() {
    try {
      const res = await attendanceApi.downloadTemplate(activeCourseId, sessionDate);
      await openOrDownloadBlob(
        new Blob([res.data]),
        `attendance_template_${courseDetail?.code || 'course'}_${sessionDate}.csv`
      );
    } catch {
      alert('Failed to download CSV template.');
    }
  }

  function handleClearFile() {
    handleFileSelected(null);
    const deskInput = document.getElementById('faculty-file-input');
    if (deskInput) deskInput.value = '';
    const mobInput = document.getElementById('mobile-faculty-file-input');
    if (mobInput) mobInput.value = '';
  }

  // File Selection and Automatic Preview Validation (Phase 5)
  async function handleFileSelected(selectedFile) {
    setFile(selectedFile);
    setUploadResult(null);
    setUploadErrorMessage(null);
    setUndoResult(null);
    setUndoErrorMessage(null);
    setPreviewErrorMessage(null);
    if (!selectedFile || !activeCourseId) {
      setPreviewData(null);
      return;
    }
    setIsPreviewing(true);
    try {
      const res = await facultyApi.previewUpload(activeCourseId, selectedFile);
      setPreviewData(res.data);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setPreviewErrorMessage(
        typeof detail === 'string'
          ? detail
          : detail?.message || 'Failed to generate file preview. Check file format.'
      );
    } finally {
      setIsPreviewing(false);
    }
  }

  // Direct File Upload with Batch Tracking
  async function handleDirectFileUpload(e) {
    e.preventDefault();
    if (!file || !activeCourseId) return;

    setIsUploadingFile(true);
    setUploadErrorMessage(null);
    setUploadResult(null);
    setUndoResult(null);
    setUndoErrorMessage(null);

    try {
      const res = await attendanceApi.uploadFile(activeCourseId, file, changeReason);
      setUploadResult(res.data);
      if (res.data?.batch_id) {
        setLastCommittedBatchId(res.data.batch_id);
      }
      invalidateAttendanceQueries(qc);
      refetchDateAttendance();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setUploadErrorMessage(
        typeof detail === 'string'
          ? detail
          : detail?.message || 'Attendance upload failed. Check file format and columns.'
      );
    } finally {
      setIsUploadingFile(false);
    }
  }

  // Undo Upload Action (Phase 5)
  async function handleUndoUpload(batchId = null) {
    if (!activeCourseId) return;
    setIsUndoing(true);
    setUndoErrorMessage(null);
    setUndoResult(null);

    try {
      const targetBatch = batchId || lastCommittedBatchId;
      const res = await facultyApi.undoUpload(activeCourseId, targetBatch);
      setUndoResult(res.data);
      setUploadResult(null);
      setLastCommittedBatchId(null);
      invalidateAttendanceQueries(qc);
      refetchDateAttendance();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setUndoErrorMessage(
        typeof detail === 'string'
          ? detail
          : detail?.message || 'Failed to undo attendance upload.'
      );
    } finally {
      setIsUndoing(false);
    }
  }

  // Compute counts
  const totalCount = studentList.length;
  const presentCount = studentList.filter(s => (studentStatuses[s.student_id] || 'present') === 'present').length;
  const absentCount = totalCount - presentCount;
  const presentPct = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;

  if (isMobile) {
    const absentees = studentList.filter((s) => (studentStatuses[s.student_id] || 'present') === 'absent');
    const selectedCourse = courses.find((c) => c.id === activeCourseId);

    return (
      <div style={{ fontSize: 15, paddingBottom: 76 }}>
        {/* Compact Flat Register Header */}
        <div className="mob-reg-header" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h1 className="mob-reg-title" style={{ fontSize: 20 }}>Attendance Register</h1>
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'direct' ? 'excel' : 'direct')}
              style={{
                minHeight: 36, padding: '0 10px', borderRadius: 8,
                border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-900)', fontSize: 13, fontWeight: 600,
              }}
            >
              {activeTab === 'direct' ? 'CSV Upload' : 'Register'}
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 6 }}>
            <div
              style={{
                position: 'relative',
                minWidth: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                padding: '8px 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--ink-900)',
                fontSize: 14,
                fontWeight: 600,
              }}
              className="mob-tap"
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                {selectedCourse ? `${selectedCourse.code} · ${selectedCourse.name}` : 'Select course'}
              </span>
              <span aria-hidden="true" style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0 }}>▾</span>
              <select
                aria-label="Select course"
                value={activeCourseId || ''}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  opacity: 0,
                  cursor: 'pointer',
                  fontSize: 15,
                }}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.code} · {c.name}</option>
                ))}
              </select>
            </div>
            <input
              type="date"
              aria-label="Session date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="mob-tap"
              style={{
                padding: '8px 8px', borderRadius: 8,
                border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-900)', fontSize: 13,
              }}
            />
          </div>

          {activeTab === 'direct' && (
            <>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search roll no or name…"
                className="mob-tap"
                style={{
                  width: '100%', padding: '8px 10px', borderRadius: 8,
                  border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-900)', fontSize: 14, boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  className="mob-tap"
                  style={{
                    flex: 1, whiteSpace: 'nowrap', padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--surface)', color: 'var(--ink-900)', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  All present
                </button>
                <button
                  type="button"
                  onClick={handleMarkAllAbsent}
                  className="mob-tap"
                  style={{
                    flex: 1, whiteSpace: 'nowrap', padding: '0 10px', borderRadius: 8, border: '1px solid var(--crit-fg)',
                    background: 'var(--crit-bg)', color: 'var(--crit-fg)', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  All absent
                </button>
                {bulkUndoStatuses && (
                  <button
                    type="button"
                    onClick={handleUndoBulk}
                    className="mob-tap"
                    aria-label="Undo bulk change"
                    style={{
                      padding: '0 12px', whiteSpace: 'nowrap', borderRadius: 8, border: '1px solid var(--ink-900)',
                      background: 'var(--ink-900)', color: 'var(--on-dark)', fontSize: 13, fontWeight: 700,
                      display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer',
                    }}
                  >
                    <RotateCcw size={13} aria-hidden="true" /> Undo
                  </button>
                )}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Tap any row to switch P / A.
              </div>
            </>
          )}
        </div>

        {activeTab === 'direct' ? (
          <>
            {directSuccessMessage && (
              <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, background: 'var(--ok-bg)', color: 'var(--on-dark)', fontWeight: 600, fontSize: 14 }}>
                {directSuccessMessage}
              </div>
            )}
            {directErrorMessage && (
              <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, background: 'var(--crit-bg)', color: 'var(--crit-fg)', fontWeight: 600, fontSize: 14 }}>
                {directErrorMessage}
              </div>
            )}

            {isLoadingDateAttendance ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 15 }}>Loading roster…</div>
            ) : (
              <div className="mob-reg-list" style={{ borderTop: 'none' }}>
                {filteredStudents.map((s) => {
                  const st = studentStatuses[s.student_id] || 'present';
                  const isPresent = st === 'present';
                  return (
                    <button
                      key={s.student_id}
                      type="button"
                      onClick={() => handleToggleStatus(s.student_id)}
                      className={`mob-reg-att-row ${isPresent ? '' : 'is-absent'}`}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{s.roll_no}</div>
                        <div style={{ fontSize: 15, fontWeight: isPresent ? 600 : 700, color: 'var(--ink-900)' }}>{s.name}</div>
                      </div>
                      <span className={`mob-pa-mark ${isPresent ? 'is-present' : 'is-absent'}`} aria-label={isPresent ? 'Present' : 'Absent'}>
                        {isPresent ? 'P' : 'A'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Slim always-visible Save bar above bottom nav */}
            <div className="mob-slim-save-bar">
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>
                <span>{presentCount} P</span>
                <span style={{ color: 'var(--text-muted)', margin: '0 6px' }}>·</span>
                <span style={{ color: absentCount > 0 ? 'var(--crit-fg)' : 'var(--text-muted)' }}>{absentCount} A</span>
              </div>
              <button
                type="button"
                disabled={isSavingDirect || totalCount === 0}
                onClick={() => setConfirmSaveOpen(true)}
                className="mob-slim-save-btn"
              >
                {isSavingDirect ? 'Saving…' : 'Review & Save'}
              </button>
            </div>

            {/* Absentees Confirmation Bottom Sheet */}
            {confirmSaveOpen && (
              <div className="mob-sheet-backdrop" onClick={() => setConfirmSaveOpen(false)}>
                <div
                  className="mob-sheet"
                  role="dialog"
                  aria-label="Confirm attendance"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="mob-sheet-handle" />
                  <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 19, fontWeight: 700, color: 'var(--ink-900)', margin: '0 0 4px' }}>
                    Confirm Attendance
                  </h2>
                  <div style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 12 }}>
                    {selectedCourse?.code || 'Course'} · {sessionDate} · {presentCount} Present, {absentCount} Absent
                  </div>

                  <div style={{ maxHeight: '40dvh', overflowY: 'auto', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', marginBottom: 14 }}>
                    {absentees.length === 0 ? (
                      <div style={{ padding: '14px 4px', fontSize: 15, color: 'var(--ink-900)' }}>
                        No absentees — all {totalCount} students marked Present.
                      </div>
                    ) : (
                      <>
                        <div style={{ padding: '10px 4px 4px', fontSize: 13, fontWeight: 700, color: 'var(--crit-fg)' }}>
                          Absentees ({absentees.length})
                        </div>
                        {absentees.map((a) => (
                          <div key={a.student_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 4px', borderTop: '1px solid var(--border)', fontSize: 15 }}>
                            <span style={{ fontWeight: 600, color: 'var(--ink-900)' }}>{a.name}</span>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text-muted)' }}>{a.roll_no}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      type="button"
                      disabled={isSavingDirect}
                      onClick={async () => {
                        setConfirmSaveOpen(false);
                        await handleSaveDirectAttendance();
                      }}
                      className="mob-primary-btn"
                    >
                      {isSavingDirect ? 'Saving…' : 'Confirm & Save Attendance'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSaveOpen(false)}
                      className="mob-tap"
                      style={{
                        width: '100%', borderRadius: 'var(--radius-pill)', border: '1px solid var(--border)',
                        background: 'var(--surface)', color: 'var(--ink-900)', fontSize: 15, fontWeight: 600, cursor: 'pointer',
                      }}
                    >
                      Back to Register
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{ paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink-900)' }}>Upload Attendance CSV / Excel</div>
            <input
              id="mobile-faculty-file-input"
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
              className="mob-tap"
              style={{ fontSize: 14 }}
            />
            {file && (
              <>
                <button
                  type="button"
                  disabled={isUploadingFile}
                  onClick={() => handleConfirmUpload && handleConfirmUpload()}
                  className="mob-primary-btn"
                >
                  {isUploadingFile ? 'Uploading…' : `Upload ${file.name}`}
                </button>
                <button
                  type="button"
                  onClick={handleClearFile}
                  aria-label="Remove uploaded file"
                  className="mob-btn-secondary"
                  style={{ color: 'var(--crit-fg)', borderColor: 'var(--crit-fg)' }}
                >
                  <X size={16} /> Remove file
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', paddingBottom: 48, color: 'var(--text)' }}>
      {/* Breadcrumb & Navigation */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
          <Link to="/faculty/home" style={{ color: 'var(--accent)', textDecoration: 'none' }}>
            Home
          </Link>{' '}
          /{' '}
          <Link
            to={`/faculty/courses/${activeCourseId}`}
            style={{ color: 'var(--accent)', textDecoration: 'none' }}
          >
            {courseDetail?.code || 'Course'}
          </Link>{' '}
          / Attendance Manager
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 26,
                fontWeight: 700,
                color: 'var(--ink-900)',
                margin: 0,
              }}
            >
              Mark & Upload Class Attendance
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4, margin: '4px 0 0 0' }}>
              Select a date, tick circles for Present, or upload an Excel spreadsheet. Saves immediately with zero verification steps.
            </p>
          </div>

          {/* Course Selector Dropdown */}
          {courses.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>
                Course:
              </span>
              <select
                value={activeCourseId || ''}
                onChange={e => setSelectedCourseId(Number(e.target.value))}
                style={{
                  padding: '8px 16px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {courses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Top Configuration Bar: Date Picker & Two Options Tabs */}
      <div
        style={{
          background: 'var(--surface)',
          borderRadius: 'var(--radius-card)',
          padding: '16px 20px',
          border: '1px solid var(--border)',
          marginBottom: 24,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          boxShadow: 'var(--shadow-card)',
        }}
      >
        {/* Date Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-900)' }}>
            Session Date:
          </label>
          <input
            type="date"
            value={sessionDate}
            onChange={e => setSessionDate(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: 'var(--radius-input)',
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: 14,
              fontWeight: 600,
            }}
          />
          <button
            onClick={() => setSessionDate(getLocalDateStr())}
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-pill)',
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            Today
          </button>
          {dateAttendanceData?.is_recorded && (
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--on-dark)',
                background: 'var(--ok-bg)',
                padding: '4px 10px',
                borderRadius: 'var(--radius-pill)',
              }}
            >
              ✓ Recorded
            </span>
          )}
        </div>

        {/* 2 Options Switcher Tabs */}
        <div
          style={{
            display: 'inline-flex',
            background: 'var(--bg)',
            padding: 4,
            borderRadius: 'var(--radius-pill)',
            border: '1px solid var(--border)',
          }}
        >
          <button
            onClick={() => setActiveTab('direct')}
            style={{
              padding: '8px 20px',
              borderRadius: 'var(--radius-pill)',
              border: 'none',
              background: activeTab === 'direct' ? 'var(--surface)' : 'transparent',
              color: activeTab === 'direct' ? 'var(--ink-900)' : 'var(--text-muted)',
              fontWeight: activeTab === 'direct' ? 700 : 500,
              fontSize: 13,
              cursor: 'pointer',
              boxShadow: activeTab === 'direct' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.15s ease',
            }}
          >
            <span style={{ fontSize: 16 }}>⚪</span>
            Option 1: Direct Mark (Checklist)
          </button>
          <button
            onClick={() => setActiveTab('excel')}
            style={{
              padding: '8px 20px',
              borderRadius: 'var(--radius-pill)',
              border: 'none',
              background: activeTab === 'excel' ? 'var(--surface)' : 'transparent',
              color: activeTab === 'excel' ? 'var(--ink-900)' : 'var(--text-muted)',
              fontWeight: activeTab === 'excel' ? 700 : 500,
              fontSize: 13,
              cursor: 'pointer',
              boxShadow: activeTab === 'excel' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.15s ease',
            }}
          >
            <span style={{ fontSize: 16 }}>📊</span>
            Option 2: Excel File Upload
          </button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* OPTION 1: Direct Mark with Tick Circle */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'direct' && (
        <div
          style={{
            background: 'var(--surface)',
            borderRadius: 'var(--radius-card)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-card)',
            overflow: 'hidden',
          }}
        >
          {/* Direct Mark Header & Toolbar */}
          <div
            style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 16,
              background: 'var(--surface)',
            }}
          >
            <div>
              <h2
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 18,
                  fontWeight: 700,
                  color: 'var(--ink-900)',
                  margin: 0,
                }}
              >
                Roster Checklist — {courseDetail?.name || 'Course'}
              </h2>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                Check the tick circle for <strong>Present</strong>, uncheck for <strong>Absent</strong>.
              </div>
            </div>

            {/* Live Attendance Stats Pills */}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div
                style={{
                  padding: '6px 14px',
                  background: 'var(--ok-bg)',
                  color: 'var(--on-dark)',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                ✓ {presentCount} Present ({presentPct}%)
              </div>
              <div
                style={{
                  padding: '6px 14px',
                  background: 'var(--crit-bg)',
                  color: 'var(--crit-fg)',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                ✕ {absentCount} Absent
              </div>
            </div>
          </div>

          {/* Quick Actions & Search Bar */}
          <div
            style={{
              padding: '14px 24px',
              background: 'var(--bg)',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            {/* Search Input */}
            <div style={{ minWidth: 260, flex: '1 1 260px', maxWidth: 400 }}>
              <input
                type="text"
                placeholder="Search student by name or roll number..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-input)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Bulk Toggle Buttons */}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={handleMarkAllPresent}
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--ok-fg)',
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>✓</span> Mark All Present
              </button>
              <button
                onClick={handleMarkAllAbsent}
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--crit-fg)',
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>✕</span> Mark All Absent
              </button>
            </div>
          </div>

          {/* Feedback Alerts */}
          {directSuccessMessage && (
            <div
              style={{
                margin: '16px 24px 0 24px',
                padding: '12px 16px',
                background: 'var(--ok-bg)',
                border: '1px solid var(--ok-bg)',
                borderRadius: 'var(--radius-input)',
                color: 'var(--on-dark)',
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span>🎉</span>
              <div>{directSuccessMessage}</div>
            </div>
          )}
          {directErrorMessage && (
            <div
              style={{
                margin: '16px 24px 0 24px',
                padding: '12px 16px',
                background: 'var(--crit-bg)',
                border: '1px solid var(--crit-fg)',
                borderRadius: 'var(--radius-input)',
                color: 'var(--crit-fg)',
                fontSize: 13,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span>⚠️</span>
              <div>{directErrorMessage}</div>
            </div>
          )}

          {/* Roster Table with Tick Circles */}
          <div style={{ maxHeight: 520, overflowY: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'left',
                fontSize: 13,
              }}
            >
              <thead
                style={{
                  background: 'var(--bg)',
                  position: 'sticky',
                  top: 0,
                  borderBottom: '1px solid var(--border)',
                  zIndex: 2,
                }}
              >
                <tr>
                  <th style={{ padding: '12px 20px', width: 90, color: 'var(--ink-900)', fontWeight: 700 }}>
                    Status
                  </th>
                  <th style={{ padding: '12px 16px', width: 140, color: 'var(--ink-900)', fontWeight: 700 }}>
                    Roll No
                  </th>
                  <th style={{ padding: '12px 16px', color: 'var(--ink-900)', fontWeight: 700 }}>
                    Student Name
                  </th>
                  <th style={{ padding: '12px 20px', width: 140, color: 'var(--ink-900)', fontWeight: 700 }}>
                    Current State
                  </th>
                </tr>
              </thead>
              <tbody>
                {isLoadingDateAttendance ? (
                  <tr>
                    <td colSpan={4} style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
                      Loading enrolled students for {sessionDate}...
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
                      No students found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map(student => {
                    const isPresent = (studentStatuses[student.student_id] || 'present') === 'present';
                    return (
                      <tr
                        key={student.student_id}
                        onClick={() => handleToggleStatus(student.student_id)}
                        style={{
                          borderBottom: '1px solid var(--border)',
                          background: isPresent ? 'var(--surface)' : 'var(--crit-bg)',
                          cursor: 'pointer',
                          transition: 'background 0.12s ease',
                        }}
                      >
                        {/* Interactive Tick Circle */}
                        <td style={{ padding: '10px 20px' }}>
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleToggleStatus(student.student_id);
                            }}
                            title={isPresent ? 'Click to mark Absent' : 'Click to mark Present'}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: '50%',
                              border: isPresent ? '2px solid var(--ok-fg)' : '2px solid var(--risk-fg, #dc2626)',
                              background: isPresent ? 'var(--ok-fg)' : 'var(--risk-bg, #fee2e2)',
                              color: isPresent ? '#ffffff' : 'var(--risk-fg, #dc2626)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 16,
                              fontWeight: 900,
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                              outline: 'none',
                              padding: 0,
                            }}
                          >
                            {isPresent ? '✓' : '✕'}
                          </button>
                        </td>

                        {/* Roll Number */}
                        <td style={{ padding: '10px 16px', fontWeight: 700, color: 'var(--ink-900)', fontFamily: 'monospace' }}>
                          {student.roll_no}
                        </td>

                        {/* Name */}
                        <td style={{ padding: '10px 16px', color: 'var(--text)', fontWeight: 600 }}>
                          {student.name}
                        </td>

                        {/* State Pill */}
                        <td style={{ padding: '10px 20px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 12px',
                              borderRadius: 'var(--radius-pill)',
                              fontSize: 11,
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              letterSpacing: 0.5,
                              background: isPresent ? 'var(--ok-bg)' : 'var(--crit-bg)',
                              color: isPresent ? 'var(--on-dark)' : 'var(--crit-fg)',
                              border: `1px solid ${isPresent ? 'var(--ok-bg)' : 'var(--crit-fg)'}`,
                            }}
                          >
                            {isPresent ? 'Present' : 'Absent'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Sticky Bottom Save Bar (Instant One-Click Save) */}
          <div
            style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border)',
              background: 'var(--surface)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Session: <strong>{sessionDate}</strong> &bull; Total Enrolled: <strong>{totalCount}</strong> students &bull; Ready to record.
            </div>

            <button
              onClick={handleSaveDirectAttendance}
              disabled={isSavingDirect || totalCount === 0}
              style={{
                background: isSavingDirect ? 'var(--border)' : 'var(--accent)',
                color: isSavingDirect ? 'var(--text-muted)' : 'var(--on-dark)',
                border: 'none',
                padding: '12px 32px',
                borderRadius: 'var(--radius-pill)',
                fontSize: 14,
                fontWeight: 700,
                cursor: isSavingDirect || totalCount === 0 ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
              }}
            >
              {isSavingDirect ? 'Saving Attendance & Syncing Risk...' : `Save Attendance (${presentCount} Present, ${absentCount} Absent)`}
            </button>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* OPTION 2: Excel / CSV File Upload with Checkbox Template */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'excel' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 24 }}>
          {/* Card 1: Download Improved Template */}
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: 'var(--radius-card)',
              padding: 28,
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 'var(--radius-pill)',
                  background: 'var(--bg)',
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--accent)',
                  marginBottom: 12,
                }}
              >
                <span>📥</span> Step 1: Pre-formatted Roster Template
              </div>
              <h2
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: 20,
                  fontWeight: 700,
                  color: 'var(--ink-900)',
                  margin: '0 0 10px 0',
                }}
              >
                Download Spreadsheet Template
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.5, marginBottom: 20 }}>
                Includes all enrolled students for <strong>{courseDetail?.name || 'this course'}</strong> pre-filled with the selected date (<code>{sessionDate}</code>). The Excel template features a built-in <strong>Present/Absent dropdown</strong> and supports checkbox-style values (<code>TRUE/FALSE</code>, <code>1/0</code>, <code>P/A</code>, <code>✓/✕</code>).
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                onClick={handleDownloadExcelTemplate}
                style={{
                  background: 'var(--accent)',
                  color: 'var(--on-dark)',
                  border: 'none',
                  padding: '12px 20px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <span>📊</span> Download Excel Template (.XLSX)
              </button>
              <button
                onClick={handleDownloadCsvTemplate}
                style={{
                  background: 'var(--bg)',
                  color: 'var(--ink-900)',
                  border: '1px solid var(--border)',
                  padding: '10px 20px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <span>📄</span> Download CSV Template (.CSV)
              </button>
            </div>
          </div>

          {/* Card 2: Direct File Upload (Zero Verification Steps) */}
          <div
            style={{
              background: 'var(--surface)',
              borderRadius: 'var(--radius-card)',
              padding: 28,
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 10px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--ok-bg)',
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--on-dark)',
                marginBottom: 12,
              }}
            >
              <span>⚡</span> Step 2: Instant Upload & Save
            </div>
            <h2
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 20,
                fontWeight: 700,
                color: 'var(--ink-900)',
                margin: '0 0 10px 0',
              }}
            >
              Upload Completed Sheet
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>
              Drop your completed Excel or CSV file. It records attendance and synchronizes student risk meters immediately without any intermediate verification steps.
            </p>

            <form onSubmit={handleDirectFileUpload}>
              {/* Dropzone */}
              <div
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) handleFileSelected(e.dataTransfer.files[0]);
                }}
                onClick={() => document.getElementById('faculty-file-input').click()}
                style={{
                  border: `2px dashed ${file ? 'var(--ok-fg)' : 'var(--border)'}`,
                  borderRadius: 'var(--radius-input)',
                  padding: '28px 16px',
                  textAlign: 'center',
                  background: file ? 'var(--ok-bg)' : 'var(--bg)',
                  marginBottom: 16,
                  cursor: 'pointer',
                  transition: 'border 0.2s ease',
                }}
              >
                <input
                  id="faculty-file-input"
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  style={{ display: 'none' }}
                  onChange={e => {
                    if (e.target.files?.[0]) handleFileSelected(e.target.files[0]);
                  }}
                />
                <div style={{ fontSize: 32, marginBottom: 6 }}>{file ? '📄' : '☁️'}</div>
                {file ? (
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-900)' }}>
                      {file.name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ok-fg)', marginTop: 2 }}>
                      {(file.size / 1024).toFixed(1)} KB &bull; {isPreviewing ? 'Validating & checking warnings...' : 'Ready to save'}
                    </div>
                    <button
                      type="button"
                      aria-label="Remove uploaded file"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClearFile();
                      }}
                      style={{
                        marginTop: 10,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '5px 12px',
                        borderRadius: 'var(--radius-pill)',
                        border: '1px solid var(--crit-fg)',
                        background: 'var(--surface)',
                        color: 'var(--crit-fg)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <X size={14} /> Remove file
                    </button>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-900)' }}>
                      Click to choose or drag &amp; drop Excel / CSV here
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      Accepts .xlsx, .xls, .csv
                    </div>
                  </div>
                )}
              </div>

              {/* Preview Status & Validation Warnings (Phase 5) */}
              {isPreviewing && (
                <div style={{ padding: '10px 14px', background: 'var(--bg)', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, textAlign: 'center' }}>
                  Scanning file for unknown IDs, duplicate sessions, and abnormal patterns...
                </div>
              )}

              {previewErrorMessage && (
                <div style={{ padding: '10px 14px', background: 'var(--crit-bg)', border: '1px solid var(--crit-fg)', borderRadius: 'var(--radius-input)', color: 'var(--crit-fg)', fontSize: 12, fontWeight: 600, marginBottom: 16 }}>
                  ⚠️ {previewErrorMessage}
                </div>
              )}

              {previewData && (
                <div style={{ marginBottom: 16 }}>
                  {/* Warning Box */}
                  {previewData.warning_messages && previewData.warning_messages.length > 0 && (
                    <div
                      style={{
                        padding: '12px 16px',
                        background: 'var(--warn-bg)',
                        border: '1px solid var(--warn-fg)',
                        borderRadius: 'var(--radius-input)',
                        color: 'var(--warn-fg)',
                        marginBottom: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                        <span>⚠️</span> Upload Warnings Detected ({previewData.warning_messages.length})
                      </div>
                      <ul style={{ margin: 0, paddingLeft: 20, fontSize: 12, lineHeight: 1.5 }}>
                        {previewData.warning_messages.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Preview Summary Pills */}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, fontWeight: 600, background: 'var(--surface)', border: '1px solid var(--border)', padding: '3px 10px', borderRadius: 'var(--radius-pill)', color: 'var(--text)' }}>
                      Total rows: {previewData.total_rows}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 600, background: 'var(--ok-bg)', color: 'var(--on-dark)', padding: '3px 10px', borderRadius: 'var(--radius-pill)' }}>
                      ✓ Valid: {previewData.valid_rows}
                    </span>
                    {previewData.quarantined_rows > 0 && (
                      <span style={{ fontSize: 11, fontWeight: 600, background: 'var(--crit-bg)', color: 'var(--crit-fg)', padding: '3px 10px', borderRadius: 'var(--radius-pill)' }}>
                        ✕ Quarantined: {previewData.quarantined_rows}
                      </span>
                    )}
                    {previewData.sessions_to_create > 0 && (
                      <span style={{ fontSize: 11, fontWeight: 600, background: 'var(--bg)', border: '1px solid var(--accent)', color: 'var(--accent)', padding: '3px 10px', borderRadius: 'var(--radius-pill)' }}>
                        + {previewData.sessions_to_create} session(s)
                      </span>
                    )}
                    {previewData.leave_approved_count > 0 && (
                      <span style={{ fontSize: 11, fontWeight: 700, background: 'var(--ok-bg)', color: 'var(--on-dark)', padding: '3px 10px', borderRadius: 'var(--radius-pill)' }}>
                        {previewData.leave_approved_count} absent student{previewData.leave_approved_count === 1 ? ' has' : 's have'} approved leave and will count as present.
                      </span>
                    )}
                  </div>
                  {Array.isArray(previewData.diffs) && previewData.diffs.some(d => d.leave_type) && (
                    <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {previewData.diffs.filter(d => d.leave_type).slice(0, 8).map((d, idx) => (
                        <div key={idx} style={{ fontSize: 12, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span>{d.roll_no} ({d.date})</span>
                          <span style={{ fontSize: 11, fontWeight: 700, background: 'var(--ok-bg)', color: 'var(--on-dark)', padding: '1px 8px', borderRadius: 'var(--radius-pill)' }}>
                            {d.leave_type}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Optional Reason / Notes */}
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                  Audit Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Regular lecture attendance upload"
                  value={changeReason}
                  onChange={e => setChangeReason(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-input)',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text)',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Upload Error Banner */}
              {uploadErrorMessage && (
                <div
                  style={{
                    padding: '10px 14px',
                    background: 'var(--crit-bg)',
                    border: '1px solid var(--crit-fg)',
                    borderRadius: 'var(--radius-input)',
                    color: 'var(--crit-fg)',
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: 16,
                  }}
                >
                  ⚠️ {uploadErrorMessage}
                </div>
              )}

              {/* Undo Result Banner */}
              {undoResult && (
                <div
                  style={{
                    padding: '12px 16px',
                    background: 'var(--surface)',
                    border: '1px solid var(--accent)',
                    borderRadius: 'var(--radius-input)',
                    color: 'var(--ink-900)',
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 16,
                  }}
                >
                  ↩️ {undoResult.message || 'Upload reverted successfully! Previous records restored.'}
                </div>
              )}

              {/* Undo Error Banner */}
              {undoErrorMessage && (
                <div
                  style={{
                    padding: '10px 14px',
                    background: 'var(--crit-bg)',
                    border: '1px solid var(--crit-fg)',
                    borderRadius: 'var(--radius-input)',
                    color: 'var(--crit-fg)',
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: 16,
                  }}
                >
                  ⚠️ {undoErrorMessage}
                </div>
              )}

              {/* Upload Success Banner with Undo Action */}
              {uploadResult && (
                <div
                  style={{
                    padding: '14px 16px',
                    background: 'var(--ok-bg)',
                    border: '1px solid var(--ok-bg)',
                    borderRadius: 'var(--radius-input)',
                    color: 'var(--on-dark)',
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 16,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      🎉 Attendance uploaded successfully!
                      <div style={{ fontSize: 12, fontWeight: 400, marginTop: 4 }}>
                        <strong>{uploadResult.processed}</strong> records processed,{' '}
                        <strong>{uploadResult.sessions_created}</strong> session(s) created,{' '}
                        <strong>{uploadResult.error_count}</strong> errors.
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUndoUpload(uploadResult.batch_id)}
                      disabled={isUndoing}
                      style={{
                        background: 'var(--surface)',
                        border: '1px solid var(--crit-fg)',
                        color: 'var(--crit-fg)',
                        padding: '6px 14px',
                        borderRadius: 'var(--radius-pill)',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: isUndoing ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                      }}
                    >
                      <span>↩️</span> {isUndoing ? 'Reverting upload...' : 'Undo Upload'}
                    </button>
                  </div>
                </div>
              )}

              {/* One-Click Upload & Save Button */}
              <button
                type="submit"
                disabled={!file || isUploadingFile || isPreviewing}
                style={{
                  width: '100%',
                  background: !file || isUploadingFile || isPreviewing ? 'var(--border)' : 'var(--accent)',
                  color: !file || isUploadingFile || isPreviewing ? 'var(--text-muted)' : 'var(--on-dark)',
                  border: 'none',
                  padding: '12px 24px',
                  borderRadius: 'var(--radius-pill)',
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: !file || isUploadingFile || isPreviewing ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                {isUploadingFile ? 'Uploading & Saving Attendance...' : 'Upload & Save Attendance'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
