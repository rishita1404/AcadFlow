import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { preferencesApi } from '../api/endpoints.js';
import Button from './ui/Button.jsx';
import { toast } from './ui/Toast.jsx';

const DEFAULT_OFFSETS = { offset7d: true, offset2d: true, offset24h: true, overdue: true };
const DEFAULT_CHANNELS = { inApp: true, email: true, push: false };

export default function PreferencesPanel() {
  const qc = useQueryClient();
  const [offsets, setOffsets] = useState(DEFAULT_OFFSETS);
  const [channels, setChannels] = useState(DEFAULT_CHANNELS);
  const [saved, setSaved] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-preferences'],
    queryFn: () => preferencesApi.get().then((r) => r.data),
  });

  useEffect(() => {
    if (data) {
      if (data.offsets) setOffsets({ ...DEFAULT_OFFSETS, ...data.offsets });
      if (data.channels) setChannels({ ...DEFAULT_CHANNELS, ...data.channels });
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (payload) => preferencesApi.update(payload).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-preferences'] });
      setSaved(true);
      toast.success('Notification preferences saved.');
      setTimeout(() => setSaved(false), 2500);
    },
    onError: () => {
      toast.error('Could not save preferences.');
    },
  });

  const handleSave = (e) => {
    e.preventDefault();
    saveMutation.mutate({ offsets, channels });
  };

  if (isLoading) {
    return (
      <div style={{ padding: 'var(--space-4) 0', color: 'var(--text-muted)', fontSize: 13 }}>
        Loading preferences…
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ padding: 'var(--space-4) 0', color: 'var(--crit-fg)', fontSize: 13 }}>
        <p style={{ margin: '0 0 8px' }}>Could not load preferences.</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} style={{ maxWidth: 640 }}>
      <div style={{ marginBottom: 'var(--space-5)' }}>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 15, fontWeight: 600, color: 'var(--ink-900)', margin: '0 0 10px' }}>
          Deadline Reminder Offsets
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid var(--border)' }}>
          {[
            { key: 'offset7d', label: '7 days before due date', desc: 'Early notice to plan research or project outline' },
            { key: 'offset2d', label: '2 days before due date', desc: 'Critical preparation reminder' },
            { key: 'offset24h', label: '24 hours before due date', desc: 'Urgent submission check' },
            { key: 'overdue', label: 'Overdue alert (in grace window)', desc: 'Reminder to submit before hard cutoff closes' },
          ].map((opt) => (
            <label key={opt.key} style={rowStyle}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-900)' }}>{opt.label}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{opt.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={offsets[opt.key]}
                onChange={(e) => setOffsets((prev) => ({ ...prev, [opt.key]: e.target.checked }))}
                style={{ width: 17, height: 17, cursor: 'pointer', accentColor: 'var(--accent)' }}
              />
            </label>
          ))}
        </div>
      </div>

      <div style={{ marginBottom: 'var(--space-5)' }}>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 15, fontWeight: 600, color: 'var(--ink-900)', margin: '0 0 10px' }}>
          Delivery Channels
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid var(--border)' }}>
          <label style={rowStyle}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-900)' }}>In-App Bell & Dashboard Badges</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Desktop notification banner and sidebar counter</div>
            </div>
            <input
              type="checkbox"
              checked={channels.inApp}
              onChange={(e) => setChannels((c) => ({ ...c, inApp: e.target.checked }))}
              style={{ width: 17, height: 17, cursor: 'pointer', accentColor: 'var(--accent)' }}
            />
          </label>
          <label style={rowStyle}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-900)' }}>Email Digest</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Daily morning digest for critical warnings and deadlines</div>
            </div>
            <input
              type="checkbox"
              checked={channels.email}
              onChange={(e) => setChannels((c) => ({ ...c, email: e.target.checked }))}
              style={{ width: 17, height: 17, cursor: 'pointer', accentColor: 'var(--accent)' }}
            />
          </label>
        </div>
      </div>

      <div style={{ padding: '12px 14px', background: 'var(--bg)', borderRadius: 'var(--radius-input)', border: '1px solid var(--border)', marginBottom: 'var(--space-5)' }}>
        <div style={{ fontWeight: 600, color: 'var(--ink-900)', fontSize: 13 }}>
          Quiet Hours Protection: 22:00 – 07:00 IST
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0' }}>
          Non-urgent deadline notifications are queued and dispatched at 07:00 IST.
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Button type="submit" variant="primary" loading={saveMutation.isPending}>
          Save Preferences
        </Button>
        {saved && (
          <span style={{ color: 'var(--ok-fg)', fontSize: 13, fontWeight: 600 }}>
            Preferences saved
          </span>
        )}
      </div>
    </form>
  );
}

const rowStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '12px 4px',
  borderBottom: '1px solid var(--border)',
  cursor: 'pointer',
};
