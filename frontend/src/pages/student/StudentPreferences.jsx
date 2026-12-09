import useIsMobile from '../../hooks/useIsMobile.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { Section } from '../../components/ui/Section.jsx';
import PreferencesPanel from '../../components/PreferencesPanel.jsx';

export default function StudentPreferences() {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <div style={{ paddingBottom: 16 }}>
        <div className="mob-reg-header" style={{ marginBottom: 12 }}>
          <h1 className="mob-reg-title">Preferences</h1>
          <div className="mob-reg-sub">Deadline reminders and delivery channels</div>
        </div>
        <PreferencesPanel />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', color: 'var(--text)' }}>
      <PageHeader
        title="Notification & Reminder Preferences"
        subtitle="Customize how and when you receive proactive assignment and attendance alerts."
      />
      <Section divider={false}>
        <PreferencesPanel />
      </Section>
    </div>
  );
}
