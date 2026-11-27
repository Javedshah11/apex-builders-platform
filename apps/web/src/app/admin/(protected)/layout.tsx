import { Suspense } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/ui';
import { requireAdmin } from '@/lib/admin';
import { SessionActions } from '@/components/admin/admin-client';
async function ProtectedShell({ children }: { children: React.ReactNode }) {
  const session = await requireAdmin();
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Brand light />
        <span className="small-label">ADMINISTRATION</span>
        <nav aria-label="Administration">
          <Link href="/admin">Workspace</Link>
          <Link href="/admin/security">My account & MFA</Link>
          {session.permissions.includes('crm:read') && (
            <Link href="/admin/crm">Sales & customer service</Link>
          )}
          {session.permissions.includes('property:read') && (
            <Link href="/admin/projects">Developments & inventory</Link>
          )}
          {session.permissions.includes('inventory:read') && (
            <Link href="/admin/inventory">Approved inventory</Link>
          )}
          {session.permissions.includes('staff:read') && (
            <Link href="/admin/staff">Staff directory</Link>
          )}
          {session.permissions.includes('settings:read') && (
            <Link href="/admin/settings">Security & activity</Link>
          )}
          <Link href="/">Public website ↗</Link>
        </nav>
        <p>
          {session.staff.displayName}
          <small>{session.staff.role.replaceAll('_', ' ')}</small>
        </p>
      </aside>
      <div className="admin-workspace">
        <header className="admin-header">
          <span>APEX / Staff workspace</span>
          <SessionActions />
        </header>
        {children}
      </div>
    </div>
  );
}
export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="section container" role="status">
          Checking staff access…
        </main>
      }
    >
      <ProtectedShell>{children}</ProtectedShell>
    </Suspense>
  );
}
