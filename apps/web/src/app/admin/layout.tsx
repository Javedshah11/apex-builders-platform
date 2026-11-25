import type { Metadata } from 'next';
import './admin.css';
export const metadata: Metadata = {
  title: {
    default: 'Staff Administration | APEX',
    template: '%s | APEX Administration',
  },
  robots: { index: false, follow: false },
};
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="admin-area">{children}</div>;
}
