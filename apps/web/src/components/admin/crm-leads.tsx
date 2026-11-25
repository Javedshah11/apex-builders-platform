'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { RecordForm, type Field } from './property-client';
import { businessInstant } from '@/lib/crm-time';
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
import type { Detail, Lead, PageResult } from './crm-types';
const has = (context: CrmContext, permission: string) =>
  context.permissions.includes(permission);
function contactFields(context: CrmContext, links = true): Field[] {
  return [
    { key: 'name', label: 'Customer name', maxLength: 100 },
    {
      key: 'email',
      label: 'Customer email (optional)',
      type: 'email',
      nullable: true,
      maxLength: 254,
    },
    {
      key: 'phone',
      label: 'Customer phone (optional)',
      type: 'tel',
      nullable: true,
      maxLength: 40,
    },
    ...(links
      ? ([
          {
            key: 'projectId',
            label: 'Related development',
            type: 'select',
            nullable: true,
            options: context.options.projects.map((p) => ({
              value: p.id,
              label: p.name,
            })),
          },
          {
            key: 'unitId',
            label: 'Related property unit',
            type: 'select',
            nullable: true,
            options: context.options.units.map((u) => ({
              value: u.id,
              label: u.project_name + ' / ' + u.identifier,
            })),
          },
        ] satisfies Field[])
      : []),
    { key: 'source', label: 'Inquiry source', maxLength: 80 },
    {
      key: 'priority',
      label: 'Lead priority',
      type: 'select',
      options: choices(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
    },
    {
      key: 'requirements',
      label: 'Customer requirements',
      type: 'textarea',
      optional: true,
      maxLength: 4000,
    },
  ];
}
function StageForm({
  lead,
  context,
  changed,
}: {
  lead: Lead;
  context: CrmContext;
  changed: () => void;
}) {
  return (
    <RecordForm
      fields={[
        {
          key: 'status',
          label: 'New lead stage',
          type: 'select',
          options: choices([
            lead.lead_status,
            ...(context.options.leadTransitions[lead.lead_status] ?? []),
          ]),
        },
        {
          key: 'lossReasonId',
          label: 'Loss reason (required for LOST)',
          type: 'select',
          nullable: true,
          options: context.options.lossReasons
            .filter((r) => r.active)
            .map((r) => ({ value: r.id, label: r.name })),
        },
        {
          key: 'note',
          label: 'Stage change note / reopening reason',
          type: 'textarea',
          optional: true,
          maxLength: 1000,
        },
      ]}
      initial={{
        status: lead.lead_status,
        lossReasonId: lead.loss_reason_id,
        note: '',
      }}
      submitLabel="Update lead stage"
      onSave={async (value) => {
        if (
          !(await context.ask(
            'Change this lead stage? WON records a CRM outcome and does not record a financial transaction.',
          ))
        )
          return false;
        await crmRequest('leads/' + lead.id + '/stage', 'POST', {
          ...value,
          version: lead.version,
        });
        context.changed('Lead stage updated.');
        changed();
      }}
    />
  );
}
export function LeadList({ context }: { context: CrmContext }) {
  const router = useRouter();
  const [filters, setFilters] = useState<Record<string, string>>({}),
    [page, setPage] = useState(1),
    [board, setBoard] = useState(false),
    [selected, setSelected] = useState<Lead[]>([]),
    [sort, setSort] = useState('created_at'),
    [direction, setDirection] = useState('desc');
  const result = useCrmResource<PageResult<Lead>>(
    'leads?' +
      new URLSearchParams({
        ...filters,
        page: String(page),
        limit: '20',
        sort,
        direction,
      }),
  );
  const key = useRef({ body: '', id: '' });
  const canWrite = has(context, 'crm:write');
  const refresh = () => {
    setSelected([]);
    result.refresh();
  };
  return (
    <>
      <CrmFilters
        context={context}
        onApply={(value) => {
          setFilters(value);
          setPage(1);
          setSelected([]);
        }}
      />
      <div className="property-toolbar">
        <button aria-pressed={!board} onClick={() => setBoard(false)}>
          Accessible lead table
        </button>
        <button aria-pressed={board} onClick={() => setBoard(true)}>
          Sales pipeline board
        </button>
        <label>
          Sort leads
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {[
              'created_at',
              'updated_at',
              'name',
              'lead_status',
              'priority',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Sort direction
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
          >
            <option>desc</option>
            <option>asc</option>
          </select>
        </label>
        <button onClick={refresh}>Refresh leads</button>
      </div>
      {result.error && (
        <ErrorState message={result.error} retry={result.refresh} />
      )}{' '}
      {result.loading && <Loading />}
      {result.data && (
        <>
          <p className="admin-muted">
            The table and board show the current page of {result.data.total}{' '}
            authorized leads. Stage changes are checked by the server.
          </p>
          {!result.data.items.length && (
            <Panel title="Lead pipeline">
              <p>No leads match these filters.</p>
            </Panel>
          )}
          {board ? (
            <div
              className="crm-board"
              role="region"
              aria-label="Sales pipeline board"
            >
              {context.options.leadStages.map((stage) => (
                <section key={stage} className="crm-column">
                  <h2>
                    {stage.replaceAll('_', ' ')}{' '}
                    <span>
                      {
                        result.data!.items.filter(
                          (l) => l.lead_status === stage,
                        ).length
                      }{' '}
                      on this page
                    </span>
                  </h2>
                  {result
                    .data!.items.filter((l) => l.lead_status === stage)
                    .map((lead) => (
                      <article key={lead.id} className="crm-lead-card">
                        <Link href={'/admin/crm/leads/' + lead.id}>
                          {lead.name}
                        </Link>
                        <p>
                          {lead.project_name ?? 'General inquiry'} ·{' '}
                          {lead.priority}
                        </p>
                        <p>{lead.assigned_name ?? 'Unassigned'}</p>
                        <p>
                          Next follow-up:{' '}
                          <Stamp
                            value={lead.next_follow_up}
                            context={context}
                          />
                        </p>
                        {canWrite && (
                          <details>
                            <summary>Move lead</summary>
                            <StageForm
                              lead={lead}
                              context={context}
                              changed={refresh}
                            />
                          </details>
                        )}
                      </article>
                    ))}
                </section>
              ))}
            </div>
          ) : (
            <Panel title="Customer leads">
              <div className="admin-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {canWrite && <th>Select</th>}
                      <th>Customer</th>
                      <th>Project / unit</th>
                      <th>Stage</th>
                      <th>Priority</th>
                      <th>Assigned staff</th>
                      <th>Next follow-up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.data.items.map((lead) => (
                      <tr key={lead.id}>
                        {canWrite && (
                          <td>
                            <input
                              type="checkbox"
                              aria-label={'Select ' + lead.name}
                              checked={selected.some((s) => s.id === lead.id)}
                              onChange={(e) =>
                                setSelected(
                                  e.target.checked
                                    ? [...selected, lead]
                                    : selected.filter((s) => s.id !== lead.id),
                                )
                              }
                            />
                          </td>
                        )}
                        <td>
                          <Link
                            className="text-link"
                            href={'/admin/crm/leads/' + lead.id}
                          >
                            {lead.name}
                          </Link>
                          <small>
                            {lead.email ?? lead.phone ?? 'Contact not supplied'}
                          </small>
                        </td>
                        <td>
                          {lead.project_name ?? 'General inquiry'}
                          <small>{lead.unit_identifier ?? ''}</small>
                        </td>
                        <td>{lead.lead_status}</td>
                        <td>{lead.priority}</td>
                        <td>{lead.assigned_name ?? 'Unassigned'}</td>
                        <td>
                          <Stamp
                            value={lead.next_follow_up}
                            context={context}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
          <Pager result={result.data} onPage={setPage} />
        </>
      )}
      {canWrite && (
        <>
          <Panel title="Bulk lead update">
            <p>
              {selected.length} leads selected on this page. The entire update
              rolls back if any permission, stage or record version is invalid.
            </p>
            <RecordForm
              fields={[
                {
                  key: 'status',
                  label: 'Bulk stage',
                  type: 'select',
                  nullable: true,
                  options: choices(context.options.leadStages),
                },
                {
                  key: 'priority',
                  label: 'Bulk priority',
                  type: 'select',
                  nullable: true,
                  options: choices(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
                },
                {
                  key: 'lossReasonId',
                  label: 'Bulk loss reason',
                  type: 'select',
                  nullable: true,
                  options: context.options.lossReasons
                    .filter((r) => r.active)
                    .map((r) => ({ value: r.id, label: r.name })),
                },
              ]}
              initial={{ status: null, priority: null, lossReasonId: null }}
              submitLabel="Apply bulk update"
              onSave={async (value) => {
                if (!selected.length)
                  throw new Error('Select at least one lead.');
                if (
                  !(await context.ask(
                    'Apply this update to ' +
                      selected.length +
                      ' selected leads?',
                  ))
                )
                  return false;
                await crmRequest('leads/bulk', 'POST', {
                  ...value,
                  items: selected.map((l) => ({
                    id: l.id,
                    version: l.version,
                  })),
                });
                context.changed('Bulk update completed.');
                refresh();
              }}
            />
          </Panel>
          <Panel title="Record a new inquiry">
            <details>
              <summary>Create customer lead</summary>
              <p>
                Record consent provenance and an email or phone number. This
                records an inquiry, not a verified sale or an outbound
                communication.
              </p>
              <RecordForm
                fields={[
                  ...contactFields(context),
                  {
                    key: 'consent',
                    label:
                      'Customer consent to record this inquiry has been obtained',
                    type: 'checkbox',
                  },
                  {
                    key: 'consentProvenance',
                    label: 'Consent provenance (how and when obtained)',
                    type: 'textarea',
                    maxLength: 500,
                  },
                ]}
                initial={{
                  email: null,
                  phone: null,
                  projectId: null,
                  unitId: null,
                  source: 'staff-recorded',
                  priority: 'NORMAL',
                  requirements: '',
                  consent: false,
                  consentProvenance: '',
                }}
                submitLabel="Create CRM lead"
                onSave={async (value) => {
                  const body = JSON.stringify(value);
                  if (key.current.body !== body)
                    key.current = { body, id: crypto.randomUUID() };
                  const saved = await crmRequest<{ id: string }>(
                    'leads',
                    'POST',
                    { ...value, requestKey: key.current.id },
                  );
                  router.push('/admin/crm/leads/' + saved.id);
                }}
              />
            </details>
          </Panel>
        </>
      )}
    </>
  );
}
export function LeadDetail({
  id,
  context,
}: {
  id: string;
  context: CrmContext;
}) {
  const result = useCrmResource<Detail>('leads/' + id);
  const [error, setError] = useState('');
  if (result.error)
    return <ErrorState message={result.error} retry={result.refresh} />;
  if (!result.data) return <Loading />;
  const { lead, activities, tasks, appointments } = result.data,
    canWrite = has(context, 'crm:write'),
    canAssign = has(context, 'crm:assign'),
    tz = context.options.settings.time_zone;
  return (
    <>
      <Link className="text-link" href="/admin/crm/leads">
        ← Customer leads
      </Link>
      <div className="crm-detail-heading">
        <h2>{lead.name}</h2>
        <span className="property-badge">{lead.lead_status}</span>
        <p>
          {lead.project_name ?? 'General inquiry'} ·{' '}
          {lead.unit_identifier ?? 'No unit linked'} · {lead.priority}
        </p>
        <p>
          {lead.email ?? 'No email supplied'} ·{' '}
          {lead.phone ?? 'No phone supplied'}
        </p>
        <p>
          Assigned to {lead.assigned_name ?? 'Unassigned'} · Version{' '}
          {lead.version}
        </p>
        <p>
          Created <Stamp value={lead.created_at} context={context} /> · Updated{' '}
          <Stamp value={lead.updated_at} context={context} />
        </p>
      </div>
      {error && <p role="alert">{error}</p>}
      {lead.lead_status === 'WON' && (
        <p className="crm-notice">
          WON is a CRM outcome. No verified payment or property transaction is
          recorded here.
        </p>
      )}
      <div className="crm-two-column">
        <div>
          <Panel title="Customer requirements">
            <p className="crm-plain">
              {lead.requirements || 'No qualification requirements recorded.'}
            </p>
            <p>Original inquiry: {lead.interest}</p>
            <p className="crm-plain">{lead.message}</p>
            <p>Source: {lead.source}</p>
          </Panel>
          {canWrite && (
            <Panel title="Contact and qualification details">
              <RecordForm
                key={lead.version}
                fields={contactFields(context, canAssign)}
                initial={{
                  name: lead.name,
                  email: lead.email,
                  phone: lead.phone,
                  projectId: lead.project_id,
                  unitId: lead.unit_id,
                  source: lead.source,
                  priority: lead.priority,
                  requirements: lead.requirements,
                }}
                submitLabel="Save lead details"
                onSave={async (value) => {
                  await crmRequest('leads/' + id, 'PATCH', {
                    projectId: lead.project_id,
                    unitId: lead.unit_id,
                    ...value,
                    version: lead.version,
                  });
                  context.changed(
                    'Lead details updated. The original inquiry is preserved.',
                  );
                  result.refresh();
                }}
              />
            </Panel>
          )}
          <Panel title="Interaction timeline">
            <p>
              Calls and meetings below are staff-recorded notes. No
              communication delivery is claimed.
            </p>
            <ol className="crm-timeline">
              {activities.map((a) => (
                <li key={a.id}>
                  <strong>
                    {a.kind.replaceAll('.', ' ').replaceAll('_', ' ')}
                  </strong>
                  <small>
                    <Stamp value={a.occurred_at} context={context} /> ·{' '}
                    {a.actor_name ?? 'Submission received'}
                  </small>
                  {a.body && <p className="crm-plain">{a.body}</p>}
                  {a.metadata.from !== undefined && (
                    <p>
                      {String(a.metadata.from ?? 'Unassigned')} →{' '}
                      {String(a.metadata.to ?? 'Unassigned')}
                    </p>
                  )}
                </li>
              ))}
            </ol>
            {canWrite && (
              <RecordForm
                fields={[
                  {
                    key: 'kind',
                    label: 'Interaction type',
                    type: 'select',
                    options: choices(['call', 'meeting', 'note', 'contact']),
                  },
                  {
                    key: 'body',
                    label: 'Internal interaction note',
                    type: 'textarea',
                    maxLength: 3000,
                  },
                ]}
                initial={{ kind: 'note', body: '' }}
                submitLabel="Record interaction"
                onSave={async (value) => {
                  await crmRequest(
                    'leads/' + id + '/activities',
                    'POST',
                    value,
                  );
                  context.changed('Interaction recorded.');
                  result.refresh();
                }}
              />
            )}
          </Panel>
        </div>
        <div>
          {canWrite && (
            <Panel title="Sales stage">
              <StageForm
                lead={lead}
                context={context}
                changed={result.refresh}
              />
            </Panel>
          )}
          {canAssign && (
            <Panel title="Staff assignment">
              <RecordForm
                fields={[
                  {
                    key: 'staffId',
                    label: 'Lead owner',
                    type: 'select',
                    nullable: true,
                    options: context.options.staff
                      .filter((s) => s.role !== 'PROJECT_MANAGER')
                      .map((s) => ({ value: s.id, label: s.display_name })),
                  },
                ]}
                initial={{ staffId: lead.assigned_staff_id }}
                submitLabel="Assign lead"
                onSave={async (value) => {
                  if (
                    !(await context.ask(
                      'Change the lead owner? Open follow-ups move to the new owner; existing visit bookings keep their scheduled staff.',
                    ))
                  )
                    return false;
                  await crmRequest('leads/' + id + '/assignment', 'POST', {
                    ...value,
                    version: lead.version,
                  });
                  context.changed('Lead assignment updated.');
                  result.refresh();
                }}
              />
            </Panel>
          )}
          <Panel title="Follow-up tasks">
            <p>
              Business timezone: {tz}. Completed tasks remain in the history.
            </p>
            {!tasks.length && <p>No follow-ups scheduled.</p>}
            {tasks.map((task) => (
              <article key={task.id} className="crm-task">
                <h3>{task.title}</h3>
                <p>
                  <Stamp value={task.due_at} context={context} /> ·{' '}
                  {task.status} · {task.assigned_name}
                </p>
                {canWrite && task.status === 'OPEN' && (
                  <details>
                    <summary>Reschedule follow-up</summary>
                    <RecordForm
                      fields={[
                        {
                          key: 'title',
                          label: 'Updated follow-up title',
                          maxLength: 160,
                        },
                        {
                          key: 'dueAt',
                          label: 'New follow-up due — ' + tz,
                          type: 'datetime-local',
                        },
                      ]}
                      initial={{ title: task.title, dueAt: '' }}
                      submitLabel="Reschedule follow-up"
                      onSave={async (value) => {
                        await crmRequest(
                          'followups/' + task.id + '/reschedule',
                          'POST',
                          {
                            ...value,
                            version: task.version,
                            dueAt: businessInstant(String(value.dueAt), tz),
                          },
                        );
                        context.changed('Follow-up rescheduled.');
                        result.refresh();
                      }}
                    />
                  </details>
                )}
                {canWrite && task.status === 'OPEN' && (
                  <div className="property-toolbar">
                    {['COMPLETED', 'CANCELLED'].map((status) => (
                      <button
                        key={status}
                        onClick={async () => {
                          try {
                            if (
                              !(await context.ask(
                                'Mark this follow-up ' +
                                  status.toLowerCase() +
                                  '?',
                              ))
                            )
                              return;
                            await crmRequest(
                              'followups/' + task.id + '/state',
                              'POST',
                              { version: task.version, status, note: '' },
                            );
                            context.changed('Follow-up updated.');
                            result.refresh();
                          } catch (e) {
                            setError(
                              e instanceof Error ? e.message : 'Update failed',
                            );
                          }
                        }}
                      >
                        {status === 'COMPLETED'
                          ? 'Complete follow-up'
                          : 'Cancel follow-up'}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
            {canWrite && (
              <RecordForm
                fields={[
                  { key: 'title', label: 'Follow-up title', maxLength: 160 },
                  {
                    key: 'dueAt',
                    label: 'Follow-up due — ' + tz,
                    type: 'datetime-local',
                  },
                ]}
                initial={{ title: '', dueAt: '' }}
                submitLabel="Schedule follow-up"
                onSave={async (value) => {
                  await crmRequest('leads/' + id + '/followups', 'POST', {
                    ...value,
                    dueAt: businessInstant(String(value.dueAt), tz),
                  });
                  context.changed('Follow-up scheduled.');
                  result.refresh();
                }}
              />
            )}
          </Panel>
          <Panel title="Property visits">
            {appointments.map((a) => (
              <p key={a.id}>
                {a.status} ·{' '}
                {a.starts_at ? (
                  <Stamp value={a.starts_at} context={context} />
                ) : a.requested_date ? (
                  'Requested date ' + a.requested_date
                ) : (
                  'Awaiting scheduling'
                )}{' '}
                · {a.staff_name ?? 'Unassigned'}
              </p>
            ))}
            {!appointments.length && <p>No visits requested.</p>}
            <Link href="/admin/crm/appointments" className="text-link">
              Manage appointment calendar
            </Link>
            {has(context, 'crm:appointments') && (
              <RecordForm
                fields={[
                  {
                    key: 'notes',
                    label: 'Visit request note',
                    type: 'textarea',
                    optional: true,
                    maxLength: 2000,
                  },
                ]}
                initial={{ notes: '' }}
                submitLabel="Request a site visit"
                onSave={async (value) => {
                  await crmRequest('appointments', 'POST', {
                    ...value,
                    leadId: id,
                  });
                  context.changed('Visit requested; it is not confirmed.');
                  result.refresh();
                }}
              />
            )}
          </Panel>
          <Panel title="Consent and original inquiry">
            <p>Consent recorded: {lead.consent ? 'Yes' : 'Not recorded'}</p>
            <p>{lead.consent_provenance}</p>
            <details>
              <summary>View immutable original submission</summary>
              {Object.entries(lead.original_submission ?? {}).map(
                ([key, value]) => (
                  <p key={key}>
                    <strong>{key.replaceAll('_', ' ')}:</strong>{' '}
                    {value === null ? 'Not supplied' : String(value)}
                  </p>
                ),
              )}
            </details>
          </Panel>
        </div>
      </div>
    </>
  );
}
