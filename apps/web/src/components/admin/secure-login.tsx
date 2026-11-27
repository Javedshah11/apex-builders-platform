'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
async function call(path: string, body: unknown, csrf?: string) {
  const r = await fetch('/api/staff/auth/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
    },
    cache: 'no-store',
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(
      Array.isArray(data.message)
        ? data.message.join('. ')
        : (data.message ?? 'Sign in unavailable'),
    );
  return data;
}
export function SecureLoginForm() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [challenge, setChallenge] = useState<{
      csrfToken: string;
      enrollmentRequired: boolean;
    } | null>(null),
    [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null),
    [codes, setCodes] = useState<string[]>([]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget);
    try {
      if (!challenge) {
        const r = await call('login', {
          username: String(data.get('username')),
          password: String(data.get('password')),
        });
        if (r.mfaRequired) setChallenge(r);
        else window.location.replace(new URL('/admin', location.origin).href);
      } else if (challenge.enrollmentRequired && !setup)
        setSetup(
          await call(
            'mfa/setup',
            { password: String(data.get('password')) },
            challenge.csrfToken,
          ),
        );
      else if (challenge.enrollmentRequired) {
        const result = await call(
          'mfa/confirm',
          { code: String(data.get('code')) },
          challenge.csrfToken,
        );
        setCodes(result.recoveryCodes);
        setSetup(null);
      } else {
        await call(
          'mfa/verify',
          { code: String(data.get('code')) },
          challenge.csrfToken,
        );
        window.location.replace(new URL('/admin', location.origin).href);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in unavailable');
    } finally {
      setBusy(false);
    }
  }
  if (codes.length)
    return (
      <div className="admin-panel">
        <h2>Save your recovery codes</h2>
        <p>
          Each code works once. Store them privately. Enrollment revoked
          previous sessions. Wait for the next authenticator code or use one
          recovery code to sign in.
        </p>
        <ul>
          {codes.map((c) => (
            <li key={c}>
              <code>{c}</code>
            </li>
          ))}
        </ul>
        <a href="/admin/login">I saved my codes — sign in</a>
      </div>
    );
  return (
    <form method="post" className="admin-form" onSubmit={submit}>
      {!challenge ? (
        <>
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
        </>
      ) : challenge.enrollmentRequired ? (
        <>
          <h2>Set up required MFA</h2>
          {!setup ? (
            <label>
              Current password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={200}
              />
            </label>
          ) : (
            <>
              <p>
                In your authenticator app, add a TOTP account named APEX
                Builders using this private setup key. Never share it.
              </p>
              <code className="security-secret">{setup.secret}</code>
              <label>
                Authenticator code
                <input
                  name="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  pattern="[0-9]{6}"
                  maxLength={6}
                />
              </label>
            </>
          )}
        </>
      ) : (
        <>
          <h2>Verify your identity</h2>
          <p>
            Enter a current authenticator code or an unused recovery code. Each
            code can be used once.
          </p>
          <label>
            Authenticator or recovery code
            <input
              name="code"
              required
              autoComplete="one-time-code"
              maxLength={64}
            />
          </label>
        </>
      )}
      <button className="button button-navy" disabled={busy}>
        {busy
          ? 'Checking…'
          : !challenge
            ? 'Sign in securely'
            : challenge.enrollmentRequired && !setup
              ? 'Create authenticator setup'
              : challenge.enrollmentRequired
                ? 'Confirm MFA enrollment'
                : 'Verify security code'}
      </button>
      {error && <p role="alert">{error}</p>}
      {challenge && <a href="/admin/login">Start sign-in again</a>}
      <p className="admin-muted">
        Authorized staff only.{' '}
        <Link href="/admin/recovery">Account recovery</Link>
      </p>
    </form>
  );
}
