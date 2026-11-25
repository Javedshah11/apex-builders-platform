'use client';
import { useState } from 'react';
import Link from 'next/link';
import { RecordForm } from './property-client';
import { businessDate, businessInstant, crmDate } from '@/lib/crm-time';
import {
  choices,
  crmRequest,
  CrmFilters,
  ErrorState,
  Loading,
  Pager,
  Panel,
  Stamp,
  useCrmResource,
  type CrmContext,
} from './crm-shared';
import type { Appointment, PageResult } from './crm-types';
function Calendar({
  items,
  context,
  onSelect,
}: {
  items: Appointment[];
  context: CrmContext;
  onSelect: (value: Appointment) => void;
}) {
  const [month, setMonth] = useState(() =>
    businessDate(
      new Date().toISOString(),
      context.options.settings.time_zone,
    ).slice(0, 7),
  );
  const [year, number] = month.split('-').map(Number),
    first = new Date(Date.UTC(year, number - 1, 1)),
    length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const cells = Array.from(
    { length: first.getUTCDay() + length },
    (_, index) => index - first.getUTCDay() + 1,
  );
  return (
    <Panel title="Appointment calendar">
      <label>
        Calendar month
        <input
          type="month"
          value={month}
          onChange={(e) => {
            if (e.target.value) setMonth(e.target.value);
          }}
        />
      </label>
      <p>
        Business timezone: {context.options.settings.time_zone}. The calendar
        plots scheduled times from the current results page. Requested dates are
        proposals and remain in the list until staff schedule them.
      </p>
      <div className="admin-table-wrap">
        <div
          className="crm-calendar"
          role="region"
          aria-label="Scheduled visit calendar"
        >
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <strong key={day}>{day}</strong>
          ))}
          {cells.map((day, index) => {
            const date = month + '-' + String(day).padStart(2, '0');
            return (
              <section
                key={index}
                aria-label={day > 0 ? date : 'Empty calendar cell'}
              >
                {day > 0 && (
                  <>
                    <strong>{day}</strong>
                    {items
                      .filter(
                        (a) =>
                          a.starts_at &&
                          businessDate(
                            a.starts_at,
                            context.options.settings.time_zone,
                          ) === date,
                      )
                      .map((a) => (
                        <button key={a.id} onClick={() => onSelect(a)}>
                          {a.lead_name} ·{' '}
                          {crmDate(
                            a.starts_at,
                            context.options.settings.time_zone,
                          )}{' '}
                          · {a.status}
                        </button>
                      ))}
                  </>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}
export function Appointments({ context }: { context: CrmContext }) {
  const [filters, setFilters] = useState<Record<string, string>>({}),
    [page, setPage] = useState(1),
    [calendar, setCalendar] = useState(false),
    [selected, setSelected] = useState<Appointment | null>(null);
  const result = useCrmResource<PageResult<Appointment>>(
    'appointments?' +
      new URLSearchParams({
        ...filters,
        page: String(page),
        limit: calendar ? '100' : '20',
      }),
  );
  const canManage = context.permissions.includes('crm:appointments'),
    tz = context.options.settings.time_zone;
  const refresh = () => {
    setSelected(null);
    result.refresh();
  };
  return (
    <>
      <CrmFilters
        context={context}
        appointments
        onApply={(value) => {
          setFilters(value);
          setPage(1);
          setSelected(null);
        }}
      />
      <div className="property-toolbar">
        <button
          aria-pressed={!calendar}
          onClick={() => {
            setCalendar(false);
            setPage(1);
          }}
        >
          Visit list
        </button>
        <button
          aria-pressed={calendar}
          onClick={() => {
            setCalendar(true);
            setPage(1);
          }}
        >
          Visit calendar
        </button>
        <button onClick={refresh}>Refresh appointments</button>
      </div>
      {result.error && <ErrorState message={result.error} retry={refresh} />}{' '}
      {result.loading && <Loading />}
      {result.data && (
        <>
          {calendar && (
            <Calendar
              items={result.data.items}
              context={context}
              onSelect={setSelected}
            />
          )}
          <Panel title="Visit requests and bookings">
            <p>
              REQUESTED is awaiting review. SCHEDULED is a proposed booking;
              CONFIRMED requires an explicit staff action. Rescheduling returns
              a confirmed visit to SCHEDULED for reconfirmation.
            </p>
            <div className="admin-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer / project</th>
                    <th>Status</th>
                    <th>Requested date</th>
                    <th>Scheduled time — {tz}</th>
                    <th>Staff</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.items.map((a) => (
                    <tr key={a.id}>
                      <td>
                        {a.lead_name}
                        <small>{a.project_name ?? 'General inquiry'}</small>
                        <small>{a.email ?? a.phone ?? ''}</small>
                      </td>
                      <td>{a.status}</td>
                      <td>{a.requested_date ?? 'Not supplied'}</td>
                      <td>
                        <Stamp value={a.starts_at} context={context} />
                        {a.ends_at && (
                          <small>
                            Until <Stamp value={a.ends_at} context={context} />
                          </small>
                        )}
                      </td>
                      <td>{a.staff_name ?? 'Unassigned'}</td>
                      <td>
                        <button
                          className="text-link"
                          onClick={() => setSelected(a)}
                        >
                          Review visit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!result.data.items.length && (
              <p>No authorized appointments match these filters.</p>
            )}
          </Panel>
          <Pager result={result.data} onPage={setPage} />
        </>
      )}
      {selected && (
        <section
          className="admin-panel crm-selected"
          aria-label="Selected appointment"
        >
          <div className="property-toolbar">
            <h2>Review appointment: {selected.lead_name}</h2>
            <button onClick={() => setSelected(null)}>Close appointment</button>
          </div>
          <p>
            {selected.status} · Version {selected.version}
          </p>
          <p className="crm-plain">
            {selected.notes || 'No appointment notes.'}
          </p>
          <Link
            className="text-link"
            href={'/admin/crm/leads/' + selected.lead_id}
          >
            Open lead (if authorized)
          </Link>
          {canManage &&
            ['REQUESTED', 'SCHEDULED', 'CONFIRMED'].includes(
              selected.status,
            ) && (
              <>
                <h3>Schedule or reschedule</h3>
                <RecordForm
                  key={'schedule-' + selected.id + '-' + selected.version}
                  fields={[
                    {
                      key: 'staffId',
                      label: 'Visit staff member',
                      type: 'select',
                      options: context.options.staff.map((s) => ({
                        value: s.id,
                        label: s.display_name,
                      })),
                    },
                    {
                      key: 'startsAt',
                      label: 'Visit starts — ' + tz,
                      type: 'datetime-local',
                    },
                    {
                      key: 'endsAt',
                      label: 'Visit ends — ' + tz,
                      type: 'datetime-local',
                    },
                    {
                      key: 'notes',
                      label: 'Scheduling notes',
                      type: 'textarea',
                      optional: true,
                      maxLength: 2000,
                    },
                  ]}
                  initial={{
                    staffId: selected.staff_id ?? context.actorId,
                    startsAt: '',
                    endsAt: '',
                    notes: selected.notes,
                  }}
                  submitLabel="Save visit schedule"
                  onSave={async (value) => {
                    const body = {
                      ...value,
                      version: selected.version,
                      startsAt: businessInstant(String(value.startsAt), tz),
                      endsAt: businessInstant(String(value.endsAt), tz),
                    };
                    if (
                      !(await context.ask(
                        'Schedule this staff member in the business timezone? Overlapping bookings are rejected. A rescheduled visit must be confirmed again.',
                      ))
                    )
                      return false;
                    await crmRequest(
                      'appointments/' + selected.id + '/schedule',
                      'POST',
                      body,
                    );
                    context.changed(
                      'Appointment scheduled; confirmation is a separate action.',
                    );
                    refresh();
                  }}
                />
              </>
            )}
          {canManage &&
            (
              context.options.appointmentTransitions[selected.status] ?? []
            ).filter((s) => s !== 'SCHEDULED').length > 0 && (
              <>
                <h3>Appointment outcome</h3>
                <RecordForm
                  key={'state-' + selected.id + '-' + selected.version}
                  fields={[
                    {
                      key: 'status',
                      label: 'New appointment state',
                      type: 'select',
                      options: choices(
                        (
                          context.options.appointmentTransitions[
                            selected.status
                          ] ?? []
                        ).filter((s) => s !== 'SCHEDULED'),
                      ),
                    },
                    {
                      key: 'notes',
                      label: 'Appointment outcome notes',
                      type: 'textarea',
                      optional: true,
                      maxLength: 2000,
                    },
                  ]}
                  initial={{ notes: selected.notes }}
                  submitLabel="Update appointment state"
                  onSave={async (value) => {
                    if (
                      !(await context.ask(
                        'Change this appointment to ' + value.status + '?',
                      ))
                    )
                      return false;
                    await crmRequest(
                      'appointments/' + selected.id + '/state',
                      'POST',
                      { ...value, version: selected.version },
                    );
                    context.changed('Appointment state updated.');
                    refresh();
                  }}
                />
              </>
            )}
        </section>
      )}
    </>
  );
}
