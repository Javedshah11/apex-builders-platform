'use client';
import Link from 'next/link';
import { useState } from 'react';
import { LeadDetail, LeadList } from './crm-leads';
import { Appointments } from './crm-appointments';
import { Activities, Dashboard } from './crm-reports';
import {
  ErrorState,
  Loading,
  useCrmConfirmation,
  useCrmResource,
  type CrmContext,
} from './crm-shared';
import type { CrmOptions } from './crm-types';
export type CrmView =
  'dashboard' | 'leads' | 'lead' | 'appointments' | 'activities' | 'reports';
export function CrmClient({
  view,
  id,
  permissions,
  actorId,
  actorRole,
}: {
  view: CrmView;
  id?: string;
  permissions: string[];
  actorId: string;
  actorRole: string;
}) {
  const options = useCrmResource<CrmOptions>('options');
  const confirmation = useCrmConfirmation();
  const [message, setMessage] = useState('');
  const titles: Record<CrmView, string> = {
    dashboard: 'Customer relationships.',
    leads: 'Leads & sales pipeline.',
    lead: 'Customer lead.',
    appointments: 'Appointments & site visits.',
    activities: 'Activities & follow-ups.',
    reports: 'CRM reporting.',
  };
  const context: CrmContext | null = options.data
    ? {
        options: options.data,
        permissions,
        actorId,
        actorRole,
        ask: confirmation.ask,
        changed: setMessage,
        refreshOptions: options.refresh,
      }
    : null;
  return (
    <main id="main-content" className="admin-main">
      <p className="eyebrow">SALES & CUSTOMER SERVICE</p>
      <h1>{titles[view]}</h1>
      <nav className="property-tabs" aria-label="CRM sections">
        {[
          ['dashboard', '/admin/crm', 'Overview'],
          ['leads', '/admin/crm/leads', 'Leads & pipeline'],
          ['appointments', '/admin/crm/appointments', 'Appointments'],
          ['activities', '/admin/crm/activities', 'Activities & tasks'],
          ...(permissions.includes('crm:reports')
            ? [['reports', '/admin/crm/reports', 'Reports & configuration']]
            : []),
        ].map(([key, href, label]) => (
          <Link
            key={key}
            href={href}
            aria-current={
              view === key || (view === 'lead' && key === 'leads')
                ? 'page'
                : undefined
            }
          >
            {label}
          </Link>
        ))}
      </nav>
      {message && (
        <p className="admin-message" role="status">
          {message}
        </p>
      )}
      {options.error && (
        <ErrorState message={options.error} retry={options.refresh} />
      )}{' '}
      {options.loading && <Loading />}
      {context && (
        <>
          {view === 'dashboard' && <Dashboard context={context} />}{' '}
          {view === 'reports' && <Dashboard context={context} reports />}{' '}
          {view === 'leads' && <LeadList context={context} />}{' '}
          {view === 'lead' && id && <LeadDetail id={id} context={context} />}{' '}
          {view === 'appointments' && <Appointments context={context} />}{' '}
          {view === 'activities' && <Activities context={context} />}
        </>
      )}
      {confirmation.dialog}
    </main>
  );
}
