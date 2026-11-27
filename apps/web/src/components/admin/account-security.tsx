'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, RecordForm, type Field } from './property-client';
type Status = {
  mfaEnabled: boolean;
  recoveryCodesRemaining: number;
  email: string | null;
  emailVerified: boolean;
  mailDelivery: string;
};
type Row = { id: string; [key: string]: unknown };
type Privacy = {
  policy: {
    version: number;
    retention_days: number | null;
    reference: string;
  } | null;
  requests: Row[];
  assisted: Row[];
  executionEnabled: boolean;
};
const password: Field = {
  key: 'password',
  label: 'Current password',
  type: 'password',
  maxLength: 200,
};
const code: Field = {
  key: 'code',
  label: 'Current authenticator or unused recovery code',
  optional: true,
  maxLength: 64,
};
export function AccountSecurity({
  canPrivacy,
  canAssist,
}: {
  canPrivacy: boolean;
  canAssist: boolean;
}) {
  const [status, setStatus] = useState<Status | null>(null),
    [privacy, setPrivacy] = useState<Privacy | null>(null),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null),
    [codes, setCodes] = useState<string[]>([]),
    [staff, setStaff] = useState<{ id: string; username: string }[]>([]);
  const load = useCallback(async () => {
    const s = await api<Status>('admin/security');
    setStatus(s);
    if (canPrivacy) setPrivacy(await api<Privacy>('admin/security/privacy'));
  }, [canPrivacy]);
  useEffect(() => {
    let live = true;
    api<Status>('admin/security')
      .then((s) => {
        if (live) setStatus(s);
      })
      .catch((e) => {
        if (live) setError(String(e.message));
      });
    if (canPrivacy)
      api<Privacy>('admin/security/privacy')
        .then((p) => {
          if (live) setPrivacy(p);
        })
        .catch((e) => {
          if (live) setError(String(e.message));
        });
    if (canAssist)
      api<{ id: string; username: string }[]>('admin/staff')
        .then((s) => {
          if (live) setStaff(s);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [canPrivacy, canAssist]);
  async function save(path: string, body: unknown) {
    setMessage('');
    await api('admin/security/' + path, 'POST', body);
    await load();
    setMessage('Security request saved.');
  }
  const proof = [
    password,
    ...(status?.mfaEnabled ? [{ ...code, optional: false }] : []),
  ];
  if (!status)
    return (
      <main id="main-content" className="admin-main">
        <h1>Account security</h1>
        <p role={error ? 'alert' : 'status'}>
          {error || 'Loading account security…'}
        </p>
        <button onClick={() => void load().catch((e) => setError(e.message))}>
          Retry
        </button>
      </main>
    );
  if (codes.length)
    return (
      <main id="main-content" className="admin-main">
        <section className="admin-panel">
          <h1>Save your recovery codes</h1>
          <p>
            Each code works once. Store these privately. Sessions were revoked;
            sign in again after saving your codes.
          </p>
          <ul>
            {codes.map((c) => (
              <li key={c}>
                <code>{c}</code>
              </li>
            ))}
          </ul>
          <a className="button button-navy" href="/admin/login">
            I saved my codes — sign in
          </a>
        </section>
      </main>
    );
  return (
    <main id="main-content" className="admin-main">
      <h1>Account security</h1>
      <p>
        Authenticator codes can be used once. After a successful verification,
        wait for the next code or use a different recovery code for another
        sensitive operation.
      </p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <section className="admin-panel">
        <h2>Multi-factor authentication</h2>
        <p>
          {status.mfaEnabled
            ? `Enabled · ${status.recoveryCodesRemaining} recovery codes remain.`
            : 'Not enrolled. Production Admin and Super Admin sign-in requires enrollment.'}
        </p>
        {!status.mfaEnabled && !setup && (
          <RecordForm
            fields={[password]}
            submitLabel="Begin MFA enrollment"
            onSave={async (v) => {
              setSetup(
                await api<{ secret: string; uri: string }>(
                  'admin/security/enroll',
                  'POST',
                  v,
                ),
              );
            }}
          />
        )}
        {setup && (
          <>
            <p>
              Add a time-based account in an authenticator app with this private
              key. Keep it out of messages and screenshots.
            </p>
            <code className="security-secret">{setup.secret}</code>
            <RecordForm
              fields={[
                {
                  key: 'code',
                  label: 'Authenticator setup code',
                  maxLength: 6,
                },
              ]}
              submitLabel="Confirm authenticator setup"
              onSave={async (v) => {
                const r = await api<{ recoveryCodes: string[] }>(
                  'admin/security/confirm',
                  'POST',
                  v,
                );
                setCodes(r.recoveryCodes);
                setSetup(null);
              }}
            />
          </>
        )}
        {status.mfaEnabled && (
          <details>
            <summary>Replace recovery codes</summary>
            <RecordForm
              fields={proof}
              submitLabel="Replace recovery codes and revoke sessions"
              onSave={async (v) => {
                const r = await api<{ recoveryCodes: string[] }>(
                  'admin/security/codes',
                  'POST',
                  v,
                );
                setCodes(r.recoveryCodes);
              }}
            />
          </details>
        )}
      </section>
      <section className="admin-panel">
        <h2>Change password</h2>
        <RecordForm
          fields={[
            ...proof,
            {
              key: 'newPassword',
              label: 'New password (15–72 characters)',
              type: 'password',
              maxLength: 72,
            },
          ]}
          submitLabel="Change password and revoke sessions"
          onSave={async (v) => {
            await api('admin/security/password', 'POST', v);
            window.location.replace(
              new URL('/admin/login', location.origin).href,
            );
          }}
        />
      </section>
      <section className="admin-panel">
        <h2>Recovery address</h2>
        <p>
          {status.emailVerified
            ? `Verified address: ${status.email}`
            : 'No verified recovery address.'}
        </p>
        <p>
          Email delivery: {status.mailDelivery}. No recovery or verification
          email is claimed without a configured provider.
        </p>
        <RecordForm
          fields={[
            ...proof,
            {
              key: 'email',
              label: 'Recovery email address',
              type: 'email',
              maxLength: 254,
            },
          ]}
          submitLabel="Request recovery address verification"
          onSave={async (v) => {
            const r = await api<{ message: string }>(
              'admin/security/email',
              'POST',
              v,
            );
            setMessage(r.message);
          }}
        />
      </section>
      {canPrivacy && (
        <section className="admin-panel">
          <h2>Customer privacy requests</h2>
          <p>
            Verify the requester through the approved company procedure before
            entering a request. A different administrator must review it.
            Exports require review for third-party data before release.
            Anonymization is{' '}
            {privacy?.executionEnabled
              ? 'operator-enabled, subject to policy and holds'
              : 'disabled by default'}
            ; no automatic deletion runs.
          </p>
          {!status.mfaEnabled ? (
            <p>Enroll MFA before using sensitive privacy controls.</p>
          ) : (
            <>
              <RecordForm
                fields={[
                  ...proof,
                  {
                    key: 'kind',
                    label: 'Privacy request type',
                    type: 'select',
                    options: [
                      { value: 'EXPORT', label: 'Export' },
                      {
                        value: 'ANONYMIZE',
                        label: 'Anonymize after policy approval',
                      },
                    ],
                  },
                  {
                    key: 'email',
                    label: 'Verified subject email',
                    type: 'email',
                    maxLength: 254,
                  },
                  {
                    key: 'verification',
                    label:
                      'Identity verification reference (no identity documents)',
                    maxLength: 500,
                  },
                  {
                    key: 'reason',
                    label: 'Request reason',
                    type: 'textarea',
                    maxLength: 1000,
                  },
                ]}
                submitLabel="Create verified privacy request"
                onSave={(v) => save('privacy', v)}
              />
              {privacy?.requests.map((r) => (
                <details key={r.id}>
                  <summary>
                    {String(r.kind)} · {String(r.subject_email)} ·{' '}
                    {String(r.status)}
                  </summary>
                  <p>Verification: {String(r.verification)}</p>
                  <p>{String(r.reason)}</p>
                  {r.status === 'REQUESTED' && (
                    <RecordForm
                      fields={[
                        ...proof,
                        {
                          key: 'approve',
                          label: 'Approve as independent reviewer',
                          type: 'checkbox',
                        },
                      ]}
                      submitLabel="Review privacy request"
                      onSave={(v) => save('privacy/' + r.id + '/review', v)}
                    />
                  )}{' '}
                  {r.status === 'APPROVED' && (
                    <RecordForm
                      fields={proof}
                      submitLabel={
                        r.kind === 'EXPORT'
                          ? 'Generate authorized export'
                          : 'Execute approved anonymization'
                      }
                      onSave={async (v) => {
                        if (
                          !confirm(
                            r.kind === 'EXPORT'
                              ? 'Generate a sensitive customer export for this verified, approved request?'
                              : 'Anonymization is irreversible. Confirm the approved identity, scope, policy and holds.',
                          )
                        )
                          return false;
                        const result = await api(
                          'admin/security/privacy/' + r.id + '/execute',
                          'POST',
                          v,
                        );
                        if (r.kind === 'EXPORT') {
                          const url = URL.createObjectURL(
                            new Blob([JSON.stringify(result, null, 2)], {
                              type: 'application/json',
                            }),
                          );
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'apex-privacy-export.json';
                          a.click();
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
                        }
                        await load();
                        setMessage('Privacy request completed and audited.');
                      }}
                    />
                  )}
                </details>
              ))}
            </>
          )}
          {status.mfaEnabled && (
            <details>
              <summary>Approve company retention policy</summary>
              <p>
                Company legal/business approval is required. Recording policy
                metadata never schedules automatic deletion.
              </p>
              <RecordForm
                key={privacy?.policy?.version}
                initial={{
                  retentionDays: privacy?.policy?.retention_days,
                  reference: privacy?.policy?.reference,
                }}
                fields={[
                  ...proof,
                  {
                    key: 'retentionDays',
                    label: 'Approved retention days',
                    type: 'number',
                    nullable: true,
                    min: 1,
                    max: 36500,
                  },
                  {
                    key: 'reference',
                    label: 'Approved legal/business policy reference',
                    maxLength: 1000,
                  },
                  {
                    key: 'legallyApproved',
                    label: 'Company legal/business approval has been obtained',
                    type: 'checkbox',
                  },
                ]}
                submitLabel="Record approved retention policy"
                onSave={(v) =>
                  save('privacy/policy', {
                    ...v,
                    version: privacy?.policy?.version ?? 1,
                  })
                }
              />
            </details>
          )}
          {status.mfaEnabled && (
            <details>
              <summary>Manage a legal or business hold</summary>
              <RecordForm
                fields={[
                  ...proof,
                  { key: 'leadId', label: 'CRM lead ID (from the record URL)' },
                  { key: 'active', label: 'Hold is active', type: 'checkbox' },
                  {
                    key: 'reason',
                    label: 'Hold reason / reference',
                    maxLength: 1000,
                  },
                ]}
                submitLabel="Save privacy hold"
                onSave={(v) => save('privacy/holds', v)}
              />
            </details>
          )}
        </section>
      )}
      {canAssist && status.mfaEnabled && (
        <section className="admin-panel">
          <h2>Administrator-assisted recovery</h2>
          <p>
            A different Super Admin must approve after verified identity checks.
            Neither administrator can choose the new password for the target
            account or obtain a reset link. A verified recovery address and
            email provider are required for password recovery.
          </p>
          <RecordForm
            fields={[
              ...proof,
              {
                key: 'targetId',
                label: 'Target staff account',
                type: 'select',
                options: staff.map((s) => ({ value: s.id, label: s.username })),
              },
              {
                key: 'kind',
                label: 'Recovery operation',
                type: 'select',
                options: [
                  { value: 'MFA_RESET', label: 'Reset MFA for re-enrollment' },
                  {
                    value: 'PASSWORD_RECOVERY',
                    label: 'Issue recovery to verified address',
                  },
                ],
              },
              {
                key: 'verification',
                label: 'Independent identity verification reference',
                maxLength: 500,
              },
              { key: 'reason', label: 'Assistance reason', maxLength: 1000 },
            ]}
            submitLabel="Request independent recovery approval"
            onSave={(v) => save('assistance', v)}
          />
          {privacy?.assisted.map((r) => (
            <details key={r.id}>
              <summary>
                {String(r.kind)} · {String(r.target_staff_id)} ·{' '}
                {String(r.status)}
              </summary>
              <p>
                {String(r.verification)} · {String(r.reason)}
              </p>
              {r.status === 'REQUESTED' && (
                <RecordForm
                  fields={[
                    ...proof,
                    {
                      key: 'approve',
                      label: 'Approve after independent identity review',
                      type: 'checkbox',
                    },
                  ]}
                  submitLabel="Review assisted recovery"
                  onSave={(v) => save('assistance/' + r.id + '/review', v)}
                />
              )}
            </details>
          ))}
        </section>
      )}
    </main>
  );
}
