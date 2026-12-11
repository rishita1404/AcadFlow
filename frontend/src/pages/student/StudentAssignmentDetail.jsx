import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { assignmentApi, submissionApi } from '../../api/endpoints.js';
import apiClient from '../../api/client.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { formatSubmittedAt, formatRelativeTime, formatShortDate, parseAssignmentAttachment } from '../../utils/format.js';
import { openOrDownloadBlob } from '../../utils/nativeFiles.js';
import { Upload, CheckCircle2, AlertCircle, Clock, X, FileText } from 'lucide-react';

export default function StudentAssignmentDetail() {
  const isMobile = useIsMobile();
  const { id } = useParams();
  const assignmentId = Number(id);
  const qc = useQueryClient();

  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const { data: assignment, isLoading: loadingAssn } = useQuery({
    queryKey: ['assignment-detail', assignmentId],
    queryFn: () => assignmentApi.get(assignmentId).then(r => r.data),
  });

  const { data: submissions = [] } = useQuery({
    queryKey: ['assignment-submissions', assignmentId],
    queryFn: () => submissionApi.list({ assignment_id: assignmentId }).then(r => r.data.items || r.data).catch(() => []),
  });

  const hasSubmissionInput = Boolean(selectedFile || notes.trim());

  const submitMutation = useMutation({
    mutationFn: async () => {
      setErrorMsg('');
      if (!selectedFile && !notes.trim()) {
        throw new Error('Please select a file or enter submission notes before submitting.');
      }
      const trimmedNotes = notes.trim();
      let uploadedKey = null;
      let uploadedHash = null;
      if (selectedFile) {
        const upRes = await submissionApi.uploadFile(selectedFile);
        uploadedKey = upRes.data.file_key;
        uploadedHash = upRes.data.file_hash;
      }
      const payload = {
        assignment_id: assignmentId,
        file_key: uploadedKey,
        file_hash: uploadedHash,
        file_content: trimmedNotes || null,
      };
      const res = await submissionApi.submit(payload);
      return res.data;
    },
    onSuccess: (data) => {
      setReceipt({
        id: data.id,
        timestamp: data.submitted_at,
        fileHash: data.file_hash || '—',
        fileName: data.file_name || data.file_key || 'Notes submission',
      });
      setSelectedFile(null);
      setNotes('');
      qc.invalidateQueries({ queryKey: ['assignment-submissions', assignmentId] });
      qc.invalidateQueries({ queryKey: ['student-tasks-list'] });
    },
    onError: (err) => {
      setErrorMsg(err?.response?.data?.error?.message || err?.response?.data?.detail || err?.message || 'Submission failed');
    },
  });

  const handleOpenSubmittedFile = async (sub) => {
    try {
      const res = await submissionApi.getFileBlob(sub.id);
      await openOrDownloadBlob(res.data, sub.file_name || 'submission.pdf', { inline: true });
    } catch (err) {
      setErrorMsg(err?.response?.data?.detail || 'Could not open submitted file.');
    }
  };

  if (loadingAssn) {
    return (
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <Skeleton height={200} style={{ marginBottom: 20 }} />
        <Skeleton height={300} />
      </div>
    );
  }

  const dueRaw = assignment?.due_at || assignment?.due_date;
  const dueMs = dueRaw ? new Date(dueRaw).getTime() : null;
  const graceHours = assignment?.grace_hours ?? 48;
  const hardDeadlinePassed = dueMs != null && !Number.isNaN(dueMs) && nowMs > dueMs + graceHours * 3600 * 1000;
  const isGraceWindow = dueMs != null && !Number.isNaN(dueMs) && nowMs > dueMs && !hardDeadlinePassed;
  const isClosed = assignment?.is_active === false || hardDeadlinePassed;
  const hasSubmitted = submissions.some((s) => s.status && s.status !== 'missed');
  const displaySubmissions = hasSubmitted
    ? submissions.filter((s) => s.status !== 'missed')
    : submissions;

  if (isMobile) {
    const sortedSubs = [...displaySubmissions].sort((a, b) => {
      const ta = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
      const tb = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
      if (tb !== ta) return tb - ta;
      return (b.id || 0) - (a.id || 0);
    });
    const StatusIcon = hasSubmitted ? CheckCircle2 : isClosed ? AlertCircle : Clock;
    const statusLabel = hasSubmitted ? 'Submitted' : isClosed ? 'Closed' : isGraceWindow ? 'Grace Window' : 'Open';
    const statusColor = hasSubmitted ? 'var(--ok-fg)' : isClosed ? 'var(--crit-fg)' : isGraceWindow ? 'var(--watch-fg)' : 'var(--ok-fg)';

    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>Assignment #{assignment?.id}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 700, color: statusColor }}>
              <StatusIcon size={14} /> {statusLabel}
            </span>
          </div>
          <h1 className="mob-reg-title" style={{ marginTop: 4 }}>{assignment?.title}</h1>
          <div className="mob-reg-sub">
            Due {formatShortDate(dueRaw) || '—'} · Grace +{graceHours}h · Max 100
          </div>
        </div>

        <div style={{ padding: '12px 2px', borderBottom: '1px solid var(--border)', fontSize: 15, lineHeight: 1.55, color: 'var(--ink-900)' }}>
          {(() => {
            const parsed = parseAssignmentAttachment(assignment?.description);
            return (
              <>
                <div>{parsed.text || 'Implement the assigned problems and submit your solution documentation and code as a single PDF or ZIP archive.'}</div>
                {parsed.attachmentUrl && (
                  <button
                    type="button"
                    className="mob-btn-secondary"
                    style={{ marginTop: 10 }}
                    onClick={async () => {
                      try {
                        const cleanPath = parsed.attachmentUrl.startsWith('/api/v1') ? parsed.attachmentUrl.replace('/api/v1', '') : parsed.attachmentUrl;
                        const res = await apiClient.get(cleanPath, { responseType: 'blob' });
                        await openOrDownloadBlob(res.data, parsed.attachmentName || 'assignment.pdf', { inline: true });
                      } catch {
                        window.open(parsed.attachmentUrl, '_blank', 'noopener,noreferrer');
                      }
                    }}
                  >
                    <FileText size={16} /> {parsed.attachmentName || 'View Assignment PDF'}
                  </button>
                )}
              </>
            );
          })()}
        </div>

        {receipt && (
          <div className="mob-action-card" style={{ borderColor: 'var(--ok-fg)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700, color: 'var(--ok-fg)' }}>
              <CheckCircle2 size={18} /> Submission Receipt (REC-{receipt.id})
            </div>
            <div style={{ fontSize: 14, color: 'var(--ink-900)', marginTop: 6, overflowWrap: 'anywhere' }}>
              {receipt.fileName} · {formatSubmittedAt(receipt.timestamp)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, wordBreak: 'break-all' }}>
              Hash: {receipt.fileHash}
            </div>
          </div>
        )}

        {!isClosed && (
          <div className="mob-action-card">
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 17, fontWeight: 700, color: 'var(--ink-900)', margin: '0 0 12px' }}>
              Upload & Submit
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <label
                htmlFor="mobile-assignment-file"
                className="mob-btn-secondary"
                style={{ flex: 1, minWidth: 0, justifyContent: 'center', boxSizing: 'border-box' }}
              >
                <Upload size={16} style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedFile ? selectedFile.name : 'Choose PDF, ZIP, or TAR.GZ'}
                </span>
                <input
                  id="mobile-assignment-file"
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files?.[0]) setSelectedFile(e.target.files[0]);
                  }}
                />
              </label>
              {selectedFile && (
                <button
                  type="button"
                  aria-label="Remove file"
                  onClick={() => {
                    setSelectedFile(null);
                    const el = document.getElementById('mobile-assignment-file');
                    if (el) el.value = '';
                  }}
                  style={{
                    minHeight: 44,
                    minWidth: 44,
                    padding: '0 12px',
                    borderRadius: 'var(--radius-input)',
                    border: '1px solid var(--crit-fg)',
                    background: 'var(--crit-bg)',
                    color: 'var(--crit-fg)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <X size={16} /> Remove
                </button>
              )}
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Submission notes or link (optional if file selected)..."
              rows={3}
              className="mob-textarea"
              style={{ marginBottom: 12 }}
            />
            {errorMsg && (
              <div role="alert" style={{ color: 'var(--crit-fg)', background: 'var(--crit-bg)', padding: '8px 12px', borderRadius: 8, fontSize: 14, marginBottom: 12 }}>
                {errorMsg}
              </div>
            )}
            <button
              type="button"
              className="mob-btn-primary"
              style={{ width: '100%', opacity: submitMutation.isPending || !hasSubmissionInput ? 0.55 : 1 }}
              disabled={submitMutation.isPending || !hasSubmissionInput}
              onClick={() => {
                if (!hasSubmissionInput) {
                  setErrorMsg('Please select a file or enter submission notes before submitting.');
                  return;
                }
                submitMutation.mutate();
              }}
            >
              {submitMutation.isPending ? 'Uploading...' : 'Confirm Submission'}
            </button>
          </div>
        )}

        <div className="mob-reg-section-head">
          <h2 className="mob-reg-section-title">Version History</h2>
        </div>
        <div className="mob-reg-list">
          {sortedSubs.length === 0 ? (
            <div className="mob-empty">No submissions recorded yet.</div>
          ) : (
            sortedSubs.map((s, idx) => (
              <div key={s.id || idx} className="mob-reg-row">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>
                    v{s.version || 1} (#{s.id})
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: s.status === 'missed' ? 'var(--crit-fg)' : 'var(--ok-fg)', textTransform: 'capitalize', whiteSpace: 'nowrap' }}>
                    {(s.status || 'received').replace('_', ' ')}
                  </span>
                </div>
                {s.has_file ? (
                  <button
                    type="button"
                    onClick={() => handleOpenSubmittedFile(s)}
                    style={{
                      marginTop: 6, padding: '5px 10px', borderRadius: 8,
                      border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--accent)',
                      fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6,
                      maxWidth: '100%', textAlign: 'left', cursor: 'pointer',
                    }}
                  >
                    <FileText size={13} style={{ flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.file_name || 'View File'}
                    </span>
                  </button>
                ) : (
                  <div style={{ fontSize: 14, color: 'var(--ink-900)', marginTop: 2, overflowWrap: 'anywhere' }}>
                    {s.file_name || s.file_key || (s.file_hash ? `Hash: ${s.file_hash.slice(0, 12)}` : 'Uploaded assignment file')}
                  </div>
                )}
                {s.notes && (
                  <div style={{ fontSize: 13, color: 'var(--ink-900)', marginTop: 4 }}>{s.notes}</div>
                )}
                {s.grade && (
                  <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: 'var(--ok-bg)', color: 'var(--on-dark)' }}>
                      Grade: {s.grade}
                    </span>
                    {s.feedback && <span style={{ fontSize: 12, color: 'var(--text)' }}>{s.feedback}</span>}
                  </div>
                )}
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  {formatSubmittedAt(s.submitted_at)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', color: 'var(--text)' }}>
      {/* Main Assignment Card */}
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: 24, border: '1px solid var(--border)', marginBottom: 20, boxShadow: 'var(--shadow-card)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: 'var(--bg)', color: 'var(--accent)', border: '1px solid var(--border)' }}>
              Assignment #{assignment?.id}
            </span>
            <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 700, color: 'var(--ink-900)', margin: '6px 0 4px' }}>
              {assignment?.title}
            </h1>
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              Due: <strong>{assignment?.due_date || (assignment?.due_at ? assignment.due_at.slice(0, 10) : '—')}</strong> · Max Marks: 100
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {hasSubmitted && (
              <span style={{ background: 'var(--ok-bg)', color: 'var(--on-dark)', padding: '4px 12px', borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 700 }}>
                Submitted
              </span>
            )}
            {isClosed ? (
              <span style={{ background: 'var(--crit-bg)', color: 'var(--crit-fg)', padding: '4px 12px', borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 700 }}>
                Submissions Closed
              </span>
            ) : !hasSubmitted && isGraceWindow ? (
              <span style={{ background: 'var(--watch-bg)', color: 'var(--watch-fg)', padding: '4px 12px', borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 700 }}>
                Grace Window (Late)
              </span>
            ) : !hasSubmitted ? (
              <span style={{ background: 'var(--ok-bg)', color: 'var(--on-dark)', padding: '4px 12px', borderRadius: 'var(--radius-pill)', fontSize: 12, fontWeight: 700 }}>
                Submissions Open
              </span>
            ) : null}
          </div>
        </div>

        {/* Timeline Bar: Due -> Grace (48h) -> Closed */}
        <div style={{ margin: '24px 0 20px', padding: 16, background: 'var(--bg)', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 12 }}>
            Submission Timeline & Grace Window:
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
            <div style={{ textAlign: 'center', zIndex: 1 }}>
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: 'var(--ok-bg)', border: '2px solid var(--surface)', margin: '0 auto 4px' }} />
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-900)' }}>Due Date</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{assignment?.due_date}</div>
            </div>
            <div style={{ flex: 1, height: 2, background: 'var(--border)', margin: '0 8px', position: 'relative', top: -10 }} />
            <div style={{ textAlign: 'center', zIndex: 1 }}>
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: 'var(--watch-bg)', border: '2px solid var(--surface)', margin: '0 auto 4px' }} />
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-900)' }}>Grace Period</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>+48 hours</div>
            </div>
            <div style={{ flex: 1, height: 2, background: 'var(--border)', margin: '0 8px', position: 'relative', top: -10 }} />
            <div style={{ textAlign: 'center', zIndex: 1 }}>
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: 'var(--crit-bg)', border: '2px solid var(--surface)', margin: '0 auto 4px' }} />
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-900)' }}>Closed</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Hard cutoff</div>
            </div>
          </div>
        </div>

        {/* Instructions */}
        <div style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.6, marginBottom: 20 }}>
          <div style={{ fontWeight: 700, color: 'var(--ink-900)', marginBottom: 6 }}>Description & Instructions:</div>
          {(() => {
            const parsed = parseAssignmentAttachment(assignment?.description);
            return (
              <>
                <p style={{ margin: 0 }}>
                  {parsed.text || 'Implement the assigned problems and submit your solution documentation and code as a single PDF or ZIP archive. Ensure clean code and test case verifications.'}
                </p>
                {parsed.attachmentUrl && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const cleanPath = parsed.attachmentUrl.startsWith('/api/v1') ? parsed.attachmentUrl.replace('/api/v1', '') : parsed.attachmentUrl;
                        const res = await apiClient.get(cleanPath, { responseType: 'blob' });
                        await openOrDownloadBlob(res.data, parsed.attachmentName || 'assignment.pdf', { inline: true });
                      } catch {
                        window.open(parsed.attachmentUrl, '_blank', 'noopener,noreferrer');
                      }
                    }}
                    style={{
                      marginTop: 10,
                      padding: '8px 14px',
                      borderRadius: 'var(--radius-pill)',
                      border: '1px solid var(--border)',
                      background: 'var(--bg)',
                      color: 'var(--accent)',
                      fontSize: 13,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                    }}
                  >
                    <FileText size={15} /> {parsed.attachmentName || 'View Assignment PDF'}
                  </button>
                )}
              </>
            );
          })()}
        </div>
      </div>

      {/* Submission Receipt Card (if recently submitted) */}
      {receipt && (
        <div style={{
          background: 'var(--surface)', border: '1px solid var(--border)', borderLeft: '4px solid var(--sage)', borderRadius: 'var(--radius-card)', padding: 18, marginBottom: 20, boxShadow: 'var(--shadow-card)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink-900)', fontWeight: 700, fontSize: 14 }}>
            <span>✅</span>
            <span>Submission Successful — Cryptographic Receipt</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 10, display: 'grid', gridTemplateColumns: 'auto auto 1fr', gap: '8px 24px', alignItems: 'baseline' }}>
            <div style={{ whiteSpace: 'nowrap' }}>Receipt ID: <strong>REC-{receipt.id}</strong></div>
            <div style={{ whiteSpace: 'nowrap' }}>Timestamp: <strong>{formatSubmittedAt(receipt.timestamp)}</strong></div>
            <div style={{ minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ whiteSpace: 'nowrap' }}>File:</span>
              <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-block', maxWidth: '100%' }} title={receipt.fileName}>
                {receipt.fileName}
              </strong>
            </div>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, overflowWrap: 'anywhere' }}>
            Verification Hash: <code style={{ fontFamily: 'var(--font-mono)' }}>{receipt.fileHash}</code>
          </div>
        </div>
      )}

      {/* Submission Form (Active if not closed) */}
      {!isClosed && (
        <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: 24, border: '1px solid var(--border)', marginBottom: 20, boxShadow: 'var(--shadow-card)' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 14 }}>
            Upload & Submit Solution
          </h2>

          {/* Drag & Drop Box */}
          <div
            style={{
              border: '2px dashed var(--border)', borderRadius: 'var(--radius-input)', padding: 32,
              textAlign: 'center', background: 'var(--bg)', cursor: 'pointer',
              marginBottom: 16, transition: 'all 0.15s',
            }}
            onClick={() => document.getElementById('assignment-file-input')?.click()}
          >
            <div style={{ fontSize: 32, marginBottom: 8 }}>📤</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-900)' }}>
              {selectedFile ? `Selected: ${selectedFile.name}` : 'Click to select or drag and drop your file here'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
              Accepted formats: PDF, ZIP, TAR.GZ (Max 25 MB)
            </div>
            <input
              id="assignment-file-input"
              type="file"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files?.[0]) setSelectedFile(e.target.files[0]);
              }}
            />
            {selectedFile && (
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  aria-label="Remove file"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                    const el = document.getElementById('assignment-file-input');
                    if (el) el.value = '';
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 10px',
                    borderRadius: 'var(--radius-pill)',
                    border: '1px solid var(--crit-fg)',
                    background: 'var(--crit-bg)',
                    color: 'var(--crit-fg)',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <X size={14} /> Remove file
                </button>
              </div>
            )}
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 4 }}>
              Submission Notes / Text:
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add any notes, assumptions, or GitHub link here..."
              rows={3}
              style={{
                width: '100%', padding: '10px 12px', border: '1px solid var(--border)',
                borderRadius: 'var(--radius-input)', fontSize: 13, boxSizing: 'border-box',
                background: 'var(--surface)', color: 'var(--text)', fontFamily: 'var(--font-sans)',
              }}
            />
          </div>

          {errorMsg && (
            <div style={{ color: 'var(--crit-fg)', background: 'var(--crit-bg)', padding: '8px 12px', borderRadius: 'var(--radius-input)', fontSize: 13, marginBottom: 12 }}>
              ⚠️ {errorMsg}
            </div>
          )}

          <button
            onClick={() => {
              if (!hasSubmissionInput) {
                setErrorMsg('Please select a file or enter submission notes before submitting.');
                return;
              }
              submitMutation.mutate();
            }}
            disabled={submitMutation.isPending || !hasSubmissionInput}
            style={{
              padding: '10px 24px',
              background: 'var(--accent)',
              color: 'var(--on-dark)',
              border: 'none',
              borderRadius: 'var(--radius-pill)',
              fontSize: 14,
              fontWeight: 600,
              opacity: submitMutation.isPending || !hasSubmissionInput ? 0.55 : 1,
              cursor: submitMutation.isPending || !hasSubmissionInput ? 'not-allowed' : 'pointer',
              transition: 'background 0.15s, opacity 0.15s',
            }}
          >
            {submitMutation.isPending ? 'Uploading...' : 'Confirm Submission'}
          </button>
        </div>
      )}

      {/* Version History Table */}
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-card)', padding: 20, border: '1px solid var(--border)', boxShadow: 'var(--shadow-card)' }}>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 12 }}>
          Submission Version History
        </h3>
        {displaySubmissions.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 12 }}>
            No submissions recorded yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius-input)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '10px 12px', color: 'var(--text)', whiteSpace: 'nowrap' }}>Version / ID</th>
                <th style={{ padding: '10px 12px', color: 'var(--text)', whiteSpace: 'nowrap' }}>Date</th>
                <th style={{ padding: '10px 12px', color: 'var(--text)', whiteSpace: 'nowrap' }}>Status</th>
                <th style={{ padding: '10px 12px', color: 'var(--text)', whiteSpace: 'nowrap' }}>Content / Notes</th>
                <th style={{ padding: '10px 12px', color: 'var(--text)', whiteSpace: 'nowrap' }}>Grade &amp; Feedback</th>
              </tr>
            </thead>
            <tbody>
              {[...displaySubmissions]
                .sort((a, b) => {
                  const ta = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
                  const tb = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
                  if (tb !== ta) return tb - ta;
                  return (b.id || 0) - (a.id || 0);
                })
                .map((s, idx) => {
                  const formattedTime = formatSubmittedAt(s.submitted_at);
                  const relHint = formatRelativeTime(s.submitted_at, nowMs);
                  return (
                    <tr key={s.id || idx} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--ink-900)', whiteSpace: 'nowrap' }}>
                        v{s.version || 1} (#{s.id})
                      </td>
                      <td style={{ padding: '10px 12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }} title={relHint || undefined}>
                        <span>{formattedTime}</span>
                        {relHint && (
                          <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', opacity: 0.8 }}>
                            {relHint}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: s.status === 'missed' ? 'var(--crit-bg)' : 'var(--ok-bg)', color: s.status === 'missed' ? 'var(--crit-fg)' : 'var(--on-dark)', textTransform: 'capitalize', whiteSpace: 'nowrap', display: 'inline-block' }}>
                          {(s.status || 'received').replace('_', ' ')}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', color: 'var(--text)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          {s.has_file && (
                            <button
                              type="button"
                              title={s.file_name || 'View File'}
                              onClick={() => handleOpenSubmittedFile(s)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '5px 10px',
                                borderRadius: 8,
                                border: '1px solid var(--border)',
                                background: 'var(--bg)',
                                color: 'var(--accent)',
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: 'pointer',
                                maxWidth: 260,
                                textAlign: 'left',
                              }}
                            >
                              <FileText size={13} style={{ flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {s.file_name || 'View File'}
                              </span>
                            </button>
                          )}
                          {s.notes && (
                            <div style={{ fontSize: 12, color: 'var(--text)', maxWidth: 280, whiteSpace: 'pre-wrap' }}>{s.notes}</div>
                          )}
                          {!s.has_file && !s.notes && (
                            <span>{s.file_name || s.file_key || (s.file_hash ? `Hash: ${s.file_hash.slice(0, 12)}` : 'Uploaded assignment file')}</span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', color: 'var(--text)' }}>
                        {s.grade ? (
                          <div>
                            <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 'var(--radius-pill)', background: 'var(--ok-bg)', color: 'var(--on-dark)', whiteSpace: 'nowrap', display: 'inline-block' }}>
                              {s.grade}
                            </span>
                            {s.feedback && (
                              <div style={{ fontSize: 12, color: 'var(--text)', marginTop: 4, maxWidth: 240 }}>{s.feedback}</div>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Not graded yet</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
