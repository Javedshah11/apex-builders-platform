import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
export type AdminSession = {
  staff: { id: string; username: string; displayName: string; role: string };
  permissions: string[];
  activeSessions: number;
  csrfToken: string;
  expiresAt: string;
};
export async function adminRequest(path: string): Promise<Response> {
  const store = await cookies();
  const cookie = ['apex_staff', '__Host-apex_staff']
    .flatMap((name) => {
      const value = store.get(name)?.value;
      return value && /^[a-f0-9]{64}$/.test(value) ? [`${name}=${value}`] : [];
    })
    .join('; ');
  const response = await fetch(
    `${process.env.API_URL ?? 'http://127.0.0.1:4000'}/api/${path}`,
    {
      headers: { cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    },
  );
  if (response.status === 401) redirect('/admin/login');
  return response;
}
export async function requireAdmin(): Promise<AdminSession> {
  const response = await adminRequest('auth/session');
  if (!response.ok) throw new Error('Administration service unavailable');
  return response.json();
}
