import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { courseApi, facultyApi, assignmentApi, noticeApi, submissionApi } from '../../api/endpoints.js';
import apiClient from '../../api/client.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import DeadlineCollisionWarning from '../../components/DeadlineCollisionWarning.jsx';
import { formatSubmittedAt, formatShortDate, parseAssignmentAttachment, buildAssignmentDescription } from '../../utils/format.js';
import { openOrDownloadBlob } from '../../utils/nativeFiles.js';
import { Plus, Edit3, X, FileText } from 'lucide-react';

export default function FacultyAssignments() {
  const isMobile = useIsMobile();
  const { id } = useParams();
  const courseId = Number(id);
  const queryClient = useQueryClient();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [excuseModalOpen, setExcuseModalOpen] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [excuseReason, setExcuseReason] = useState('');
  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [gradeValue, setGradeValue] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [gradeError, setGradeError] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('assignment');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [graceHours, setGraceHours] = useState(48);
  const [weight, setWeight] = useState(10);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [editingAssignmentId, setEditingAssignmentId] = useState(null);
  const [collisionWarning, setCollisionWarning] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  // Fetch course info
  const { data: course } = useQuery({
    queryKey: ['course-detail', courseId],
    queryFn: () => courseApi.getCourse(courseId).then(r => r.data),
    enabled: !!courseId,
  });

  // Fetch assignments
  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['course-assignments', courseId],
    queryFn: () => facultyApi.getAssignments(courseId).then(r => r.data || []),
    enabled: !!courseId,
  });

  const activeAssignment = selectedAssignment || (assignments.length > 0 ? assignments[0] : null);

  // Fetch submissions for active assignment
  const { data: submissions = [] } = useQuery({
    queryKey: ['assignment-submissions', activeAssignment?.id],
    queryFn: () => facultyApi.getSubmissions(activeAssignment?.id).then(r => r.data || []),
    enabled: !!activeAssignment?.id,
  });

  // Create Assignment Mutation
  const createMutation = useMutation({
    mutationFn: (payload) => facultyApi.createAssignment(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course-assignments', courseId] });
      queryClient.invalidateQueries({ queryKey: ['forecast'] });
      setCreateModalOpen(false);
      setEditingAssignmentId(null);
      setTitle('');
      setKind('assignment');
      setDescription('');
      setDueDate('');
      setWeight(10);
      setCollisionWarning(null);
      setSaveError('');
    },
    onError: (err) => {
      const detail = err?.response?.data?.detail;
      setSaveError(typeof detail === 'string' ? detail : 'Failed to publish assignment. Please check all fields.');
    },
  });

  // Update Assignment Mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => assignmentApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['course-assignments', courseId] });
      queryClient.invalidateQueries({ queryKey: ['forecast'] });
      setCreateModalOpen(false);
      setEditingAssignmentId(null);
      setTitle('');
      setKind('assignment');
      setDescription('');
      setDueDate('');
      setWeight(10);
      setCollisionWarning(null);
      setSaveError('');
    },
    onError: (err) => {
      const detail = err?.response?.data?.detail;
      setSaveError(typeof detail === 'string' ? detail : 'Failed to update assignment.');
    },
  });

  // Excuse Submission Mutation
  const excuseMutation = useMutation({
    mutationFn: ({ subId, reason }) => facultyApi.excuseSubmission(subId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries(['assignment-submissions', activeAssignment?.id]);
      setExcuseModalOpen(false);
      setExcuseReason('');
      setSelectedSubmission(null);
    },
  });

  // Grade Submission Mutation
  const gradeMutation = useMutation({
    mutationFn: ({ subId, grade, feedback }) =>
      submissionApi.grade(subId, { grade, feedback }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignment-submissions', activeAssignment?.id] });
      setGradeModalOpen(false);
      setGradeValue('');
      setGradeFeedback('');
      setGradeError('');
      setSelectedSubmission(null);
    },
    onError: (err) => {
      const detail = err?.response?.data?.detail;
      setGradeError(typeof detail === 'string' ? detail : 'Failed to send grade.');
    },
  });

  function handleOpenGrade(sub) {
    setSelectedSubmission(sub);
    setGradeValue(sub.grade || '');
    setGradeFeedback(sub.feedback || '');
    setGradeError('');
    setGradeModalOpen(true);
  }

  function handleGradeSubmit(e) {
    e.preventDefault();
    if (!selectedSubmission || !gradeValue.trim()) {
      setGradeError('Please enter a grade or marks.');
      return;
    }
    gradeMutation.mutate({
      subId: selectedSubmission.id,
      grade: gradeValue.trim(),
      feedback: gradeFeedback.trim() || null,
    });
  }

  async function checkCollision(dueVal, assignmentId = null) {
    if (!dueVal || !courseId) {
      setCollisionWarning(null);
      return;
    }
    try {
      const res = await assignmentApi.collisionPreview({
        course_id: courseId,
        proposed_due_at: dueVal,
        assignment_id: assignmentId,
      });
      setCollisionWarning(res.data);
    } catch {
      setCollisionWarning(null);
    }
  }

  function handleOpenCreate() {
    setEditingAssignmentId(null);
    setTitle('');
    setKind('assignment');
    setDescription('');
    setAttachmentUrl('');
    setAttachmentName('');
    setPdfError('');
    setDueDate('');
    setGraceHours(48);
    setWeight(10);
    setCollisionWarning(null);
    setSaveError('');
    setCreateModalOpen(true);
  }

  function handleOpenEdit(assignment) {
    if (!assignment) return;
    const parsed = parseAssignmentAttachment(assignment.description || '');
    setEditingAssignmentId(assignment.id);
    setTitle(assignment.title || '');
    setKind(assignment.kind || 'assignment');
    setDescription(parsed.text);
    setAttachmentName(parsed.attachmentName);
    setAttachmentUrl(parsed.attachmentUrl);
    setPdfError('');
    const rawDue = assignment.due_at || assignment.due_date;
    const dt = rawDue ? new Date(rawDue).toISOString().slice(0, 16) : '';
    setDueDate(dt);
    setGraceHours(assignment.grace_hours ?? 48);
    setWeight(assignment.weight || 10);
    setSaveError('');
    setCreateModalOpen(true);
    if (dt) checkCollision(dt, assignment.id);
  }

  async function handleOpenAttachment(url, filename) {
    try {
      const cleanPath = url.startsWith('/api/v1') ? url.replace('/api/v1', '') : url;
      const res = await apiClient.get(cleanPath, { responseType: 'blob' });
      await openOrDownloadBlob(res.data, filename || 'assignment.pdf', { inline: true });
    } catch {
      // Fallback: open directly if blob fetch fails
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async function handleOpenSubmissionFile(sub) {
    try {
      const res = await submissionApi.getFileBlob(sub.id);
      await openOrDownloadBlob(res.data, sub.file_name || 'submission.pdf', { inline: true });
    } catch (err) {
      window.alert(err?.response?.data?.detail || 'Submitted file is not available for download.');
    }
  }

  function handleSaveAssignment(e) {
    e.preventDefault();
    setSaveError('');
    if (!title.trim() || !dueDate) {
      setSaveError('Please provide both a title and a due date.');
      return;
    }
    const finalDescription = buildAssignmentDescription(description, attachmentName, attachmentUrl);
    const payload = {
      course_id: courseId,
      title: title.trim(),
      kind,
      description: finalDescription || null,
      due_at: new Date(dueDate).toISOString(),
      grace_hours: Number(graceHours),
      is_published: true,
    };
    if (editingAssignmentId) {
      updateMutation.mutate({ id: editingAssignmentId, payload });
    } else {
      createMutation.mutate(payload);
    }
  }

  function handleExcuseSubmit(e) {
    e.preventDefault();
    if (!selectedSubmission || !excuseReason.trim()) return;
    excuseMutation.mutate({
      subId: selectedSubmission.id,
      reason: excuseReason.trim(),
    });
  }

  const filteredSubmissions = submissions.filter(s => {
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    return true;
  });

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">Assignments</h1>
            <div className="mob-reg-sub">{course?.code || 'Course'} · {assignments.length} posted</div>
          </div>
          <button type="button" className="mob-btn-primary" style={{ minHeight: 40, padding: '0 14px', flexShrink: 0 }} onClick={handleOpenCreate}>
            <Plus size={16} /> New
          </button>
        </div>

        {assignments.length === 0 ? (
          <div className="mob-empty" style={{ marginTop: 12 }}>No assignments posted yet.</div>
        ) : (
          <>
            <div className="mob-segmented" role="tablist" aria-label="Select assignment" style={{ marginTop: 8 }}>
              {assignments.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="tab"
                  aria-selected={activeAssignment?.id === a.id}
                  className={`mob-seg-btn ${activeAssignment?.id === a.id ? 'is-active' : ''}`}
                  onClick={() => setSelectedAssignment(a)}
                >
                  {a.title}
                </button>
              ))}
            </div>

            {activeAssignment && (() => {
              const parsedActive = parseAssignmentAttachment(activeAssignment.description || '');
              return (
                <div className="mob-action-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{activeAssignment.title}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                      Due {formatShortDate(activeAssignment.due_at || activeAssignment.due_date)} · Grace {activeAssignment.grace_hours ?? 48}h
                    </div>
                    {parsedActive.attachmentUrl && (
                      <button
                        type="button"
                        onClick={() => handleOpenAttachment(parsedActive.attachmentUrl, parsedActive.attachmentName)}
                        style={{
                          marginTop: 6,
                          padding: '4px 10px',
                          borderRadius: 'var(--radius-pill)',
                          border: '1px solid var(--border)',
                          background: 'var(--bg)',
                          color: 'var(--accent)',
                          fontSize: 12,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          cursor: 'pointer',
                        }}
                      >
                        <FileText size={13} /> {parsedActive.attachmentName}
                      </button>
                    )}
                  </div>
                  <button type="button" className="mob-btn-secondary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }} onClick={() => handleOpenEdit(activeAssignment)}>
                    <Edit3 size={14} /> Edit
                  </button>
                </div>
              );
            })()}

            <div style={{ margin: '8px 0' }}>
              <select
                aria-label="Filter submissions by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="mob-select"
              >
                <option value="ALL">All submissions ({submissions.length})</option>
                <option value="submitted">Submitted</option>
                <option value="late">Late</option>
                <option value="missed">Missed</option>
                <option value="excused">Excused</option>
              </select>
            </div>

            <div className="mob-reg-list">
              {filteredSubmissions.length === 0 ? (
                <div className="mob-empty">No submissions match this status.</div>
              ) : (
                filteredSubmissions.map((s) => (
                  <div key={s.id} className="mob-reg-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-900)' }}>
                        {s.student_name || `Student #${s.student_id}`}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        {s.roll_no || ''} · {s.status} {s.submitted_at ? `· ${formatSubmittedAt(s.submitted_at)}` : ''}
                      </div>
                      {s.notes && (
                        <div style={{ fontSize: 12, color: 'var(--ink-900)', marginTop: 4 }}>{s.notes}</div>
                      )}
                      {s.has_file && (
                        <button
                          type="button"
                          onClick={() => handleOpenSubmissionFile(s)}
                          style={{
                            marginTop: 6, padding: '4px 10px', borderRadius: 'var(--radius-pill)',
                            border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--accent)',
                            fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer',
                          }}
                        >
                          <FileText size={13} /> {s.file_name || 'View File'}
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0, alignItems: 'flex-end' }}>
                      {s.grade && (
                        <span style={{ fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: 'var(--ok-bg)', color: 'var(--on-dark)' }}>
                          Grade: {s.grade}
                        </span>
                      )}
                      <button
                        type="button"
                        className="mob-btn-secondary"
                        style={{ minHeight: 36, padding: '0 12px' }}
                        onClick={() => handleOpenGrade(s)}
                      >
                        {s.grade ? 'Edit Grade' : 'Grade'}
                      </button>
                      {(s.status === 'missed' || s.status === 'late') && (
                        <button
                          type="button"
                          className="mob-btn-secondary"
                          style={{ minHeight: 36, padding: '0 12px' }}
                          onClick={() => { setSelectedSubmission(s); setExcuseModalOpen(true); }}
                        >
                          Excuse
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {createModalOpen && (
          <div className="mob-sheet-backdrop" onClick={() => setCreateModalOpen(false)}>
            <div className="mob-sheet" role="dialog" aria-label="Assignment form" onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>
                  {editingAssignmentId ? 'Edit Assignment' : 'New Assignment'}
                </h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setCreateModalOpen(false)}>
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleSaveAssignment} style={{ display: 'grid', gap: 10 }}>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Assignment title" className="mob-input" required />
                <select value={kind} onChange={(e) => setKind(e.target.value)} className="mob-select">
                  <option value="assignment">Assignment</option>
                  <option value="lab">Lab File</option>
                  <option value="quiz">Quiz / Review</option>
                  <option value="project">Project</option>
                </select>
                <input
                  type="datetime-local"
                  value={dueDate}
                  onChange={(e) => { setDueDate(e.target.value); checkCollision(e.target.value, editingAssignmentId); }}
                  className="mob-input"
                  required
                />
                {collisionWarning && <DeadlineCollisionWarning warning={collisionWarning} />}
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Instructions (optional)" className="mob-textarea" />
                {saveError && <div style={{ fontSize: 13, color: 'var(--crit-fg)' }}>{saveError}</div>}
                <button type="submit" className="mob-btn-primary" disabled={createMutation.isPending || updateMutation.isPending}>
                  {editingAssignmentId ? 'Save Changes' : 'Publish Assignment'}
                </button>
              </form>
            </div>
          </div>
        )}

        {excuseModalOpen && selectedSubmission && (
          <div className="mob-sheet-backdrop" onClick={() => setExcuseModalOpen(false)}>
            <div className="mob-sheet" role="dialog" aria-label="Excuse submission" onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: '0 0 10px' }}>
                Excuse {selectedSubmission.student_name || `Student #${selectedSubmission.student_id}`}
              </h2>
              <form onSubmit={handleExcuseSubmit} style={{ display: 'grid', gap: 10 }}>
                <textarea value={excuseReason} onChange={(e) => setExcuseReason(e.target.value)} placeholder="Reason for excuse..." className="mob-textarea" required />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="mob-btn-secondary" style={{ flex: 1 }} onClick={() => setExcuseModalOpen(false)}>Cancel</button>
                  <button type="submit" className="mob-btn-primary" style={{ flex: 1 }} disabled={excuseMutation.isPending}>Confirm Excuse</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 40, color: 'var(--text)' }}>
      {/* Breadcrumb & Header */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
          <Link to="/faculty/home" style={{ color: 'var(--accent)', textDecoration: 'none' }}>Home</Link>
          {' '}/ <Link to={`/faculty/courses/${courseId}`} style={{ color: 'var(--accent)', textDecoration: 'none' }}>
            {course?.code || 'Course'}
          </Link> / Assignments & Submissions
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 700, color: 'var(--ink-900)', margin: 0 }}>
              Course Assignments & Submissions: {course?.name}
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
              Manage assignment specifications, 48-hour grace windows, and record audited excuses.
            </p>
          </div>
          <button
            onClick={handleOpenCreate}
            style={{
              background: 'var(--accent)', color: 'var(--on-dark)', border: 'none',
              padding: '10px 20px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600,
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            + New Assignment
          </button>
        </div>
      </div>

      {isLoading ? (
        <div style={{ maxWidth: 1440, margin: '0 auto' }}>
          <Skeleton height={200} style={{ marginBottom: 20 }} />
          <Skeleton height={400} />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 20 }}>
          {/* Left panel: List of assignments */}
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', border: '1px solid var(--border)', padding: 16, boxShadow: 'var(--shadow-card)' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 12 }}>
              Assignments ({assignments.length})
            </h3>
            {assignments.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>
                No assignments created yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {assignments.map(a => {
                  const isSelected = activeAssignment?.id === a.id;
                  return (
                    <div
                      key={a.id}
                      onClick={() => setSelectedAssignment(a)}
                      style={{
                        padding: '12px 14px', borderRadius: 'var(--radius-input)', cursor: 'pointer',
                        border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`,
                        background: isSelected ? 'var(--bg)' : 'var(--surface)',
                        transition: 'all 0.1s',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 14, color: isSelected ? 'var(--accent)' : 'var(--ink-900)' }}>
                        {a.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                        Due: {a.due_date ? new Date(a.due_date).toLocaleDateString() : 'No date'}
                      </div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <span style={{ fontSize: 10, background: 'var(--bg)', color: 'var(--text-muted)', padding: '2px 6px', borderRadius: 'var(--radius-pill)', fontWeight: 700, border: '1px solid var(--border)' }}>
                          Weight: {a.weight || 10}%
                        </span>
                        <span style={{ fontSize: 10, background: 'var(--ok-bg)', color: 'var(--on-dark)', padding: '2px 6px', borderRadius: 'var(--radius-pill)', fontWeight: 700 }}>
                          +{a.grace_hours || 48}h Grace
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right panel: Submissions Table */}
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', border: '1px solid var(--border)', padding: 20, boxShadow: 'var(--shadow-card)' }}>
            {activeAssignment ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                  <div>
                    <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', margin: 0 }}>
                      {activeAssignment.title}
                    </h2>
                    <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
                      {parseAssignmentAttachment(activeAssignment.description).text || 'No additional description provided.'}
                    </p>
                    {parseAssignmentAttachment(activeAssignment.description).attachmentUrl && (() => {
                      const { attachmentName: attName, attachmentUrl: attUrl } = parseAssignmentAttachment(activeAssignment.description);
                      return (
                        <button
                          type="button"
                          onClick={() => handleOpenAttachment(attUrl, attName)}
                          style={{
                            marginTop: 4,
                            padding: '5px 12px',
                            borderRadius: 'var(--radius-pill)',
                            border: '1px solid var(--border)',
                            background: 'var(--bg)',
                            color: 'var(--accent)',
                            fontSize: 12,
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            cursor: 'pointer',
                          }}
                        >
                          <FileText size={14} /> {attName}
                        </button>
                      );
                    })()}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      onClick={() => handleOpenEdit(activeAssignment)}
                      style={{
                        background: 'var(--bg)',
                        color: 'var(--accent)',
                        border: '1px solid var(--border)',
                        padding: '6px 14px',
                        borderRadius: 'var(--radius-pill)',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      <span>✏️</span> Edit
                    </button>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>Status:</span>
                    <select
                      value={statusFilter}
                      onChange={e => setStatusFilter(e.target.value)}
                      style={{ padding: '6px 12px', borderRadius: 'var(--radius-pill)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12 }}
                    >
                      <option value="ALL">All Submissions</option>
                      <option value="on_time">On Time</option>
                      <option value="late">Late (In Grace)</option>
                      <option value="missed">Missed</option>
                      <option value="excused">Excused</option>
                    </select>
                  </div>
                </div>

                {/* Submissions Table */}
                <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                    <thead style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)' }}>
                      <tr>
                        <th style={{ padding: '10px 14px', color: 'var(--text)', fontWeight: 600, whiteSpace: 'nowrap' }}>Student</th>
                        <th style={{ padding: '10px 14px', color: 'var(--text)', fontWeight: 600, whiteSpace: 'nowrap' }}>Version</th>
                        <th style={{ padding: '10px 14px', color: 'var(--text)', fontWeight: 600, whiteSpace: 'nowrap' }}>Status</th>
                        <th style={{ padding: '10px 14px', color: 'var(--text)', fontWeight: 600, whiteSpace: 'nowrap' }}>Submitted At</th>
                        <th style={{ padding: '10px 14px', color: 'var(--text)', fontWeight: 600, whiteSpace: 'nowrap' }}>Submitted Work</th>
                        <th style={{ padding: '10px 14px', color: 'var(--text)', fontWeight: 600, whiteSpace: 'nowrap' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSubmissions.length === 0 ? (
                        <tr>
                          <td colSpan="6" style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)' }}>
                            No student submissions found.
                          </td>
                        </tr>
                      ) : (
                        filteredSubmissions.map(sub => {
                          const isExcused = sub.status === 'excused';
                          const statusColor = sub.status === 'on_time' ? 'var(--on-dark)' : sub.status === 'late' ? 'var(--watch-fg)' : isExcused ? 'var(--accent)' : 'var(--crit-fg)';
                          const statusBg = sub.status === 'on_time' ? 'var(--ok-bg)' : sub.status === 'late' ? 'var(--watch-bg)' : isExcused ? 'var(--bg)' : 'var(--crit-bg)';

                          return (
                            <tr key={sub.id} style={{ borderBottom: '1px solid var(--border)' }}>
                              <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--ink-900)', whiteSpace: 'nowrap' }}>
                                <div>{sub.student_name || `Student #${sub.student_id}`}</div>
                                {sub.roll_no && (
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>{sub.roll_no}</div>
                                )}
                              </td>
                              <td style={{ padding: '10px 14px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                                v{sub.version || 1}
                              </td>
                              <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                                <span style={{ background: statusBg, color: statusColor, padding: '3px 10px', borderRadius: 'var(--radius-pill)', fontWeight: 700, fontSize: 11, textTransform: 'uppercase', whiteSpace: 'nowrap', display: 'inline-block' }}>
                                  {sub.status.replace('_', ' ')}
                                </span>
                              </td>
                              <td style={{ padding: '10px 14px', color: 'var(--text)', whiteSpace: 'nowrap' }}>
                                {formatSubmittedAt(sub.submitted_at)}
                              </td>
                              <td style={{ padding: '10px 14px', color: 'var(--text)', fontSize: 12 }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                                  {sub.has_file && (
                                    <button
                                      type="button"
                                      title={sub.file_name || 'View PDF'}
                                      onClick={() => handleOpenSubmissionFile(sub)}
                                      style={{
                                        padding: '5px 10px', borderRadius: 8,
                                        border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--accent)',
                                        fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer',
                                        maxWidth: 230, textAlign: 'left',
                                      }}
                                    >
                                      <FileText size={13} style={{ flexShrink: 0 }} />
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {sub.file_name || 'View PDF'}
                                      </span>
                                    </button>
                                  )}
                                  {sub.notes && (
                                    <div style={{ fontSize: 12, color: 'var(--ink-900)', maxWidth: 240, whiteSpace: 'pre-wrap' }}>
                                      {sub.notes}
                                    </div>
                                  )}
                                  {!sub.has_file && !sub.notes && (
                                    <span style={{ color: 'var(--text-muted)' }}>—</span>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap' }}>
                                  {sub.grade && (
                                    <span
                                      title={sub.feedback || undefined}
                                      style={{
                                        background: 'var(--ok-bg)',
                                        color: 'var(--on-dark)',
                                        padding: '3px 10px',
                                        borderRadius: 'var(--radius-pill)',
                                        fontSize: 11,
                                        fontWeight: 700,
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {sub.grade}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenGrade(sub)}
                                    style={{
                                      background: 'var(--accent)',
                                      color: 'var(--on-dark)',
                                      border: 'none',
                                      padding: '5px 12px',
                                      borderRadius: 'var(--radius-pill)',
                                      fontSize: 12,
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {sub.grade ? 'Edit Grade' : 'Send Grade'}
                                  </button>
                                  {!isExcused ? (
                                    <button
                                      type="button"
                                      onClick={() => { setSelectedSubmission(sub); setExcuseModalOpen(true); }}
                                      style={{
                                        background: 'var(--bg)', color: 'var(--accent)', border: '1px solid var(--border)',
                                        padding: '4px 12px', borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      Excuse
                                    </button>
                                  ) : (
                                    <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>Audited Excuse</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                Select an assignment on the left to inspect submissions.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Assignment Modal */}
      {createModalOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(13,27,42,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100,
        }}>
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-dialog)', padding: 24, width: 480, maxWidth: '90%', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', margin: '0 0 14px 0' }}>
              {editingAssignmentId ? 'Edit Course Assignment' : 'Create New Course Assignment'}
            </h3>
            <form onSubmit={handleSaveAssignment}>
              {saveError && (
                <div style={{ padding: '8px 12px', marginBottom: 12, borderRadius: 'var(--radius-input)', background: 'var(--crit-bg)', color: 'var(--crit-fg)', fontSize: 12, fontWeight: 600 }}>
                  {saveError}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lab Assignment 4: Binary Trees"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Type</label>
                  <select
                    value={kind}
                    onChange={e => setKind(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }}
                  >
                    <option value="assignment">Assignment</option>
                    <option value="lab file">Lab File</option>
                    <option value="review">Review</option>
                    <option value="exam">Exam</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Description</label>
                <textarea
                  rows={3}
                  placeholder="Instructions for students..."
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'var(--font-sans)' }}
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>
                  Assignment File / Brief (PDF, optional)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <label
                    style={{
                      background: 'var(--bg)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-input)',
                      padding: '8px 14px',
                      fontSize: 13,
                      color: 'var(--ink-900)',
                      fontWeight: 600,
                      cursor: uploadingPdf ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <FileText size={14} />
                    {uploadingPdf ? 'Uploading PDF…' : attachmentName ? attachmentName : 'Upload PDF'}
                    <input
                      id="faculty-assignment-pdf-input"
                      type="file"
                      accept="application/pdf,.pdf"
                      disabled={uploadingPdf}
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setPdfError('');
                        setUploadingPdf(true);
                        try {
                          const res = await noticeApi.uploadAttachment(file);
                          setAttachmentUrl(res.data.url);
                          setAttachmentName(res.data.filename || file.name);
                        } catch (err) {
                          const detail = err?.response?.data?.detail;
                          setPdfError(typeof detail === 'string' ? detail : 'Failed to upload PDF.');
                        } finally {
                          setUploadingPdf(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                  {attachmentName && (
                    <button
                      type="button"
                      aria-label="Remove file"
                      onClick={() => {
                        setAttachmentUrl('');
                        setAttachmentName('');
                        setPdfError('');
                        const el = document.getElementById('faculty-assignment-pdf-input');
                        if (el) el.value = '';
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-pill)',
                        border: '1px solid var(--crit-fg)',
                        background: 'var(--crit-bg)',
                        color: 'var(--crit-fg)',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <X size={14} /> Remove
                    </button>
                  )}
                </div>
                {pdfError ? (
                  <div style={{ fontSize: 12, color: 'var(--crit-fg)', marginTop: 4 }}>{pdfError}</div>
                ) : (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    Attach a question paper, rubric, or assignment PDF (max 5 MB).
                  </div>
                )}
              </div>

              {/* Deadline collision warning banner */}
              <DeadlineCollisionWarning
                preview={collisionWarning}
                onApplySuggestedDate={(dateStr) => {
                  const updated = `${dateStr}T23:59`;
                  setDueDate(updated);
                  checkCollision(updated, editingAssignmentId);
                }}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Due Date & Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={dueDate}
                    onChange={e => {
                      setDueDate(e.target.value);
                      checkCollision(e.target.value, editingAssignmentId);
                    }}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Grace Window (Hours)</label>
                  <input
                    type="number"
                    value={graceHours}
                    onChange={e => setGraceHours(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>Weight (%)</label>
                  <input
                    type="number"
                    value={weight}
                    onChange={e => setWeight(Number(e.target.value))}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{
                background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', padding: 10,
                fontSize: 12, color: 'var(--text-muted)', marginBottom: 16,
              }}>
                ℹ️ Publishing this assignment will automatically schedule student reminder notifications (-7d, -2d, -24h) and trigger deadline pressure indexing.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  style={{
                    background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)',
                    padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  style={{
                    background: 'var(--accent)', color: 'var(--on-dark)', border: 'none',
                    padding: '8px 20px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  {editingAssignmentId
                    ? (updateMutation.isPending ? 'Updating...' : 'Update Assignment')
                    : (createMutation.isPending ? 'Publishing...' : 'Publish Assignment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grade Submission Modal */}
      {gradeModalOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(13,27,42,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100,
        }}>
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-dialog)', padding: 24, width: 440, maxWidth: '90%', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', margin: '0 0 6px 0' }}>
              Send Grade to {selectedSubmission?.student_name || `Student #${selectedSubmission?.student_id}`}
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 14 }}>
              The grade and feedback will appear on the student&apos;s assignment page and send them an alert.
            </p>
            {gradeError && (
              <div style={{ padding: '8px 12px', marginBottom: 12, borderRadius: 'var(--radius-input)', background: 'var(--crit-bg)', color: 'var(--crit-fg)', fontSize: 12, fontWeight: 600 }}>
                {gradeError}
              </div>
            )}
            <form onSubmit={handleGradeSubmit}>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                  Grade / Marks (Required)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 92/100 or A"
                  value={gradeValue}
                  onChange={e => setGradeValue(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                  Feedback (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Comments on the student's work..."
                  value={gradeFeedback}
                  onChange={e => setGradeFeedback(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'var(--font-sans)' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setGradeModalOpen(false)}
                  style={{
                    background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)',
                    padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={gradeMutation.isPending}
                  style={{
                    background: 'var(--accent)', color: 'var(--on-dark)', border: 'none',
                    padding: '8px 20px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  {gradeMutation.isPending ? 'Sending...' : 'Send Grade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excuse Submission Modal */}
      {excuseModalOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(13,27,42,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100,
        }}>
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-dialog)', padding: 24, width: 440, maxWidth: '90%', border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', margin: '0 0 8px 0' }}>
              Excuse Assignment Submission
            </h3>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 14 }}>
              Excusing excludes this assignment from the student&apos;s missed-submission risk penalty. A permanent entry will be recorded in the audit log.
            </p>

            <form onSubmit={handleExcuseSubmit}>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
                  Audited Reason (Required)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Medical leave certificate verified by dean office"
                  value={excuseReason}
                  onChange={e => setExcuseReason(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setExcuseModalOpen(false)}
                  style={{
                    background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)',
                    padding: '8px 16px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={excuseMutation.isPending}
                  style={{
                    background: 'var(--accent)', color: 'var(--on-dark)', border: 'none',
                    padding: '8px 20px', borderRadius: 'var(--radius-pill)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  {excuseMutation.isPending ? 'Recording...' : 'Record Audited Excuse'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
