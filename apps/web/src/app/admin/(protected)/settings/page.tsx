import { adminRequest, requireAdmin } from '@/lib/admin';
import { SettingsForm } from '@/components/admin/admin-client';
type Audit = {
  id: string;
  event: string;
  actorId: string | null;
  subjectId: string | null;
  createdAt: string;
};
export default async function SettingsPage() {
  const session = await requireAdmin();
  const response = await adminRequest('admin/settings');
  if (response.status === 403)
    return (
      <main id="main-content" className="admin-main">
        <h1>Access restricted.</h1>
        <p>Your role cannot view security settings.</p>
      </main>
    );
  if (!response.ok) throw new Error('Security service unavailable');
  const settings = await response.json();
  const auditResponse = await adminRequest('admin/audit');
  const events: Audit[] = auditResponse.ok ? await auditResponse.json() : [];
  return (
    <main id="main-content" className="admin-main">
      <p className="eyebrow">SECURITY & ACCOUNTABILITY</p>
      <h1>Security settings.</h1>
      <section className="admin-panel">
        <h2>Account provisioning</h2>
        <SettingsForm
          enabled={settings.staffCreationEnabled}
          canWrite={session.permissions.includes('settings:write')}
        />
      </section>
      <section className="admin-panel">
        <h2>Security activity</h2>
        <p className="admin-muted">
          Most recent 100 persisted events. Passwords, cookies and session
          secrets are never included.
        </p>
        {!events.length ? (
          <p>No activity available.</p>
        ) : (
          <div className="admin-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Timestamp (UTC)</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td>{event.event}</td>
                    <td>{new Date(event.createdAt).toISOString()}</td>
                    <td>{event.actorId ?? 'Unauthenticated'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
