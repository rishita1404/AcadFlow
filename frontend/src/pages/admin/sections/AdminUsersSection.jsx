import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Download, Upload, KeyRound } from 'lucide-react';
import { adminConsoleApi } from '../../../api/endpoints.js';
import DataTable from '../../../components/ui/DataTable.jsx';
import Drawer from '../../../components/ui/Drawer.jsx';
import Tabs from '../../../components/ui/Tabs.jsx';
import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import { FormSection } from '../../../components/ui/FormSection.jsx';
import { toast } from '../../../components/ui/Toast.jsx';

export default function AdminUsersSection({ departments = [] }) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [showRollCol, setShowRollCol] = useState(true);
  const [bulkDeptId, setBulkDeptId] = useState('');

  // Drawers
  const [detailUserId, setDetailUserId] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [tempPwCreated, setTempPwCreated] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [deactivateTypedName, setDeactivateTypedName] = useState('');

  // Form state
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState('student');
  const [formDept, setFormDept] = useState('');
  const [formRoll, setFormRoll] = useState('');
  const [formBatch, setFormBatch] = useState('2026');
  const [formSection, setFormSection] = useState('A');

  // CSV state
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState(null);

  const { data: usersPage = { items: [], total: 0, page: 1, page_size: 20 }, isLoading } = useQuery({
    queryKey: ['admin-users-paged', page, q, roleFilter, deptFilter, statusFilter],
    queryFn: () =>
      adminConsoleApi
        .getUsersPaged({
          page,
          page_size: 15,
          ...(q.trim() ? { q: q.trim() } : {}),
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(deptFilter ? { department_id: Number(deptFilter) } : {}),
          status: statusFilter,
        })
        .then((r) => r.data),
  });

  const { data: userDetail } = useQuery({
    queryKey: ['admin-user-detail', detailUserId],
    queryFn: () => adminConsoleApi.getUserDetail(detailUserId).then((r) => r.data),
    enabled: Boolean(detailUserId),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => adminConsoleApi.createUser(payload).then((r) => r.data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['admin-users-paged'] });
      setCreateOpen(false);
      setTempPwCreated(res);
      toast.success(`Created ${res.email}`);
    },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Could not create user.'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => adminConsoleApi.updateUser(id, payload).then((r) => r.data),
    onSuccess: (res, vars) => {
      qc.invalidateQueries({ queryKey: ['admin-users-paged'] });
      qc.invalidateQueries({ queryKey: ['admin-user-detail', vars.id] });
      setEditingUser(null);
      setDeactivateTarget(null);
      setDeactivateTypedName('');
      if (vars.payload.is_active === false) {
        toast.success(`Deactivated ${res.email}`, {
          undoLabel: 'Undo',
          onUndo: () => updateMutation.mutate({ id: vars.id, payload: { is_active: true } }),
        });
      } else {
        toast.success(`Updated ${res.email}`);
      }
    },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Update failed.'),
  });

  const bulkMutation = useMutation({
    mutationFn: (payload) => adminConsoleApi.bulkUsers(payload).then((r) => r.data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['admin-users-paged'] });
      setSelectedIds([]);
      toast.success(`Updated ${res.updated} user(s).`);
    },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Bulk action failed.'),
  });

  const handleExport = async () => {
    const res = await adminConsoleApi.exportUsersCsv({
      ...(q.trim() ? { q: q.trim() } : {}),
      ...(roleFilter ? { role: roleFilter } : {}),
      ...(deptFilter ? { department_id: Number(deptFilter) } : {}),
      status: statusFilter,
    });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'users_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTemplate = async () => {
    const res = await adminConsoleApi.downloadUsersTemplate();
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'users_import_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const openEdit = (row) => {
    setEditingUser(row);
    setFormName(row.name);
    setFormRole(row.role);
    setFormDept(row.department_id ? String(row.department_id) : '');
    setFormRoll(row.roll_no || '');
    setFormBatch(row.batch || '2026');
    setFormSection(row.section || 'A');
  };

  const columns = [
    {
      key: 'select',
      label: '',
      width: '36px',
      render: (_, row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.name}`}
          checked={selectedIds.includes(row.id)}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            if (e.target.checked) setSelectedIds((p) => [...p, row.id]);
            else setSelectedIds((p) => p.filter((x) => x !== row.id));
          }}
        />
      ),
    },
    { key: 'name', label: 'Name', sortable: true },
    { key: 'email', label: 'Email', sortable: true },
    { key: 'role', label: 'Role', sortable: true, render: (v) => <span style={{ textTransform: 'capitalize' }}>{v}</span> },
    { key: 'department_code', label: 'Department', render: (v) => v || '—' },
    ...(showRollCol ? [{ key: 'roll_no', label: 'Roll No', render: (v) => v || '—' }] : []),
    {
      key: 'is_active',
      label: 'Status',
      render: (v) => (
        <span style={{ fontWeight: 600, color: v ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
          {v ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (_, row) => (
        <div style={{ display: 'inline-flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="text" onClick={() => openEdit(row)}>Edit</Button>
          {row.is_active ? (
            <Button size="sm" variant="text" onClick={() => { setDeactivateTarget(row); setDeactivateTypedName(''); }}>
              Deactivate
            </Button>
          ) : (
            <Button size="sm" variant="text" onClick={() => updateMutation.mutate({ id: row.id, payload: { is_active: true } })}>
              Reactivate
            </Button>
          )}
        </div>
      ),
    },
  ];

  const totalPages = Math.max(1, Math.ceil((usersPage.total || 0) / 15));

  return (
    <div>
      {/* Toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input
            aria-label="Search users"
            placeholder="Search name, email, roll no…"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            style={ctrlStyle({ minWidth: 220 })}
          />
          <select aria-label="Filter role" value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} style={ctrlStyle()}>
            <option value="">All roles</option>
            <option value="student">Student</option>
            <option value="faculty">Faculty</option>
            <option value="coordinator">Coordinator / Dean</option>
            <option value="admin">Admin</option>
          </select>
          <select aria-label="Filter department" value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }} style={ctrlStyle()}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </select>
          <select aria-label="Filter status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} style={ctrlStyle()}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <input type="checkbox" checked={showRollCol} onChange={(e) => setShowRollCol(e.target.checked)} />
            Show Roll No
          </label>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <Button size="sm" variant="secondary" icon={<Upload size={14} />} onClick={() => { setCsvOpen(true); setCsvPreview(null); }}>
            CSV Import
          </Button>
          <Button size="sm" variant="secondary" icon={<Download size={14} />} onClick={handleExport}>
            Export CSV
          </Button>
          <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => {
            setFormName(''); setFormEmail(''); setFormRole('student'); setFormDept(departments[0]?.id ? String(departments[0].id) : '');
            setFormRoll(''); setFormBatch('2026'); setFormSection('A'); setCreateOpen(true);
          }}>
            New User
          </Button>
        </div>
      </div>

      {/* Bulk actions */}
      {selectedIds.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', marginBottom: 12, fontSize: 13 }}>
          <strong>{selectedIds.length} selected</strong>
          <Button size="sm" variant="secondary" onClick={() => bulkMutation.mutate({ user_ids: selectedIds, action: 'deactivate' })}>Deactivate</Button>
          <Button size="sm" variant="secondary" onClick={() => bulkMutation.mutate({ user_ids: selectedIds, action: 'reactivate' })}>Reactivate</Button>
          <select value={bulkDeptId} onChange={(e) => setBulkDeptId(e.target.value)} style={ctrlStyle()}>
            <option value="">Assign department…</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </select>
          {bulkDeptId && (
            <Button size="sm" variant="primary" onClick={() => bulkMutation.mutate({ user_ids: selectedIds, action: 'assign_department', department_id: Number(bulkDeptId) })}>
              Apply
            </Button>
          )}
        </div>
      )}

      {/* One-time temp password banner */}
      {tempPwCreated && (
        <div role="status" style={{ padding: 12, marginBottom: 14, background: 'var(--ok-bg)', color: 'var(--on-dark)', border: '1px solid var(--ok-bg)', borderRadius: 'var(--radius-input)', fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <KeyRound size={14} />
              <strong>{tempPwCreated.email}</strong> created. One-time temporary password: <code style={{ fontWeight: 700 }}>{tempPwCreated.temp_password}</code>
            </span>
            <Button size="sm" variant="text" onClick={() => setTempPwCreated(null)}>Dismiss</Button>
          </div>
        </div>
      )}

      {/* Type-name deactivation confirmation */}
      {deactivateTarget && (
        <div role="alertdialog" style={{ padding: 14, marginBottom: 14, background: 'var(--crit-bg)', border: '1px solid var(--crit-fg)', borderRadius: 'var(--radius-input)', fontSize: 13 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Deactivate {deactivateTarget.name}?</div>
          <div style={{ marginBottom: 8 }}>Type <strong>{deactivateTarget.name}</strong> to confirm deactivation:</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={deactivateTypedName} onChange={(e) => setDeactivateTypedName(e.target.value)} style={ctrlStyle()} placeholder={deactivateTarget.name} />
            <Button size="sm" variant="secondary" onClick={() => setDeactivateTarget(null)}>Cancel</Button>
            <Button
              size="sm"
              variant="danger"
              disabled={deactivateTypedName.trim() !== deactivateTarget.name}
              onClick={() => updateMutation.mutate({ id: deactivateTarget.id, payload: { is_active: false } })}
            >
              Confirm Deactivate
            </Button>
          </div>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={usersPage.items}
        loading={isLoading}
        onRowClick={(r) => setDetailUserId(r.id)}
        emptyText="No users found."
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, fontSize: 13, color: 'var(--text-muted)' }}>
        <span>Showing page {page} of {totalPages} ({usersPage.total} total)</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>

      {/* User Detail Drawer */}
      <Drawer open={Boolean(detailUserId)} onClose={() => setDetailUserId(null)} title={userDetail?.profile?.name || 'User Detail'} width={520}>
        {userDetail && (
          <Tabs
            tabs={[
              {
                key: 'profile',
                label: 'Profile',
                content: (
                  <div style={{ fontSize: 13, lineHeight: 1.8 }}>
                    <div><strong>Email:</strong> {userDetail.profile.email}</div>
                    <div><strong>Role:</strong> {userDetail.profile.role}</div>
                    <div><strong>Department:</strong> {userDetail.profile.department_name || '—'}</div>
                    <div><strong>Status:</strong> {userDetail.profile.is_active ? 'Active' : 'Inactive'}</div>
                    {userDetail.profile.roll_no && <div><strong>Roll No:</strong> {userDetail.profile.roll_no} ({userDetail.profile.batch}, Sec {userDetail.profile.section})</div>}
                  </div>
                ),
              },
              {
                key: 'duties',
                label: 'Duties & Scopes',
                content: (
                  <div style={{ fontSize: 13, lineHeight: 1.8 }}>
                    <div><strong>Mentees:</strong> {userDetail.duties_and_scopes.mentee_count}</div>
                    <div><strong>Dean Departments:</strong> {(userDetail.duties_and_scopes.dean_departments || []).join(', ') || '—'}</div>
                    <div><strong>Course Staff:</strong> {(userDetail.duties_and_scopes.courses_staff || []).map((c) => `${c.code} (${c.role})`).join(', ') || '—'}</div>
                    <div><strong>Enrolled Courses:</strong> {(userDetail.duties_and_scopes.enrolled_courses || []).join(', ') || '—'}</div>
                  </div>
                ),
              },
              {
                key: 'activity',
                label: 'Activity',
                content: (
                  <div style={{ fontSize: 12 }}>
                    {(userDetail.activity || []).map((a) => (
                      <div key={a.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                        <strong>{a.action}</strong> — {a.reason || a.entity}
                      </div>
                    ))}
                  </div>
                ),
              },
            ]}
          />
        )}
      </Drawer>

      {/* Create / Edit User Drawer */}
      <Drawer open={createOpen || Boolean(editingUser)} onClose={() => { setCreateOpen(false); setEditingUser(null); }} title={editingUser ? `Edit ${editingUser.name}` : 'Create User'} width={480}>
        <FormSection divider={false}>
          <Input id="u-name" label="Name" value={formName} onChange={(e) => setFormName(e.target.value)} />
          {!editingUser && <Input id="u-email" label="Email" type="email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} />}
          <div>
            <label htmlFor="u-role" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Role</label>
            <select id="u-role" value={formRole} onChange={(e) => setFormRole(e.target.value)} style={ctrlStyle({ width: '100%' })}>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="coordinator">Coordinator / Dean</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label htmlFor="u-dept" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Department</label>
            <select id="u-dept" value={formDept} onChange={(e) => setFormDept(e.target.value)} style={ctrlStyle({ width: '100%' })}>
              <option value="">None</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
            </select>
          </div>
          {formRole === 'student' && (
            <>
              <Input id="u-roll" label="Roll number" value={formRoll} onChange={(e) => setFormRoll(e.target.value)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Input id="u-batch" label="Batch" value={formBatch} onChange={(e) => setFormBatch(e.target.value)} />
                <Input id="u-sec" label="Section" value={formSection} onChange={(e) => setFormSection(e.target.value)} />
              </div>
            </>
          )}
          <Button
            variant="primary"
            loading={createMutation.isPending || updateMutation.isPending}
            onClick={() => {
              const payload = {
                name: formName,
                role: formRole,
                department_id: formDept ? Number(formDept) : null,
                ...(formRole === 'student' ? { roll_no: formRoll, batch: formBatch, section: formSection } : {}),
              };
              if (editingUser) updateMutation.mutate({ id: editingUser.id, payload });
              else createMutation.mutate({ ...payload, email: formEmail });
            }}
          >
            {editingUser ? 'Save Changes' : 'Create User'}
          </Button>
        </FormSection>
      </Drawer>

      {/* CSV Import Drawer */}
      <Drawer open={csvOpen} onClose={() => setCsvOpen(false)} title="CSV User Import" width={540}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          <Button size="sm" variant="secondary" icon={<Download size={14} />} onClick={handleTemplate}>
            Download CSV Template
          </Button>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="Paste CSV rows (name,email,role,department_code,roll_no,batch,section)…"
            style={{ width: '100%', padding: 10, border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', fontFamily: 'var(--font-mono)', fontSize: 12 }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <Button size="sm" variant="secondary" onClick={async () => {
              const r = await adminConsoleApi.previewUsersCsv(csvText);
              setCsvPreview(r.data);
            }}>
              Preview
            </Button>
            <Button size="sm" variant="primary" onClick={async () => {
              const r = await adminConsoleApi.commitUsersCsv(csvText);
              qc.invalidateQueries({ queryKey: ['admin-users-paged'] });
              setCsvPreview({ committed: r.data.created, quarantined_rows: r.data.quarantined_rows });
              toast.success(`Imported ${r.data.created.length} user(s).`);
            }}>
              Commit Valid Rows
            </Button>
          </div>
          {csvPreview && (
            <div style={{ padding: 10, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 'var(--radius-input)' }}>
              {csvPreview.valid_rows && <div>Valid rows: <strong>{csvPreview.valid_rows.length}</strong></div>}
              {csvPreview.committed && <div>Created: <strong>{csvPreview.committed.length}</strong></div>}
              <div>Quarantined rows: <strong>{csvPreview.quarantined_rows?.length || 0}</strong></div>
              {(csvPreview.quarantined_rows || []).map((qr) => (
                <div key={qr.row_number} style={{ color: 'var(--crit-fg)', fontSize: 12 }}>
                  Row {qr.row_number}: {qr.reason}
                </div>
              ))}
            </div>
          )}
        </div>
      </Drawer>
    </div>
  );
}

function ctrlStyle(extra = {}) {
  return {
    height: 36,
    padding: '0 10px',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-input)',
    background: 'var(--surface)',
    color: 'var(--ink-900)',
    fontSize: 13,
    fontFamily: 'var(--font-sans)',
    ...extra,
  };
}
