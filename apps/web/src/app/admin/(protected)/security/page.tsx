import { requireAdmin } from '@/lib/admin';
import { AccountSecurity } from '@/components/admin/account-security';
export default async function SecurityPage() {
  const session = await requireAdmin();
  return (
    <AccountSecurity
      canPrivacy={session.permissions.includes('crm:configure')}
      canAssist={session.permissions.includes('staff:roles')}
    />
  );
}
