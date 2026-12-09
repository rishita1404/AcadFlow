import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { facultyApi } from '../../api/endpoints.js';
import useIsMobile from '../../hooks/useIsMobile.js';
import { formatPct } from '../../utils/format.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SummaryStrip from '../../components/ui/SummaryStrip.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import Button from '../../components/ui/Button.jsx';
import { Skeleton, ErrorState } from '../../components/ui/Skeleton.jsx';
import InterventionModal from '../../components/InterventionModal.jsx';
import { selectStyle } from '../../styles/pageStyles.js';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';

export default function FacultyMentees() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const bandFilter = searchParams.get('band') || 'ALL';
  const searchQuery = searchParams.get('q') || '';
  const [selectedMentee, setSelectedMentee] = useState(null);
  const [interventionModalOpen, setInterventionModalOpen] = useState(false);

  const setParam = (key, val, defaultVal = '') => {
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      if (!val || val === defaultVal) p.delete(key);
      else p.set(key, val);
      return p;
    }, { replace: true });
  };

  const { data: mentees = [], isLoading, error, dataUpdatedAt } = useQuery({
    queryKey: ['faculty-mentees-list'],
    queryFn: () => facultyApi.getMentees().then(r => r.data || []),
  });

  const menteeList = Array.isArray(mentees) ? mentees : (mentees.items || []);

  if (isLoading) return <Skeleton lines={8} />;
  if (error) {
    return (
      <ErrorState
        message="You do not have active mentor assignments in the system, or the mentee list failed to load."
        retry={() => navigate('/faculty/home')}
      />
    );
  }

  const filteredMentees = menteeList.filter(m => {
    if (bandFilter !== 'ALL' && (m.worst_risk_band || 'Safe') !== bandFilter) return false;
    return true;
  });

  const safeCount = menteeList.filter(m => (m.worst_risk_band || 'Safe') === 'Safe').length;
  const watchCount = menteeList.filter(m => m.worst_risk_band === 'Watch').length;
  const riskCount = menteeList.filter(m => m.worst_risk_band === 'At risk' || m.worst_risk_band === 'Critical').length;
  const lastUpdated = dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined;

  if (isMobile) {
    const mobileFiltered = filteredMentees.filter((m) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return `${m.name || ''} ${m.roll_no || ''}`.toLowerCase().includes(q);
    });

    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
          <div>
            <h1 className="mob-reg-title">My Mentees ({menteeList.length})</h1>
            <div className="mob-reg-sub">{safeCount} on track · {riskCount} needs attention</div>
          </div>
          <button type="button" className="mob-btn-secondary" style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }} onClick={() => navigate('/faculty/leave-inbox')}>
            Leave Inbox
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 130px', gap: 8, margin: '12px 0 8px' }}>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder="Search name or roll no..."
            aria-label="Search mentees"
            className="mob-input"
          />
          <select
            aria-label="Filter by risk band"
            value={bandFilter}
            onChange={(e) => setParam('band', e.target.value, 'ALL')}
            className="mob-select"
          >
            <option value="ALL">All ({menteeList.length})</option>
            <option value="Critical">Needs support</option>
            <option value="At risk">Needs attention</option>
            <option value="Watch">Keep an eye</option>
            <option value="Safe">On track</option>
          </select>
        </div>

        <div className="mob-reg-list">
          {mobileFiltered.length === 0 ? (
            <div className="mob-empty">No mentees match your filter.</div>
          ) : (
            mobileFiltered.map((m) => {
              const band = m.worst_risk_band || 'Safe';
              const isCrit = band === 'Critical' || band === 'At risk';
              const Icon = isCrit ? AlertTriangle : band === 'Safe' ? CheckCircle2 : Clock;
              const color = isCrit ? 'var(--crit-fg)' : band === 'Safe' ? 'var(--ok-fg)' : 'var(--watch-fg)';
              return (
                <div
                  key={m.student_id}
                  className="mob-reg-row"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/faculty/mentees/${m.student_id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty/mentees/${m.student_id}`); } }}
                    style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                  >
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-900)' }}>{m.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                      {m.roll_no} · {formatPct(m.overall_attendance_pct)} ·{' '}
                      <span style={{ color, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <Icon size={12} /> {band}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mob-btn-secondary"
                    style={{ minHeight: 40, padding: '0 12px', flexShrink: 0 }}
                    onClick={() => { setSelectedMentee(m); setInterventionModalOpen(true); }}
                  >
                    Log
                  </button>
                </div>
              );
            })
          )}
        </div>

        {interventionModalOpen && selectedMentee && (
          <InterventionModal
            isOpen={interventionModalOpen}
            onClose={() => { setInterventionModalOpen(false); setSelectedMentee(null); }}
            studentId={selectedMentee.student_id}
            studentName={selectedMentee.name}
          />
        )}
      </div>
    );
  }

  const columns = [
    {
      key: 'name',
      label: 'Mentee',
      sortValue: (m) => `${m.name} ${m.roll_no}`,
      render: (_, m) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--ink-900)' }}>{m.name}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{m.roll_no}</div>
        </div>
      ),
    },
    {
      key: 'overall_attendance_pct',
      label: 'Overall Attendance',
      numeric: true,
      sortValue: (m) => m.overall_attendance_pct ?? -1,
      render: (val) => (
        <strong style={{ color: val != null && val >= 75 ? 'var(--ok-fg)' : 'var(--crit-fg)' }}>
          {formatPct(val)}
        </strong>
      ),
    },
    {
      key: 'worst_risk_band',
      label: 'Risk Band',
      render: (val) => <StatusBadge band={val || 'Safe'} size="sm" />,
    },
    {
      key: 'courses_count',
      label: 'Courses',
      numeric: true,
      sortValue: (m) => m.courses_count ?? m.courses?.length ?? 0,
      render: (_, m) => m.courses_count ?? m.courses?.length ?? '—',
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (_, m) => (
        <div style={{ display: 'inline-flex', gap: 6 }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedMentee(m);
              setInterventionModalOpen(true);
            }}
          >
            Log Action
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/faculty/mentees/${m.student_id}`);
            }}
          >
            Profile →
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 1440, margin: '0 auto', paddingBottom: 'var(--space-8)', color: 'var(--text)' }}>
      <PageHeader
        breadcrumbs={[
          { label: 'Faculty Home', to: '/faculty/home' },
          { label: 'Mentee Cohort' },
        ]}
        title={`My Mentees (${menteeList.length})`}
        description="Active mentorship roster — multi-course buffer tracking, risk status, and intervention logs."
        lastUpdated={lastUpdated}
        actions={(
          <Button variant="secondary" onClick={() => navigate('/faculty/leave-inbox')}>
            Leave Inbox
          </Button>
        )}
      />

      <SummaryStrip
        items={[
          { label: 'Total Mentees', value: menteeList.length },
          { label: 'On Track', value: safeCount, color: 'var(--ok-fg)' },
          { label: 'Keep an Eye', value: watchCount, color: 'var(--watch-fg)' },
          { label: 'Needs Attention / Support', value: riskCount, color: riskCount > 0 ? 'var(--crit-fg)' : 'var(--ok-fg)' },
        ]}
      />

      <DataTable
        columns={columns}
        rows={filteredMentees.map(m => ({ ...m, key: m.student_id }))}
        searchable
        searchPlaceholder="Search by mentee name or roll no..."
        searchValue={searchQuery}
        onSearchChange={(val) => setParam('q', val)}
        filterSlot={(
          <select
            aria-label="Filter by risk band"
            value={bandFilter}
            onChange={e => setParam('band', e.target.value, 'ALL')}
            style={selectStyle}
          >
            <option value="ALL">All Bands ({menteeList.length})</option>
            <option value="Critical">Needs support</option>
            <option value="At risk">Needs attention</option>
            <option value="Watch">Keep an eye</option>
            <option value="Safe">On track</option>
          </select>
        )}
        onRowClick={(m) => navigate(`/faculty/mentees/${m.student_id}`)}
        emptyTitle="No mentees match"
        emptyMessage="Adjust your search or risk band filter."
      />

      {interventionModalOpen && selectedMentee && (
        <InterventionModal
          isOpen={interventionModalOpen}
          onClose={() => { setInterventionModalOpen(false); setSelectedMentee(null); }}
          studentId={selectedMentee.student_id}
          studentName={selectedMentee.name}
        />
      )}
    </div>
  );
}
