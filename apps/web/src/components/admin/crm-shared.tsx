'use client';
import {
  useCallback,
  useEffect,
  useRef,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import type { CrmOptions, PageResult } from './crm-types';
import { businessInstant, crmDate } from '@/lib/crm-time';
export async function crmRequest<T = Record<string, unknown>>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const url = new URL(path, 'http://crm.local/');
  const search = url.searchParams.get('search');
  url.searchParams.delete('search');
  const session =
    method === 'GET'
      ? null
      : await fetch('/api/staff/auth/session', { cache: 'no-store' }).then(
          async (result) => {
            if (!result.ok) throw new Error('Session expired. Sign in again.');
            return result.json() as Promise<{ csrfToken: string }>;
          },
        );
  const result = await fetch(
    '/api/staff/admin/crm/' + url.pathname.slice(1) + url.search,
    {
      method,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(search ? { 'x-crm-search': encodeURIComponent(search) } : {}),
        ...(session ? { 'x-csrf-token': session.csrfToken } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
  const data = (await result.json()) as T & { message?: string | string[] };
  if (!result.ok)
    throw new Error(
      Array.isArray(data.message)
        ? data.message.join('. ')
        : (data.message ?? 'CRM unavailable'),
    );
  return data;
}
export function useCrmResource<T>(path: string) {
  const [revision, setRevision] = useState(0),
    [state, setState] = useState<{
      key: string;
      data: T | null;
      error: string;
    }>({ key: '', data: null, error: '' });
  const key = path + '#' + revision;
  useEffect(() => {
    let active = true;
    void crmRequest<T>(path)
      .then((data) => {
        if (active) setState({ key, data, error: '' });
      })
      .catch((error) => {
        if (active)
          setState({
            key,
            data: null,
            error: error instanceof Error ? error.message : 'CRM unavailable',
          });
      });
    return () => {
      active = false;
    };
  }, [path, key]);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  return {
    data: state.key === key ? state.data : null,
    error: state.key === key ? state.error : '',
    loading: state.key !== key,
    refresh,
  };
}
export function useCrmConfirmation() {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null),
    resolve = useRef<((choice: boolean) => void) | null>(null);
  const [message, setMessage] = useState('');
  const finish = (choice: boolean) => {
    resolve.current?.(choice);
    resolve.current = null;
    dialog.current?.close();
  };
  const ask = (question: string) =>
    new Promise<boolean>((done) => {
      setMessage(question);
      resolve.current = done;
      dialog.current?.showModal();
    });
  return {
    ask,
    dialog: (
      <dialog
        className="crm-confirm"
        ref={dialog}
        onCancel={() => finish(false)}
        aria-labelledby={titleId}
      >
        <h2 id={titleId}>Review this change</h2>
        <p>{message}</p>
        <div className="property-toolbar">
          <button onClick={() => finish(false)}>Cancel</button>
          <button className="button button-navy" onClick={() => finish(true)}>
            Confirm change
          </button>
        </div>
      </dialog>
    ),
  };
}
export type CrmContext = {
  options: CrmOptions;
  permissions: string[];
  actorId: string;
  actorRole: string;
  ask: (question: string) => Promise<boolean>;
  changed: (message: string) => void;
  refreshOptions: () => void;
};
export const choices = (values: string[]) =>
  values.map((value) => ({ value, label: value.replaceAll('_', ' ') }));
export function ErrorState({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <section className="admin-panel">
      <p role="alert">{message}</p>
      {retry && <button onClick={retry}>Retry</button>}{' '}
      <Link href="/admin/login">Staff sign in</Link>
    </section>
  );
}
export function Loading() {
  return <p role="status">Loading CRM records…</p>;
}
export function Pager({
  result,
  onPage,
}: {
  result: PageResult<unknown>;
  onPage: (page: number) => void;
}) {
  return (
    <div className="property-toolbar">
      <button
        disabled={result.page <= 1}
        onClick={() => onPage(result.page - 1)}
      >
        Previous page
      </button>
      <span>
        Page {result.page} · {result.total} records
      </span>
      <button
        disabled={result.page * result.limit >= result.total}
        onClick={() => onPage(result.page + 1)}
      >
        Next page
      </button>
    </div>
  );
}
export function CrmFilters({
  context,
  onApply,
  appointments = false,
  stages = true,
}: {
  context: CrmContext;
  onApply: (filters: Record<string, string>) => void;
  appointments?: boolean;
  stages?: boolean;
}) {
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget),
      filters: Record<string, string> = {};
    try {
      for (const [key, value] of form) {
        if (value) {
          filters[key] =
            key === 'from' || key === 'to'
              ? businessInstant(
                  String(value),
                  context.options.settings.time_zone,
                )
              : String(value);
        }
      }
      onApply(filters);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid filter');
    }
  }
  return (
    <>
      <form
        method="post"
        className="property-toolbar crm-filters"
        onSubmit={submit}
      >
        <label>
          Search contacts
          <input name="search" maxLength={100} />
        </label>
        <label>
          Project filter
          <select name="projectId">
            <option value="">All authorized projects</option>
            {context.options.projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Assigned staff filter
          <select name="assignedStaffId">
            <option value="">All authorized staff</option>
            {context.options.staff.map((s) => (
              <option value={s.id} key={s.id}>
                {s.display_name}
              </option>
            ))}
          </select>
        </label>
        {stages && (
          <label>
            {appointments ? 'Appointment status' : 'Lead stage'}
            <select name={appointments ? 'appointmentStatus' : 'status'}>
              <option value="">All stages</option>
              {(appointments
                ? [
                    'REQUESTED',
                    'SCHEDULED',
                    'CONFIRMED',
                    'COMPLETED',
                    'CANCELLED',
                    'NO_SHOW',
                  ]
                : context.options.leadStages
              ).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {!appointments && (
          <>
            <label>
              Priority filter
              <select name="priority">
                <option value="">All priorities</option>
                {choices(['LOW', 'NORMAL', 'HIGH', 'URGENT']).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assignment filter
              <select name="unassigned">
                <option value="">Assigned and unassigned</option>
                <option value="true">Unassigned only</option>
                <option value="false">Assigned only</option>
              </select>
            </label>
          </>
        )}
        <label>
          From — {context.options.settings.time_zone}
          <input type="datetime-local" name="from" />
        </label>
        <label>
          Before — {context.options.settings.time_zone}
          <input type="datetime-local" name="to" />
        </label>
        <button className="button button-navy">Apply filters</button>
        <button type="reset" onClick={() => onApply({})}>
          Clear filters
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Stamp({
  value,
  context,
}: {
  value: string | null | undefined;
  context: CrmContext;
}) {
  return <span>{crmDate(value, context.options.settings.time_zone)}</span>;
}
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="admin-panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
