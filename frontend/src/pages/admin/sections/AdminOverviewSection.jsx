import { useQuery } from '@tanstack/react-query';
import { RefreshCw, AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { adminConsoleApi } from '../../../api/endpoints.js';
import { Section } from '../../../components/ui/Section.jsx';
import Button from '../../../components/ui/Button.jsx';

export function AdminOverviewSection({ onNavigateSection }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => adminConsoleApi.getOverview().then((r) => r.data),
  });

  if (isLoading) return <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading overview…</div>;
  if (isError || !data) {
    return (
      <div style={{ color: 'var(--crit-fg)', fontSize: 13 }}>
        <p>Could not load admin overview.</p>
        <Button size="sm" variant="secondary" onClick={() => refetch()}>Retry</Button>
      </div>
    );
  }

  const na = data.needs_attention || {};
  const sys = data.system_status || {};

  return (
    <div>
      {/* System status line */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 14px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-input)',
          marginBottom: 'var(--space-6)',
          fontSize: 13,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {sys.ok ? <CheckCircle2 size={15} style={{ color: 'var(--ok-fg)' }} /> : <AlertCircle size={15} style={{ color: 'var(--crit-fg)' }} />}
          <span>
            System status: <strong>{sys.ok ? 'Operational' : 'Degraded'}</strong> · Database: {sys.database_backend} · App v{sys.app_version}
          </span>
        </div>
        <Button size="sm" variant="text" onClick={() => onNavigateSection('health')}>
          System health →
        </Button>
      </div>

      {/* Needs Attention compact lists */}
      <Section title="Needs attention" description="Operational gaps requiring administrator action">
        <div style={{ borderTop: '1px solid var(--border)' }}>
          <AttentionRow
            label="Users without a department"
            count={na.users_without_department?.length || 0}
            detail={(na.users_without_department || []).slice(0, 3).map((u) => u.name).join(', ')}
            onAction={() => onNavigateSection('users')}
          />
          <AttentionRow
            label="Mentees without a mentor"
            count={na.mentees_without_mentor?.length || 0}
            detail={(na.mentees_without_mentor || []).slice(0, 3).map((u) => u.name).join(', ')}
            onAction={() => onNavigateSection('assignments')}
          />
          <AttentionRow
            label="Courses without an instructor"
            count={na.courses_without_instructor?.length || 0}
            detail={(na.courses_without_instructor || []).slice(0, 3).map((c) => c.code).join(', ')}
            onAction={() => onNavigateSection('assignments')}
          />
          <AttentionRow
            label="Failed health checks"
            count={na.failed_health_checks?.length || 0}
            detail={(na.failed_health_checks || []).map((f) => f.service).join(', ')}
            onAction={() => onNavigateSection('health')}
          />
        </div>
      </Section>

      {/* Last 10 admin actions */}
      <Section title="Last 10 admin actions" divider={false}>
        <div style={{ borderTop: '1px solid var(--border)' }}>
          {(data.recent_actions || []).map((a) => (
            <div
              key={a.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 0',
                borderBottom: '1px solid var(--border)',
                fontSize: 13,
              }}
            >
              <div>
                <strong style={{ color: 'var(--ink-900)' }}>{a.action}</strong>
                <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>
                  {a.entity} #{a.entity_id} by {a.actor_name}
                  {a.reason ? ` — ${a.reason}` : ''}
                </span>
              </div>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Clock size={12} />
                {a.created_at ? new Date(a.created_at).toLocaleString('en-IN') : '—'}
              </span>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function AttentionRow({ label, count, detail, onAction }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '12px 0',
        borderBottom: '1px solid var(--border)',
        fontSize: 13,
      }}
    >
      <div>
        <strong style={{ color: 'var(--ink-900)' }}>{label}</strong>
        {detail && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{detail}</div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontWeight: 700, color: count > 0 ? 'var(--watch-fg)' : 'var(--ok-fg)' }}>{count}</span>
        <Button size="sm" variant="text" onClick={onAction}>Inspect</Button>
      </div>
    </div>
  );
}

export function AdminSystemHealthSection() {
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['admin-system-health'],
    queryFn: () => adminConsoleApi.getSystemHealth().then((r) => r.data),
  });

  const rows = data
    ? [
        { name: 'Database', status: data.database?.ok ? 'Healthy' : 'Error', detail: `${data.database?.backend || ''} ${data.database?.error || ''}`.trim() },
        { name: 'MongoDB', status: data.mongodb?.ok ? 'Healthy' : 'Unavailable', detail: data.mongodb?.error || 'Connected' },
        { name: 'Redis', status: data.redis?.ok ? 'Healthy' : 'Fallback', detail: data.redis?.error || 'Connected' },
        { name: 'Background Workers', status: Object.keys(data.workers || {}).length > 0 ? 'Active' : 'Idle', detail: JSON.stringify(data.workers || {}) },
        { name: 'Migration Revision', status: data.migration_revision || 'unknown', detail: `App version ${data.app_version || '1.0.0'}` },
      ]
    : [];

  return (
    <Section
      title="System Health"
      description="Live status of PostgreSQL/SQLite, MongoDB, Redis, background workers, and Alembic revision"
      actions={
        <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} loading={isFetching} onClick={() => refetch()}>
          Refresh
        </Button>
      }
      divider={false}
    >
      {isLoading ? (
        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Checking services…</div>
      ) : (
        <div style={{ borderTop: '1px solid var(--border)' }}>
          {rows.map((r) => (
            <div
              key={r.name}
              style={{
                display: 'grid',
                gridTemplateColumns: '200px 140px 1fr',
                gap: 12,
                padding: '12px 0',
                borderBottom: '1px solid var(--border)',
                fontSize: 13,
              }}
            >
              <strong style={{ color: 'var(--ink-900)' }}>{r.name}</strong>
              <span style={{ fontWeight: 600, color: r.status === 'Healthy' || r.status === 'Active' ? 'var(--ok-fg)' : 'var(--watch-fg)' }}>
                {r.status}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>{r.detail}</span>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
