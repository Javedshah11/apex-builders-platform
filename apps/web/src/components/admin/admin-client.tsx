'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { AdminSession } from '@/lib/admin';

async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  csrf?: string,
) {
  const response = await fetch('/api/staff/' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      Array.isArray(data.message)
        ? data.message.join('. ')
        : (data.message ?? 'Request failed'),
    );
  return data;
}
async function mutate(path: string, method: string, body: unknown) {
  const session = await request('auth/session');
  return request(path, method, body, session.csrfToken);
}
export function LoginForm() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    try {
      await request('auth/login', 'POST', {
        username: String(data.get('username')),
        password: String(data.get('password')),
      });
      // A full document transition clears retained customer views from another identity.
      window.location.replace(new URL('/admin', window.location.origin).href);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" className="admin-form" onSubmit={submit}>
      <label>
        Username
        <input
          name="username"
          autoComplete="username"
          required
          minLength={3}
          maxLength={64}
        />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
        />
      </label>
      <button className="button button-navy" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in securely'}
      </button>
      {error && <p role="alert">{error}</p>}
      <p className="admin-muted">
        Access is restricted to authorized staff. Initial access is created
        through the local bootstrap command.
      </p>
    </form>
  );
}
export function SessionActions() {
  const router = useRouter();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function action(path: string) {
    setBusy(true);
    setMessage('');
    try {
      await mutate(path, 'POST', {});
      if (path === 'auth/logout') {
        window.location.replace(
          new URL('/admin/login', window.location.origin).href,
        );
      } else {
        setMessage('Session rotated. The previous credential is invalid.');
        router.refresh();
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Unable to update session',
      );
    } finally {
      setBusy(false);
    }
  }
  // Rotate the current session periodically without extending its absolute expiry.
  useEffect(() => {
    const timer = setInterval(
      () => {
        void mutate('auth/rotate', 'POST', {}).catch(() => {
          window.location.replace(
            new URL('/admin/login', window.location.origin).href,
          );
        });
      },
      15 * 60 * 1000,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="admin-session-actions">
      <button
        className="text-link"
        disabled={busy}
        onClick={() => action('auth/rotate')}
      >
        Rotate session
      </button>
      <button
        className="text-link"
        disabled={busy}
        onClick={() => action('auth/logout')}
      >
        Sign out
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
type Staff = {
  id: string;
  username: string;
  displayName: string;
  role: string;
  active: boolean;
  createdAt: string;
};
const roles = ['SUPER_ADMIN', 'ADMIN', 'PROJECT_MANAGER', 'SALES_AGENT'];
export function StaffManagement({
  initial,
  session,
}: {
  initial: Staff[];
  session: AdminSession;
}) {
  const [items, setItems] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const superAdmin = session.staff.role === 'SUPER_ADMIN';
  const allowedRoles = superAdmin ? roles : ['PROJECT_MANAGER', 'SALES_AGENT'];
  async function perform(work: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      setItems(await request('admin/staff'));
      setNotice('Staff records updated.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      data = new FormData(form);
    await perform(async () => {
      await mutate('admin/staff', 'POST', {
        username: String(data.get('username')),
        displayName: String(data.get('displayName')),
        password: String(data.get('password')),
        role: String(data.get('role')),
      });
      form.reset();
    });
  }
  return (
    <>
      <section className="admin-panel">
        <h2>Staff directory</h2>
        <p className="admin-muted">
          Accounts are disabled rather than deleted. Role and status changes
          revoke active sessions.
        </p>
        {!items.length && <p>No staff records.</p>}
        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((staff) => {
                const editable =
                  superAdmin ||
                  ['PROJECT_MANAGER', 'SALES_AGENT'].includes(staff.role);
                return (
                  <tr key={staff.id}>
                    <td>
                      <strong>{staff.displayName}</strong>
                      <small>{staff.username}</small>
                    </td>
                    <td>{staff.role.replaceAll('_', ' ')}</td>
                    <td>{staff.active ? 'Active' : 'Disabled'}</td>
                    <td>
                      {editable && (
                        <details>
                          <summary>Manage {staff.username}</summary>
                          <form
                            className="admin-form"
                            onSubmit={(event) => {
                              event.preventDefault();
                              const data = new FormData(event.currentTarget);
                              void perform(() =>
                                mutate(`admin/staff/${staff.id}`, 'PATCH', {
                                  displayName: String(data.get('displayName')),
                                  ...(superAdmin
                                    ? { role: String(data.get('role')) }
                                    : {}),
                                }),
                              );
                            }}
                          >
                            <label>
                              Display name
                              <input
                                name="displayName"
                                defaultValue={staff.displayName}
                                required
                                minLength={2}
                                maxLength={100}
                              />
                            </label>
                            {superAdmin && (
                              <label>
                                Role
                                <select name="role" defaultValue={staff.role}>
                                  {roles.map((role) => (
                                    <option key={role}>{role}</option>
                                  ))}
                                </select>
                              </label>
                            )}
                            <button
                              disabled={busy}
                              className="button button-navy"
                            >
                              Save staff details
                            </button>
                          </form>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void perform(() =>
                                mutate(`admin/staff/${staff.id}`, 'PATCH', {
                                  active: !staff.active,
                                }),
                              )
                            }
                          >
                            {staff.active
                              ? 'Disable account'
                              : 'Enable account'}
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void perform(() =>
                                mutate(
                                  `admin/staff/${staff.id}/revoke`,
                                  'POST',
                                  {},
                                ),
                              )
                            }
                          >
                            Revoke all sessions
                          </button>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="admin-panel">
        <h2>Create staff account</h2>
        <form className="admin-form" onSubmit={create}>
          <label>
            Username
            <input
              name="username"
              required
              pattern="[a-zA-Z][a-zA-Z0-9_.-]{2,63}"
              autoComplete="off"
            />
          </label>
          <label>
            Display name
            <input name="displayName" required minLength={2} maxLength={100} />
          </label>
          <label>
            Initial password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={15}
              maxLength={72}
            />
            <small>
              Unique passphrase: 15+ characters, at most 72 UTF-8 bytes. Share
              through an approved private channel.
            </small>
          </label>
          <label>
            Role
            <select name="role" defaultValue="SALES_AGENT">
              {allowedRoles.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
          </label>
          <button className="button button-navy" disabled={busy}>
            {busy ? 'Working…' : 'Create staff account'}
          </button>
        </form>
      </section>
      {error && (
        <p className="admin-message" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="admin-message" role="status">
          {notice}
        </p>
      )}
      <Link className="text-link" href="/admin/settings">
        Security settings and activity
      </Link>
    </>
  );
}
export function SettingsForm({
  enabled,
  canWrite,
}: {
  enabled: boolean;
  canWrite: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      await mutate('admin/settings', 'PATCH', {
        staffCreationEnabled: data.get('enabled') === 'on',
      });
      setMessage('Security setting saved and audited.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to save');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="admin-form" onSubmit={submit}>
      <label className="admin-check">
        <input
          name="enabled"
          type="checkbox"
          defaultChecked={enabled}
          disabled={!canWrite}
        />
        Allow creating additional staff accounts
      </label>
      <p className="admin-muted">
        Only Super Admins can change security settings. This does not disable
        existing accounts.
      </p>
      {canWrite && (
        <button className="button button-navy" disabled={busy}>
          {busy ? 'Saving…' : 'Save security setting'}
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </form>
  );
}
