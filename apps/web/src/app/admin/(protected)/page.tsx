import { requireAdmin } from '@/lib/admin';
export default async function Dashboard() {
  const session = await requireAdmin();
  return (
    <main id="main-content" className="admin-main">
      <p className="eyebrow">YOUR WORKSPACE</p>
      <h1>Welcome, {session.staff.displayName}.</h1>
      <p className="admin-muted">
        Your identity and access are verified against the staff database on
        every protected request.
      </p>
      <div className="admin-summary-grid">
        <section className="admin-panel">
          <h2>Your access</h2>
          <p>{session.staff.role.replaceAll('_', ' ')}</p>
          <p>{session.staff.username}</p>
        </section>
        <section className="admin-panel">
          <h2>Active sessions</h2>
          <strong className="admin-number">{session.activeSessions}</strong>
          <p>Sessions belonging to your staff identity.</p>
        </section>
        <section className="admin-panel">
          <h2>Session policy</h2>
          <p>30-minute idle expiry · 8-hour absolute expiry.</p>
          <p>Credentials rotate every 15 minutes while the portal is open.</p>
        </section>
      </div>
      <section className="admin-panel">
        <h2>Authorized capabilities</h2>
        <ul>
          {session.permissions.map((permission) => (
            <li key={permission}>{permission}</li>
          ))}
        </ul>
        <p className="admin-muted">
          Open property management or sales and customer service from the
          navigation according to your permissions. CRM reports use persisted
          records.
        </p>
      </section>
    </main>
  );
}
