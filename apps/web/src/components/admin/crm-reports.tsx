'use client';
import { useState } from 'react';
import Link from 'next/link';
import { RecordForm } from './property-client';
import {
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
import type {
  Activity,
  Bars,
  FollowUp,
  Notice,
  PageResult,
  Report,
} from './crm-types';
function Chart({ title, items }: { title: string; items: Bars }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <Panel title={title}>
      {!items.length ? (
        <p>No records in this selection.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="crm-chart">
            <thead>
              <tr>
                <th>Group</th>
                <th>Count</th>
                <th>Distribution</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={item.label + '-' + index}>
                  <th>{item.label.replaceAll('_', ' ')}</th>
                  <td>{item.value}</td>
                  <td>
                    <span aria-hidden="true" className="crm-chart-track">
                      <span style={{ width: `${(item.value / max) * 100}%` }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
function Metrics({ report }: { report: Report }) {
  const labels: Record<string, string> = {
    total: 'Total leads',
    new: 'New inquiries',
    unassigned: 'Unassigned leads',
    awaiting_follow_up: 'Leads awaiting follow-up',
    overdue_follow_up: 'Leads with overdue follow-ups',
    qualified: 'Qualified leads',
    scheduled_visits: 'Upcoming scheduled visits',
    completed_visits: 'Completed visits',
    won: 'WON CRM outcomes',
    lost: 'Lost leads',
  };
  return (
    <div className="crm-metrics">
      {Object.entries(labels).map(([key, label]) => (
        <article className="admin-panel" key={key}>
          <p>{label}</p>
          <strong>{report.totals[key] ?? 0}</strong>
        </article>
      ))}
    </div>
  );
}
export function Dashboard({
  context,
  reports = false,
}: {
  context: CrmContext;
  reports?: boolean;
}) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const result = useCrmResource<Report>(
    (reports ? 'reports' : 'summary') + '?' + new URLSearchParams(filters),
  );
  const notices = useCrmResource<Notice[]>('notifications');
  return (
    <>
      <p>
        Metrics reflect authorized database records. Lead totals use the
        selected creation-date cohort; pipeline stages describe current CRM
        outcomes. No revenue or verified-sale metrics are inferred.
      </p>
      <CrmFilters context={context} stages={false} onApply={setFilters} />
      {result.error && (
        <ErrorState message={result.error} retry={result.refresh} />
      )}{' '}
      {result.loading && <Loading />}
      {result.data && (
        <>
          <Metrics report={result.data} />
          <div className="crm-two-column">
            <Chart title="Current lead stages" items={result.data.stages} />
            <Panel title="CRM outcome definition">
              <strong className="admin-number">
                {result.data.totals.won_outcome_percent}%
              </strong>
              <p>
                WON lead outcomes divided by all leads created within the
                selected cohort. This is an operational CRM outcome ratio, not a
                financial or verified property-sale conversion rate.
              </p>
              <p>Business timezone: {result.data.timeZone}</p>
            </Panel>
          </div>
          {reports && (
            <div className="crm-two-column">
              <Chart
                title="Lead volume by project"
                items={result.data.projects ?? []}
              />
              <Chart
                title="Assigned agent workloads"
                items={result.data.workloads ?? []}
              />
              <Chart
                title="Inquiry creation trend"
                items={result.data.inquiryTrend ?? []}
              />
              <Chart
                title="Appointment request trend"
                items={result.data.appointmentRequests ?? []}
              />
              <Chart
                title="Appointment completion trend"
                items={result.data.appointmentCompletions ?? []}
              />
              <Chart
                title="Follow-up completion states"
                items={result.data.followUps ?? []}
              />
            </div>
          )}
        </>
      )}
      {!reports && (
        <Panel title="Internal notifications">
          <p>
            Stored application events only. Email, SMS and WhatsApp delivery are
            not configured.
          </p>
          <button onClick={notices.refresh}>Refresh notifications</button>
          {notices.error && <p role="alert">{notices.error}</p>}
          {!notices.data?.length && <p>No available notifications.</p>}
          <ul className="crm-timeline">
            {notices.data?.map((n) => (
              <li key={n.id}>
                <Link
                  href={
                    n.appointment_id
                      ? '/admin/crm/appointments'
                      : '/admin/crm/leads/' + n.lead_id
                  }
                >
                  {n.kind.replaceAll('.', ' ')}
                </Link>
                <small>
                  <Stamp value={n.available_at} context={context} />
                </small>
                {n.read_at ? (
                  <span>Read</span>
                ) : (
                  <button
                    onClick={async () => {
                      try {
                        await crmRequest(
                          'notifications/' + n.id + '/read',
                          'POST',
                          {},
                        );
                        notices.refresh();
                      } catch {
                        context.changed(
                          'Notification could not be updated. Refresh and retry.',
                        );
                      }
                    }}
                  >
                    Mark read
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {reports && context.permissions.includes('crm:configure') && (
        <>
          <Panel title="CRM configuration">
            <p>
              Retention is a policy foundation only. Saving a number does not
              activate automatic customer deletion or data export.
            </p>
            <RecordForm
              key={context.options.settings.version}
              fields={[
                {
                  key: 'timeZone',
                  label: 'Business timezone (IANA)',
                  maxLength: 80,
                },
                {
                  key: 'retentionDays',
                  label: 'Proposed retention days (optional)',
                  type: 'number',
                  nullable: true,
                  min: 1,
                  max: 36500,
                },
              ]}
              initial={{
                timeZone: context.options.settings.time_zone,
                retentionDays: context.options.settings.retention_days,
              }}
              submitLabel="Save CRM configuration"
              onSave={async (value) => {
                if (
                  !(await context.ask(
                    'Update the business timezone or retention foundation? Existing appointment instants remain unchanged.',
                  ))
                )
                  return false;
                await crmRequest('settings', 'PATCH', {
                  ...value,
                  version: context.options.settings.version,
                });
                context.refreshOptions();
                context.changed(
                  'CRM configuration updated. No deletion job was activated.',
                );
              }}
            />
          </Panel>
          <Panel title="Configurable loss reasons">
            {context.options.lossReasons.map((reason) => (
              <details key={reason.id}>
                <summary>
                  {reason.name} · {reason.active ? 'Active' : 'Inactive'}
                </summary>
                <RecordForm
                  fields={[
                    { key: 'name', label: 'Loss reason name', maxLength: 160 },
                    {
                      key: 'active',
                      label: 'Active for new lost outcomes',
                      type: 'checkbox',
                    },
                  ]}
                  initial={reason}
                  submitLabel="Update loss reason"
                  onSave={async (value) => {
                    await crmRequest(
                      'loss-reasons/' + reason.id,
                      'PATCH',
                      value,
                    );
                    context.refreshOptions();
                    context.changed('Loss reason updated.');
                  }}
                />
              </details>
            ))}
            <h3>Add loss reason</h3>
            <RecordForm
              fields={[
                { key: 'name', label: 'New loss reason', maxLength: 160 },
                {
                  key: 'active',
                  label: 'Available for lost leads',
                  type: 'checkbox',
                },
              ]}
              initial={{ name: '', active: true }}
              submitLabel="Add loss reason"
              onSave={async (value) => {
                await crmRequest('loss-reasons', 'POST', value);
                context.refreshOptions();
                context.changed('Loss reason added.');
              }}
            />
          </Panel>
        </>
      )}
    </>
  );
}
export function Activities({ context }: { context: CrmContext }) {
  const [filters, setFilters] = useState<Record<string, string>>({}),
    [page, setPage] = useState(1),
    [taskPage, setTaskPage] = useState(1),
    [taskStatus, setTaskStatus] = useState('OPEN');
  const result = useCrmResource<PageResult<Activity>>(
    'activities?' +
      new URLSearchParams({ ...filters, page: String(page), limit: '30' }),
  );
  const tasks = useCrmResource<PageResult<FollowUp>>(
    'followups?' +
      new URLSearchParams({
        ...filters,
        page: String(taskPage),
        limit: '20',
        taskStatus,
      }),
  );
  const [error, setError] = useState('');
  return (
    <>
      <CrmFilters
        context={context}
        onApply={(value) => {
          setFilters(value);
          setPage(1);
          setTaskPage(1);
        }}
      />
      <Panel title="Follow-up worklist">
        <label>
          Follow-up state
          <select
            value={taskStatus}
            onChange={(e) => {
              setTaskStatus(e.target.value);
              setTaskPage(1);
            }}
          >
            {['OPEN', 'OVERDUE', 'COMPLETED', 'CANCELLED'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {tasks.loading && <Loading />}
        {tasks.error && (
          <ErrorState message={tasks.error} retry={tasks.refresh} />
        )}{' '}
        {error && <p role="alert">{error}</p>}
        {tasks.data && (
          <>
            <div className="admin-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Follow-up</th>
                    <th>Customer</th>
                    <th>Due — {context.options.settings.time_zone}</th>
                    <th>Assigned staff</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.data.items.map((t) => (
                    <tr key={t.id}>
                      <td>{t.title}</td>
                      <td>
                        <Link href={'/admin/crm/leads/' + t.lead_id}>
                          {t.lead_name}
                        </Link>
                      </td>
                      <td>
                        <Stamp value={t.due_at} context={context} />
                      </td>
                      <td>{t.assigned_name}</td>
                      <td>
                        {t.status === 'OPEN' &&
                          context.permissions.includes('crm:write') && (
                            <button
                              onClick={async () => {
                                try {
                                  if (
                                    !(await context.ask(
                                      'Mark this follow-up completed?',
                                    ))
                                  )
                                    return;
                                  await crmRequest(
                                    'followups/' + t.id + '/state',
                                    'POST',
                                    {
                                      version: t.version,
                                      status: 'COMPLETED',
                                      note: '',
                                    },
                                  );
                                  tasks.refresh();
                                  result.refresh();
                                  context.changed('Follow-up completed.');
                                } catch (e) {
                                  setError(
                                    e instanceof Error
                                      ? e.message
                                      : 'Unable to complete',
                                  );
                                }
                              }}
                            >
                              Complete follow-up
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!tasks.data.items.length && <p>No tasks in this selection.</p>}
            <Pager result={tasks.data} onPage={setTaskPage} />
          </>
        )}
      </Panel>
      <Panel title="Customer activity timeline">
        {result.loading && <Loading />}
        {result.error && (
          <ErrorState message={result.error} retry={result.refresh} />
        )}{' '}
        {result.data && (
          <>
            <ol className="crm-timeline">
              {result.data.items.map((a) => (
                <li key={a.id}>
                  <Link href={'/admin/crm/leads/' + a.lead_id}>
                    {a.lead_name}
                  </Link>
                  <strong>
                    {a.kind.replaceAll('.', ' ').replaceAll('_', ' ')}
                  </strong>
                  <small>
                    <Stamp value={a.occurred_at} context={context} /> ·{' '}
                    {a.actor_name ?? 'Inquiry received'}
                  </small>
                  {a.body && <p className="crm-plain">{a.body}</p>}
                </li>
              ))}
            </ol>
            {!result.data.items.length && (
              <p>No interactions match these filters.</p>
            )}
            <Pager result={result.data} onPage={setPage} />
          </>
        )}
      </Panel>
    </>
  );
}
