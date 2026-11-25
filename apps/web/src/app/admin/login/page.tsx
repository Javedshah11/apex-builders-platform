import Link from 'next/link';
import { Brand } from '@/components/ui';
import { LoginForm } from '@/components/admin/admin-client';
export default function LoginPage() {
  return (
    <main id="main-content" className="admin-login">
      <aside>
        <Brand light />
        <p className="small-label">APEX STAFF PORTAL</p>
        <h1>
          Built on trust.
          <br />
          <em>Managed with care.</em>
        </h1>
        <p>A secure workspace for the people behind the vision.</p>
        <Link href="/">← Back to the public website</Link>
      </aside>
      <section>
        <div className="admin-login-card">
          <p className="eyebrow">AUTHORIZED PERSONNEL</p>
          <h2>Welcome back.</h2>
          <p className="admin-muted">Sign in to your APEX staff account.</p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
