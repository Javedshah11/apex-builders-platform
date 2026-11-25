import { requireAdmin } from '@/lib/admin';
import { PropertyProjects } from '@/components/admin/property-client';
export default async function ProjectsAdminPage() {
  const session = await requireAdmin();
  if (!session.permissions.includes('property:read'))
    return (
      <main id="main-content" className="admin-main">
        <h1>Access restricted.</h1>
      </main>
    );
  return (
    <PropertyProjects
      canCreate={session.permissions.includes('property:publish')}
    />
  );
}
