import { CrmScreen } from '@/components/admin/crm-screen';
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <CrmScreen view="lead" id={(await params).id} />;
}
