import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { interventionApi } from '../api/endpoints.js';
import Section from './ui/Section.jsx';
import Button from './ui/Button.jsx';
import { toast } from './ui/Toast.jsx';
import { getLocalDateStr } from '../utils/format.js';

export default function FollowUpsPanel({ daysAhead = 7 }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [updatingId, setUpdatingId] = useState(null);

  const { data: followUps = [], isLoading, error } = useQuery({
    queryKey: ['follow-ups-due', daysAhead],
    queryFn: () => interventionApi.getFollowUpsDue(daysAhead).then((r) => r.data || []),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, outcome }) => interventionApi.update(id, { outcome }),
    onSuccess: () => {
      queryClient.invalidateQueries(['follow-ups-due']);
      queryClient.invalidateQueries(['interventions']);
      toast.success('Follow-up marked as recovered.');
      setUpdatingId(null);
    },
    onError: () => {
      toast.error('Unable to close follow-up. Please try again.');
      setUpdatingId(null);
    },
  });

  if (isLoading) {
    return (
      <Section title="Follow-ups Due" divider={false}>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>Checking scheduled follow-ups...</p>
      </Section>
    );
  }

  if (error) {
    return null;
  }

  const today = getLocalDateStr();

  return (
    <Section
      title={`Follow-ups Due (${followUps.length})`}
      description={`Student check-ins scheduled within the next ${daysAhead} days`}
      divider={false}
    >
      {followUps.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
          No urgent student follow-ups scheduled for this period.
        </p>
      ) : (
        <div style={{ borderTop: '1px solid var(--border)' }}>
          {followUps.map((item) => {
            const isOverdue = item.follow_up_on && item.follow_up_on < today;
            const isToday = item.follow_up_on === today;

            return (
              <div
                key={item.id}
                style={{
                  padding: '12px 0',
                  borderBottom: '1px solid var(--border)',
                  fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 4 }}>
                  <div style={{ fontWeight: 700, color: isOverdue ? 'var(--risk-fg)' : 'var(--ink-900)' }}>
                    {item.student_name || `Student #${item.student_id}`}
                    {item.student_roll_no && (
                      <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: 6 }}>
                        ({item.student_roll_no})
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, color: isOverdue ? 'var(--risk-fg)' : isToday ? 'var(--accent)' : 'var(--text-muted)' }}>
                    {isOverdue ? `Overdue (${item.follow_up_on})` : isToday ? 'Today' : item.follow_up_on}
                  </span>
                </div>

                <div style={{ color: 'var(--text)', marginBottom: 8 }}>
                  {item.note}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Risk at log: <strong>{Number(item.score_at_creation).toFixed(1)}</strong> ({item.band_at_creation})
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={updatingId === item.id}
                      onClick={() => {
                        setUpdatingId(item.id);
                        updateMutation.mutate({ id: item.id, outcome: 'recovered' });
                      }}
                    >
                      ✓ Mark Recovered
                    </Button>
                    <Button variant="text" size="sm" onClick={() => navigate(`/faculty/mentees/${item.student_id}`)}>
                      Details →
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
