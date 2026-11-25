import { adminRequest, requireAdmin } from '@/lib/admin';
import { StaffManagement } from '@/components/admin/admin-client';
export default async function StaffPage() {
  const session = await requireAdmin();
  const response = await adminRequest('admin/staff');
  if (response.status === 403)
    return (
      <main id="main-content" className="admin-main">
        <h1>Access restricted.</h1>
        <p>Your role cannot manage staff.</p>
      </main>
    );
  if (!response.ok) throw new Error('Staff service unavailable');
  return (
    <main id="main-content" className="admin-main">
      <p className="eyebrow">PEOPLE & ACCESS</p>
      <h1>Staff management.</h1>
      <StaffManagement initial={await response.json()} session={session} />
    </main>
  );
}
