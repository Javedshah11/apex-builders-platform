'use client';
import { useEffect, useState, type FormEvent } from 'react';
export function RecoveryClient() {
  const [token, setToken] = useState(''),
    [purpose, setPurpose] = useState(''),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    const t = params.get('token'),
      p = params.get('purpose');
    history.replaceState(null, '', location.pathname);
    queueMicrotask(() => {
      if (
        t &&
        /^[a-f0-9]{64}$/.test(t) &&
        p &&
        ['verify-email', 'reset-password'].includes(p)
      ) {
        setToken(t);
        setPurpose(p);
      }
    });
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    const values = new FormData(e.currentTarget);
    try {
      const body = token
        ? {
            token,
            purpose,
            ...(purpose === 'reset-password'
              ? {
                  newPassword: String(values.get('newPassword')),
                  code: String(values.get('code') ?? '') || undefined,
                }
              : {}),
          }
        : { username: String(values.get('username')) };
      const r = await fetch(
        '/api/staff/auth/recovery/' + (token ? 'complete' : 'request'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify(body),
        },
      );
      const data = await r.json();
      if (!r.ok)
        throw new Error(
          Array.isArray(data.message)
            ? data.message.join('. ')
            : (data.message ?? 'Recovery unavailable'),
        );
      setMessage(token ? 'Account updated. Sign in again.' : data.message);
      if (token) setToken('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Recovery unavailable');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main id="main-content" className="admin-login">
      <section className="admin-panel">
        <h1>Account recovery</h1>
        <p>
          Recovery uses a previously verified address and a configured email
          provider. Requests do not reveal whether an account exists. No
          delivery is claimed when a provider is unavailable.
        </p>
        <form method="post" className="admin-form" onSubmit={submit}>
          {!token ? (
            <label>
              Username
              <input
                name="username"
                required
                minLength={3}
                maxLength={64}
                autoComplete="username"
              />
            </label>
          ) : purpose === 'reset-password' ? (
            <>
              <label>
                New password
                <input
                  name="newPassword"
                  type="password"
                  required
                  minLength={15}
                  maxLength={72}
                  autoComplete="new-password"
                />
              </label>
              <label>
                Authenticator or recovery code (if enrolled)
                <input
                  name="code"
                  autoComplete="one-time-code"
                  maxLength={64}
                />
              </label>
            </>
          ) : (
            <p>Confirm ownership of this recovery address.</p>
          )}
          <button disabled={busy} className="button button-navy">
            {busy
              ? 'Processing…'
              : token
                ? 'Complete account recovery'
                : 'Request recovery instructions'}
          </button>
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
        </form>
        <a href="/admin/login">Return to sign in</a>
      </section>
    </main>
  );
}
