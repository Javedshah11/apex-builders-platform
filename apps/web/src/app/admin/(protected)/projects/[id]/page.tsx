import { requireAdmin } from '@/lib/admin';
import { ProjectWorkspace } from '@/components/admin/property-client';
export default async function ProjectAdminPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAdmin();
  if (!session.permissions.includes('property:read'))
    return (
      <main id="main-content" className="admin-main">
        <h1>Access restricted.</h1>
      </main>
    );
  return (
    <ProjectWorkspace
      id={(await params).id}
      canPublish={session.permissions.includes('property:publish')}
      canAssign={session.permissions.includes('property:assign')}
    />
  );
}
