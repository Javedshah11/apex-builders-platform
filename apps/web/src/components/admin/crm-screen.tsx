import { requireAdmin } from '@/lib/admin';
import { CrmClient, type CrmView } from './crm-client';
export async function CrmScreen({ view, id }: { view: CrmView; id?: string }) {
  const session = await requireAdmin();
  if (
    !session.permissions.includes(
      view === 'reports' ? 'crm:reports' : 'crm:read',
    )
  )
    return (
      <main id="main-content" className="admin-main">
        <h1>Access restricted.</h1>
        <p>Your role cannot access this CRM view.</p>
      </main>
    );
  return (
    <CrmClient
      key={session.staff.id + view + (id ?? '')}
      view={view}
      id={id}
      permissions={session.permissions}
      actorId={session.staff.id}
      actorRole={session.staff.role}
    />
  );
}
