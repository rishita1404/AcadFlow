import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, RotateCcw } from 'lucide-react';
import { adminConsoleApi, circularsApi } from '../../../api/endpoints.js';
import DataTable from '../../../components/ui/DataTable.jsx';
import Drawer from '../../../components/ui/Drawer.jsx';
import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import { Section } from '../../../components/ui/Section.jsx';
import { FormSection } from '../../../components/ui/FormSection.jsx';
import { toast } from '../../../components/ui/Toast.jsx';

export function AdminRiskPoliciesSection() {
  const qc = useQueryClient();
  const { data: polData = { current: null, history: [] } } = useQuery({
    queryKey: ['admin-policies'],
    queryFn: () => adminConsoleApi.getPolicies().then((r) => r.data),
  });

  const [form, setForm] = useState(null);
  const [reason, setReason] = useState('');
  const [impact, setImpact] = useState(null);

  useEffect(() => {
    if (polData.current && !form) {
      setForm({ ...polData.current });
    }
  }, [polData.current, form]);

  const saveMut = useMutation({
    mutationFn: () => adminConsoleApi.updatePolicies({ ...form, change_reason: reason }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['admin-policies'] });
      setReason('');
      setImpact(null);
      setForm({ ...res.data });
      toast.success(`Saved policy version ${res.data.version}.`);
    },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Validation failed.'),
  });

  if (!form) return <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Loading policies…</div>;

  return (
    <div>
      <Section title="Risk Weights, Thresholds & Policies">
        <FormSection divider={false}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            <Input id="p-wm" label="Weight: Margin" type="number" value={form.w_margin} onChange={(e) => setForm({ ...form, w_margin: Number(e.target.value) })} />
            <Input id="p-wt" label="Weight: Trend" type="number" value={form.w_trend} onChange={(e) => setForm({ ...form, w_trend: Number(e.target.value) })} />
            <Input id="p-wd" label="Weight: Deadline" type="number" value={form.w_deadline} onChange={(e) => setForm({ ...form, w_deadline: Number(e.target.value) })} />
            <Input id="p-wmi" label="Weight: Missed" type="number" value={form.w_missed} onChange={(e) => setForm({ ...form, w_missed: Number(e.target.value) })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <Input id="p-tw" label="Threshold: Watch" type="number" value={form.t_watch} onChange={(e) => setForm({ ...form, t_watch: Number(e.target.value) })} />
            <Input id="p-tr" label="Threshold: At Risk" type="number" value={form.t_risk} onChange={(e) => setForm({ ...form, t_risk: Number(e.target.value) })} />
            <Input id="p-tc" label="Threshold: Critical" type="number" value={form.t_critical} onChange={(e) => setForm({ ...form, t_critical: Number(e.target.value) })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <Input id="p-mc" label="Minimum classes" type="number" value={form.min_classes} onChange={(e) => setForm({ ...form, min_classes: Number(e.target.value) })} />
            <Input id="p-cf" label="Condonation floor %" type="number" value={form.condonation_floor_pct} onChange={(e) => setForm({ ...form, condonation_floor_pct: Number(e.target.value) })} />
            <Input id="p-dr" label="Daily send limit" type="number" value={form.notice_daily_rate_limit} onChange={(e) => setForm({ ...form, notice_daily_rate_limit: Number(e.target.value) })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <Input id="p-nr" label="Notice reach threshold" type="number" value={form.notice_reach_threshold} onChange={(e) => setForm({ ...form, notice_reach_threshold: Number(e.target.value) })} />
            <Input id="p-tp" label="Timetable periods/day" type="number" value={form.timetable_default_periods} onChange={(e) => setForm({ ...form, timetable_default_periods: Number(e.target.value) })} />
            <Input id="p-td" label="Period duration (min)" type="number" value={form.timetable_default_duration_min} onChange={(e) => setForm({ ...form, timetable_default_duration_min: Number(e.target.value) })} />
          </div>
          <div style={{ display: 'flex', gap: 18, fontSize: 13 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={form.leave_dl_counts_as_present} onChange={(e) => setForm({ ...form, leave_dl_counts_as_present: e.target.checked })} />
              Duty Leave (DL) counts as present
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={form.leave_ml_counts_as_present} onChange={(e) => setForm({ ...form, leave_ml_counts_as_present: e.target.checked })} />
              Medical Leave (ML) counts as present
            </label>
          </div>
          <Input id="p-reason" label="Change reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why weights or policies are changing" />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Button size="sm" variant="secondary" onClick={async () => {
              const r = await adminConsoleApi.previewPolicyImpact({ ...form, change_reason: reason || 'Dry-run preview' });
              setImpact(r.data);
            }}>Impact Preview</Button>
            <Button size="sm" variant="primary" disabled={reason.trim().length < 3} loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
              Save New Version
            </Button>
            {impact && (
              <span style={{ fontSize: 13, color: 'var(--ink-900)' }}>
                <strong>{impact.students_changing_band}</strong> of {impact.students_evaluated} students would change risk band.
              </span>
            )}
          </div>
        </FormSection>
      </Section>

      <Section title="Version History" divider={false}>
        <DataTable
          rows={polData.history || []}
          columns={[
            { key: 'version', label: 'Version' },
            { key: 'change_reason', label: 'Reason', render: (v) => v || 'Initial' },
            {
              key: 'diff',
              label: 'Changes vs previous',
              render: (d) =>
                d && Object.keys(d).length > 0
                  ? Object.entries(d).map(([k, v]) => `${k}: ${v.from}→${v.to}`).join(', ')
                  : '—',
            },
            {
              key: 'actions',
              label: '',
              align: 'right',
              render: (_, row) => (
                <Button size="sm" variant="text" icon={<RotateCcw size={13} />} onClick={async () => {
                  await adminConsoleApi.restorePolicy(row.id);
                  qc.invalidateQueries({ queryKey: ['admin-policies'] });
                  toast.success(`Restored ${row.version} as a new version.`);
                }}>Restore</Button>
              ),
            },
          ]}
        />
      </Section>
    </div>
  );
}

export function AdminCircularsSection() {
  const qc = useQueryClient();
  const { data = { items: [] }, isLoading } = useQuery({
    queryKey: ['admin-circulars'],
    queryFn: () => adminConsoleApi.getCirculars({ page: 1, page_size: 50 }).then((r) => r.data),
  });

  return (
    <DataTable
      loading={isLoading}
      rows={data.items}
      columns={[
        { key: 'circular_number', label: 'Number', render: (v) => v || 'Draft' },
        { key: 'departments', label: 'Departments', render: (ds, r) => (r.is_all_departments ? 'All' : (ds || []).map((d) => d.code).join(', ')) },
        { key: 'title', label: 'Title' },
        { key: 'status', label: 'Status' },
        { key: 'read_count', label: 'Reads', align: 'right', render: (v, r) => `${v} / ${r.recipient_count}` },
        {
          key: 'actions', label: '', align: 'right',
          render: (_, r) =>
            r.status === 'published' ? (
              <Button size="sm" variant="text" onClick={async () => {
                await circularsApi.withdraw(r.id);
                qc.invalidateQueries({ queryKey: ['admin-circulars'] });
                toast.success(`Withdrew ${r.circular_number}`);
              }}>Withdraw</Button>
            ) : null,
        },
      ]}
    />
  );
}

export function AdminAuditSection() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [selected, setSelected] = useState(null);

  const { data = { items: [], total: 0 }, isLoading } = useQuery({
    queryKey: ['admin-audit-paged', page, q, entity, action],
    queryFn: () =>
      adminConsoleApi
        .getAuditLogsPaged({
          page,
          page_size: 25,
          ...(q.trim() ? { q: q.trim() } : {}),
          ...(entity.trim() ? { entity: entity.trim() } : {}),
          ...(action.trim() ? { action: action.trim() } : {}),
        })
        .then((r) => r.data),
  });

  const handleExport = async () => {
    const res = await adminConsoleApi.exportAuditLogsCsv({ q: q.trim() || undefined, entity: entity.trim() || undefined, action: action.trim() || undefined });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'audit_logs_export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <input placeholder="Search reason or action…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={ctrlStyle()} />
          <input placeholder="Entity (e.g. user)" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }} style={ctrlStyle()} />
          <input placeholder="Action" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} style={ctrlStyle()} />
        </div>
        <Button size="sm" variant="secondary" icon={<Download size={14} />} onClick={handleExport}>Export CSV</Button>
      </div>

      <DataTable
        loading={isLoading}
        rows={data.items}
        onRowClick={(r) => setSelected(r)}
        columns={[
          { key: 'created_at', label: 'Timestamp', render: (v) => (v ? new Date(v).toLocaleString('en-IN') : '—') },
          { key: 'actor_name', label: 'Actor' },
          { key: 'action', label: 'Action' },
          { key: 'entity', label: 'Entity' },
          { key: 'entity_id', label: 'ID' },
          { key: 'reason', label: 'Reason', render: (v) => v || '—' },
        ]}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 13, color: 'var(--text-muted)' }}>
        <span>Page {page} ({data.total} total immutable entries)</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button size="sm" variant="secondary" disabled={page * 25 >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? `Audit #${selected.id} · ${selected.action}` : 'Audit Detail'} width={500}>
        {selected && (
          <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><strong>Actor:</strong> {selected.actor_name}</div>
            <div><strong>Entity:</strong> {selected.entity} #{selected.entity_id}</div>
            <div><strong>Reason:</strong> {selected.reason || '—'}</div>
            <div>
              <strong>Old value (PII redacted):</strong>
              <pre style={{ background: 'var(--bg)', padding: 10, borderRadius: 6, overflowX: 'auto', fontSize: 12 }}>{selected.old_value || '—'}</pre>
            </div>
            <div>
              <strong>New value (PII redacted):</strong>
              <pre style={{ background: 'var(--bg)', padding: 10, borderRadius: 6, overflowX: 'auto', fontSize: 12 }}>{selected.new_value || '—'}</pre>
            </div>
          </div>
        )}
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
