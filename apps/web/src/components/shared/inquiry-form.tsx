'use client';
import { useRef, useState, type FormEvent } from 'react';
export function InquiryForm({
  projectNames,
  selectedProject = '',
  unitId,
  projectSlugs,
}: {
  projectNames: string[];
  selectedProject?: string;
  unitId?: string;
  projectSlugs?: Record<string, string>;
}) {
  const [mode, setMode] = useState<'inquiry' | 'appointment'>('inquiry'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [reference, setReference] = useState('');
  const key = useRef({ body: '', id: '' });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const interest = String(data.get('interest'));
    const body = {
      name: String(data.get('name')).trim(),
      email: String(data.get('email')).trim(),
      phone: String(data.get('phone') ?? '').trim(),
      interest,
      message: String(data.get('message') ?? ''),
      consent: data.get('consent') === 'on',
      website: String(data.get('website') ?? ''),
      ...(projectNames.includes(interest)
        ? {
            projectSlug:
              projectSlugs?.[interest] ??
              interest.toLowerCase().replaceAll(' ', '-'),
          }
        : {}),
      ...(unitId ? { unitId } : {}),
      ...(mode === 'appointment'
        ? { visitDate: String(data.get('visitDate')) }
        : {}),
    };
    const fingerprint = JSON.stringify({ mode, ...body });
    if (key.current.body !== fingerprint)
      key.current = { body: fingerprint, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    setReference('');
    try {
      const response = await fetch(
        `/api/public/${mode === 'inquiry' ? 'inquiries' : 'appointments'}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, requestKey: key.current.id }),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw Error(
          Array.isArray(result.message)
            ? result.message.join('. ')
            : (result.message ?? 'Submission failed'),
        );
      if (typeof result.reference !== 'string')
        throw Error('Invalid server response');
      setReference(result.reference);
      form.reset();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Unable to submit. Please retry.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="inquiry-form-wrap">
      <p className="form-demo-label">DEMO DEVELOPMENTS · REQUESTS ARE STORED</p>
      <div role="group" aria-label="Request type">
        <button
          type="button"
          className="text-link"
          aria-pressed={mode === 'inquiry'}
          onClick={() => {
            setMode('inquiry');
            setReference('');
          }}
        >
          Request information
        </button>{' '}
        <button
          type="button"
          className="text-link"
          aria-pressed={mode === 'appointment'}
          onClick={() => {
            setMode('appointment');
            setReference('');
          }}
        >
          Request a visit
        </button>
      </div>
      <form method="post" className="inquiry-form" onSubmit={submit}>
        <label>
          Full name
          <input
            name="name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={100}
          />
        </label>
        <label>
          Email address
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
          />
        </label>
        <label>
          Phone number (optional)
          <input name="phone" type="tel" autoComplete="tel" maxLength={40} />
        </label>
        <label>
          Interested development or service
          <select name="interest" defaultValue={selectedProject} required>
            <option value="" disabled>
              Select a development or service
            </option>
            {projectNames.map((name) => (
              <option key={name}>{name}</option>
            ))}
            <option>Construction consultation</option>
            <option>General conversation</option>
          </select>
        </label>
        {mode === 'appointment' && (
          <label>
            Preferred visit date
            <input name="visitDate" type="date" required />
            <span>This is a request, not a confirmed appointment.</span>
          </label>
        )}
        <label>
          Your message
          <textarea name="message" maxLength={2000} rows={3} />
        </label>
        <label
          style={{ position: 'absolute', left: -10000 }}
          aria-hidden="true"
        >
          Leave empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
        <label className="consent">
          <input name="consent" type="checkbox" required />
          <span>
            I consent to storing my contact details and request for follow-up.
            These developments are fictional demonstrations.
          </span>
        </label>
        <button className="button button-gold" disabled={busy}>
          {busy
            ? 'Submitting…'
            : mode === 'appointment'
              ? 'Submit visit request'
              : 'Submit inquiry'}
        </button>
        {error && <p role="alert">{error} You can retry.</p>}
        {reference && (
          <div role="status" className="inquiry-result">
            <h3>Request received.</h3>
            <p>Reference: {reference}</p>
            <p>
              Your request was stored. No email or WhatsApp message has been
              sent. A visit is not confirmed.
            </p>
          </div>
        )}
      </form>
    </div>
  );
}
