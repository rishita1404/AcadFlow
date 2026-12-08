import PageHeader from '../../components/ui/PageHeader.jsx';
import { Section } from '../../components/ui/Section.jsx';
import PreferencesPanel from '../../components/PreferencesPanel.jsx';

export default function StudentPreferences() {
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
