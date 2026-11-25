import { requireAdmin } from '@/lib/admin';
import { ApprovedInventory } from '@/components/admin/property-client';
export default async function InventoryPage() {
  const session = await requireAdmin();
  if (!session.permissions.includes('inventory:read'))
    return (
      <main id="main-content" className="admin-main">
        <h1>Access restricted.</h1>
      </main>
    );
  return <ApprovedInventory />;
}
