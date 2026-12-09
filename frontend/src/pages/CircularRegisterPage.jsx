import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit3, Archive, Eye, Users, Clock, AlertTriangle, X } from 'lucide-react';
import { circularsApi } from '../api/endpoints.js';
import { useAuth } from '../app/AuthContext.jsx';
import useIsMobile from '../hooks/useIsMobile.js';
import PageHeader from '../components/ui/PageHeader.jsx';
import SummaryStrip from '../components/ui/SummaryStrip.jsx';
import DataTable from '../components/ui/DataTable.jsx';
import Drawer from '../components/ui/Drawer.jsx';
import Button from '../components/ui/Button.jsx';
import Input from '../components/ui/Input.jsx';
import { FormSection } from '../components/ui/FormSection.jsx';
import { toast } from '../components/ui/Toast.jsx';
import { getLocalDateStr } from '../utils/format.js';

const CATEGORIES = ['academic', 'examination', 'event', 'administrative', 'holiday'];

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function CircularRegisterPage() {
  const isMobile = useIsMobile();
  const { user, activeRole } = useAuth();
  const isAdmin = activeRole === 'admin';
  const qc = useQueryClient();

  // Register filters
  const [deptFilter, setDeptFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Drawers
  const [selectedId, setSelectedId] = useState(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingCircular, setEditingCircular] = useState(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState(null);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);

  // Composer state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('academic');
  const [priority, setPriority] = useState('normal');
  const [recipientType, setRecipientType] = useState('both');
  const [selectedDeptIds, setSelectedDeptIds] = useState([]);
  const [isAllDepts, setIsAllDepts] = useState(false);
  const [programme, setProgramme] = useState('');
  const [batch, setBatch] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(() => getLocalDateStr());
  const [expiresAt, setExpiresAt] = useState('');
  const [editNote, setEditNote] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const { data: meta = { departments: [], semesters: [] } } = useQuery({
    queryKey: ['circular-meta'],
    queryFn: () => circularsApi.getMeta().then((r) => r.data),
  });

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['circulars-register', deptFilter, categoryFilter, statusFilter, search],
    queryFn: () =>
      circularsApi
        .getRegister({
          ...(deptFilter ? { department_id: Number(deptFilter) } : {}),
          ...(categoryFilter ? { category: categoryFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        })
        .then((r) => r.data),
  });

  const selectedDetail = rows.find((r) => r.id === selectedId) || null;

  // Live recipient count preview
  const previewDeptIds = isAdmin
    ? selectedDeptIds
    : user?.department_id
      ? [Number(user.department_id)]
      : meta.departments[0]?.id
        ? [meta.departments[0].id]
        : [];

  const { data: previewData } = useQuery({
    queryKey: [
      'circular-preview',
      composerOpen,
      isAllDepts,
      previewDeptIds.join(','),
      recipientType,
      programme,
      batch,
      semesterId,
    ],
    queryFn: () =>
      circularsApi
        .preview({
          department_ids: isAllDepts ? [] : previewDeptIds,
          is_all_departments: isAdmin ? isAllDepts : false,
          recipient_type: recipientType,
          programme: programme.trim() || null,
          batch: batch.trim() || null,
          semester_id: semesterId ? Number(semesterId) : null,
        })
        .then((r) => r.data)
        .catch(() => ({ recipient_count: 0 })),
    enabled: composerOpen && (isAllDepts || previewDeptIds.length > 0),
  });

  const openNewComposer = () => {
    setEditingCircular(null);
    setTitle('');
    setBody('');
    setCategory('academic');
    setPriority('normal');
    setRecipientType('both');
    setIsAllDepts(false);
    setSelectedDeptIds(
      user?.department_id
        ? [Number(user.department_id)]
        : meta.departments[0]?.id
          ? [meta.departments[0].id]
          : []
    );
    setProgramme('');
    setBatch('');
    setSemesterId('');
    setEffectiveDate(getLocalDateStr());
    setExpiresAt('');
    setEditNote('');
    setShowPreview(false);
    setConfirmAllOpen(false);
    setComposerOpen(true);
  };

  const openEditComposer = (circ) => {
    setEditingCircular(circ);
    setTitle(circ.title);
    setBody(circ.body);
    setCategory(circ.category);
    setPriority(circ.priority);
    setRecipientType(circ.recipient_type);
    setIsAllDepts(Boolean(circ.is_all_departments));
    setSelectedDeptIds((circ.departments || []).map((d) => d.id));
    setProgramme(circ.programme || '');
    setBatch(circ.batch || '');
    setSemesterId(circ.semester_id ? String(circ.semester_id) : '');
    setEffectiveDate(circ.effective_date || getLocalDateStr());
    setExpiresAt(circ.expires_at || '');
    setEditNote('');
    setShowPreview(false);
    setSelectedId(null);
    setComposerOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: (payload) => circularsApi.create(payload).then((r) => r.data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['circulars-register'] });
      qc.invalidateQueries({ queryKey: ['circulars-feed'] });
      setComposerOpen(false);
      setConfirmAllOpen(false);
      toast.success(
        res.status === 'published'
          ? `Circular ${res.circular_number} published.`
          : 'Circular draft saved.'
      );
    },
    onError: (err) => {
      toast.error(err?.response?.data?.detail?.message || err?.response?.data?.detail || 'Failed to save circular.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => circularsApi.update(id, payload).then((r) => r.data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['circulars-register'] });
      qc.invalidateQueries({ queryKey: ['circulars-feed'] });
      setComposerOpen(false);
      toast.success(`Circular ${res.circular_number || ''} updated.`);
    },
    onError: (err) => {
      toast.error(err?.response?.data?.detail || 'Failed to update circular.');
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (id) => circularsApi.withdraw(id).then((r) => r.data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['circulars-register'] });
      qc.invalidateQueries({ queryKey: ['circulars-feed'] });
      setConfirmWithdrawId(null);
      setSelectedId(null);
      toast.success(`Circular ${res.circular_number} withdrawn.`);
    },
    onError: () => toast.error('Could not withdraw circular.'),
  });

  const handleSave = (publishStatus, confirmAllFlag = false) => {
    if (!title.trim() || !body.trim()) {
      toast.error('Title and plain-text body are required.');
      return;
    }

    if (editingCircular) {
      updateMutation.mutate({
        id: editingCircular.id,
        payload: {
          title: title.trim(),
          body: body.trim(),
          category,
          priority,
          effective_date: effectiveDate,
          expires_at: expiresAt || null,
          edit_note: editNote.trim() || 'Updated circular',
          publish_now: editingCircular.status === 'draft' && publishStatus === 'published',
        },
      });
      return;
    }

    if (publishStatus === 'published' && isAdmin && isAllDepts && !confirmAllFlag) {
      setConfirmAllOpen(true);
      return;
    }

    createMutation.mutate({
      title: title.trim(),
      body: body.trim(),
      category,
      priority,
      recipient_type: recipientType,
      department_ids: isAdmin ? (isAllDepts ? [] : selectedDeptIds) : previewDeptIds,
      is_all_departments: isAdmin ? isAllDepts : false,
      programme: programme.trim() || null,
      batch: batch.trim() || null,
      semester_id: semesterId ? Number(semesterId) : null,
      effective_date: effectiveDate,
      expires_at: expiresAt || null,
      status: publishStatus,
      confirm_all: confirmAllFlag,
    });
  };

  useEffect(() => {
    if (!isAdmin && user?.department_id) {
      setSelectedDeptIds([Number(user.department_id)]);
    }
  }, [isAdmin, user]);

  const summaryItems = [
    { label: 'Total circulars', value: rows.length },
    { label: 'Published', value: rows.filter((r) => r.status === 'published').length },
    { label: 'Drafts', value: rows.filter((r) => r.status === 'draft').length },
    { label: 'Withdrawn', value: rows.filter((r) => r.status === 'withdrawn').length },
  ];

  const columns = [
    {
      key: 'departments',
      label: 'Department',
      render: (depts, row) =>
        row.is_all_departments ? 'All' : (depts || []).map((d) => d.code).join(', '),
    },
    { key: 'circular_number', label: 'Number', render: (v) => v || 'Draft' },
    {
      key: 'title',
      label: 'Title',
      sortable: true,
      render: (v, row) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--ink-900)' }}>{v}</div>
          {row.is_updated && (
            <div style={{ fontSize: 11, color: 'var(--watch-fg)' }}>
              Updated · {fmtDate(row.updated_at)}
            </div>
          )}
        </div>
      ),
    },
    { key: 'category', label: 'Category', render: (v) => <span style={{ textTransform: 'capitalize' }}>{v}</span> },
    { key: 'status', label: 'Status', render: (v) => <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>{v}</span> },
    { key: 'effective_date', label: 'Date', render: (v) => fmtDate(v) },
    {
      key: 'read_count',
      label: 'Reads',
      align: 'right',
      render: (v, row) => `${v} / ${row.recipient_count}`,
    },
  ];

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header">
          <h1 className="mob-reg-title">Circular Register</h1>
          <div className="mob-reg-sub">{rows.length} official circular(s)</div>
        </div>

        <div className="mob-action-card" style={{ fontSize: 14, color: 'var(--ink-900)' }}>
          <strong>Note:</strong> Full circular authoring and multi-department targeting are easier on a laptop.
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px', gap: 8, marginBottom: 8 }}>
          <input
            type="search"
            aria-label="Search circular register"
            placeholder="Search circular..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mob-input"
          />
          <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mob-select">
            <option value="">All status</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
        </div>

        <div className="mob-reg-list">
          {isLoading ? (
            <div className="mob-empty">Loading register...</div>
          ) : rows.length === 0 ? (
            <div className="mob-empty">No circulars match your filter.</div>
          ) : (
            rows.map((row) => (
              <div
                key={row.id}
                role="button"
                tabIndex={0}
                className="mob-reg-row"
                onClick={() => setSelectedId(row.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(row.id); } }}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{row.title}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', flexShrink: 0 }}>{row.status}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                  {row.circular_number || 'Draft'} · {fmtDate(row.effective_date)} · {row.read_count ?? 0}/{row.recipient_count ?? 0} reads
                </div>
              </div>
            ))
          )}
        </div>

        {selectedDetail && (
          <div className="mob-sheet-backdrop" onClick={() => setSelectedId(null)}>
            <div className="mob-sheet" role="dialog" aria-label={selectedDetail.title} onClick={(e) => e.stopPropagation()}>
              <div className="mob-sheet-handle" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>{selectedDetail.title}</h2>
                <button type="button" className="mob-icon-btn" aria-label="Close" onClick={() => setSelectedId(null)}>
                  <X size={18} />
                </button>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 10 }}>
                {selectedDetail.circular_number || 'Draft'} · {selectedDetail.category} · {selectedDetail.read_count}/{selectedDetail.recipient_count} reads
              </div>
              <div style={{ fontSize: 15, color: 'var(--ink-900)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {selectedDetail.body}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', color: 'var(--text)' }}>
      <PageHeader
        title="Circular Register"
        subtitle={
          isAdmin
            ? 'Manage and publish official circulars across departments.'
            : 'Manage and publish official circulars for your department.'
        }
        actions={
          <Button variant="primary" icon={<Plus size={15} />} onClick={openNewComposer}>
            New Circular
          </Button>
        }
      />

      <SummaryStrip items={summaryItems} />

      {/* Filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', marginBottom: 'var(--space-5)' }}>
        <input
          type="text"
          aria-label="Search register"
          placeholder="Search number or title…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={ctrlStyle({ minWidth: 220 })}
        />

        {isAdmin && (
          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            style={ctrlStyle()}
          >
            <option value="">All departments</option>
            {meta.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          style={ctrlStyle()}
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={ctrlStyle()}
        >
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="withdrawn">Withdrawn</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        loading={isLoading}
        onRowClick={(row) => setSelectedId(row.id)}
        emptyText="No circulars issued yet."
      />

      {/* Detail & Revision History Drawer */}
      <Drawer
        open={Boolean(selectedDetail)}
        onClose={() => {
          setSelectedId(null);
          setConfirmWithdrawId(null);
        }}
        title={selectedDetail ? `${selectedDetail.circular_number || 'Draft'} · ${selectedDetail.title}` : 'Circular'}
        width={540}
      >
        {selectedDetail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {selectedDetail.status !== 'withdrawn' && (
                <Button variant="secondary" size="sm" icon={<Edit3 size={14} />} onClick={() => openEditComposer(selectedDetail)}>
                  Edit
                </Button>
              )}
              {selectedDetail.status === 'published' && (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Archive size={14} />}
                  onClick={() => setConfirmWithdrawId(selectedDetail.id)}
                >
                  Withdraw
                </Button>
              )}
            </div>

            {confirmWithdrawId === selectedDetail.id && (
              <div
                role="alertdialog"
                style={{
                  padding: 12,
                  borderRadius: 'var(--radius-input)',
                  border: '1px solid var(--crit-fg)',
                  background: 'var(--crit-bg)',
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 4 }}>Withdraw this circular?</div>
                <div style={{ marginBottom: 10 }}>
                  It will be hidden from recipient feeds but retained in the register.
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button size="sm" variant="secondary" onClick={() => setConfirmWithdrawId(null)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={withdrawMutation.isPending}
                    onClick={() => withdrawMutation.mutate(selectedDetail.id)}
                  >
                    Confirm withdraw
                  </Button>
                </div>
              </div>
            )}

            <div style={{ fontSize: 13, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
              <div>Status: <strong style={{ color: 'var(--ink-900)', textTransform: 'capitalize' }}>{selectedDetail.status}</strong></div>
              <div>Reads: <strong style={{ color: 'var(--ink-900)' }}>{selectedDetail.read_count} / {selectedDetail.recipient_count}</strong></div>
              <div>Effective: {fmtDate(selectedDetail.effective_date)}</div>
            </div>

            <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6, color: 'var(--ink-900)' }}>
              {selectedDetail.body}
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink-900)', marginBottom: 8 }}>
                Revision History ({selectedDetail.revisions?.length || 0})
              </div>
              {(selectedDetail.revisions || []).map((rev) => (
                <div
                  key={rev.id}
                  style={{
                    padding: '8px 0',
                    borderBottom: '1px solid var(--border)',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                    <span>Revision {rev.revision_no}</span>
                    <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={11} />
                      {fmtDate(rev.created_at)}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{rev.edit_note || 'Published'}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>

      {/* Composer / Editor Drawer */}
      <Drawer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        title={editingCircular ? `Edit Circular ${editingCircular.circular_number || ''}` : 'New Official Circular'}
        width={600}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 12px',
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-input)',
              fontSize: 13,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
              <Users size={14} />
              Estimated recipients: {previewData?.recipient_count ?? '—'}
            </span>
            <Button
              type="button"
              variant="text"
              size="sm"
              icon={<Eye size={14} />}
              onClick={() => setShowPreview((p) => !p)}
            >
              {showPreview ? 'Hide preview' : 'Preview'}
            </Button>
          </div>

          {showPreview ? (
            <div
              style={{
                padding: 16,
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-input)',
                background: 'var(--surface)',
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>
                {category} · {priority} · Effective {effectiveDate}
              </div>
              <h3 style={{ fontFamily: 'var(--font-serif)', margin: '0 0 8px', color: 'var(--ink-900)' }}>
                {title || 'Untitled Circular'}
              </h3>
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6, color: 'var(--text)' }}>
                {body || 'Circular body preview…'}
              </div>
            </div>
          ) : (
            <FormSection divider={false}>
              <Input
                id="circ-title"
                label="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="End-Semester Examination Schedule"
              />

              <div>
                <label htmlFor="circ-body" style={labelStyle}>
                  Body (plain text)
                </label>
                <textarea
                  id="circ-body"
                  rows={5}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Enter official circular text with line breaks..."
                  style={{
                    width: '100%',
                    padding: 12,
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-input)',
                    fontFamily: 'var(--font-sans)',
                    fontSize: 13,
                    background: 'var(--surface)',
                    color: 'var(--ink-900)',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label htmlFor="circ-cat" style={labelStyle}>Category</label>
                  <select id="circ-cat" value={category} onChange={(e) => setCategory(e.target.value)} style={ctrlStyle({ width: '100%' })}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="circ-prio" style={labelStyle}>Priority</label>
                  <select id="circ-prio" value={priority} onChange={(e) => setPriority(e.target.value)} style={ctrlStyle({ width: '100%' })}>
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Input
                  id="circ-eff"
                  label="Effective date"
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                />
                <Input
                  id="circ-exp"
                  label="Expiry date (optional)"
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </div>

              {!editingCircular && (
                <>
                  <div>
                    <label htmlFor="circ-rec" style={labelStyle}>Recipients</label>
                    <select id="circ-rec" value={recipientType} onChange={(e) => setRecipientType(e.target.value)} style={ctrlStyle({ width: '100%' })}>
                      <option value="both">Students & Faculty</option>
                      <option value="students">Students only</option>
                      <option value="faculty">Faculty only</option>
                    </select>
                  </div>

                  {isAdmin && (
                    <div>
                      <div style={labelStyle}>Target Departments</div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 8 }}>
                        <input
                          type="checkbox"
                          checked={isAllDepts}
                          onChange={(e) => setIsAllDepts(e.target.checked)}
                        />
                        <span>All departments</span>
                      </label>
                      {!isAllDepts && (
                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                          {meta.departments.map((d) => (
                            <label key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                              <input
                                type="checkbox"
                                checked={selectedDeptIds.includes(d.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedDeptIds((prev) => [...prev, d.id]);
                                  } else {
                                    setSelectedDeptIds((prev) => prev.filter((x) => x !== d.id));
                                  }
                                }}
                              />
                              <span>{d.code}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <Input
                      id="circ-prog"
                      label="Programme filter (optional)"
                      value={programme}
                      onChange={(e) => setProgramme(e.target.value)}
                      placeholder="e.g. CSE"
                    />
                    <Input
                      id="circ-batch"
                      label="Batch filter (optional)"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value)}
                      placeholder="e.g. 2024"
                    />
                  </div>
                </>
              )}

              {editingCircular && (
                <Input
                  id="circ-edit-note"
                  label="Revision note"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Briefly describe what changed"
                />
              )}
            </FormSection>
          )}

          {confirmAllOpen && (
            <div
              role="alertdialog"
              style={{
                padding: 12,
                borderRadius: 'var(--radius-input)',
                border: '1px solid var(--watch-fg)',
                background: 'var(--watch-bg)',
                fontSize: 13,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                <AlertTriangle size={15} />
                <span>Publish to all {meta.departments.length} departments?</span>
              </div>
              <div style={{ marginBottom: 10 }}>
                This will notify <strong>{previewData?.recipient_count ?? 0}</strong> recipients across the institution.
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button size="sm" variant="secondary" onClick={() => setConfirmAllOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  loading={createMutation.isPending}
                  onClick={() => handleSave('published', true)}
                >
                  Confirm & Publish to All
                </Button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            {!editingCircular && (
              <Button
                type="button"
                variant="secondary"
                loading={createMutation.isPending}
                onClick={() => handleSave('draft')}
              >
                Save Draft
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              loading={createMutation.isPending || updateMutation.isPending}
              onClick={() => handleSave('published')}
            >
              {editingCircular ? 'Save Revision' : 'Publish Circular'}
            </Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--text)',
  marginBottom: 4,
};

function ctrlStyle(extra = {}) {
  return {
    height: 38,
    padding: '0 12px',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-input)',
    background: 'var(--surface)',
    color: 'var(--ink-900)',
    fontSize: 13,
    fontFamily: 'var(--font-sans)',
    ...extra,
  };
}
