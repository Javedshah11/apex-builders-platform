export type Lead = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  project_id: string | null;
  unit_id: string | null;
  source: string;
  assigned_staff_id: string | null;
  assigned_name: string | null;
  project_name: string | null;
  unit_identifier: string | null;
  lead_status: string;
  priority: string;
  requirements: string;
  message: string;
  interest: string;
  kind: string;
  consent: boolean;
  consent_provenance: string;
  loss_reason_id: string | null;
  loss_reason: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  next_follow_up: string | null;
  original_submission?: Record<string, unknown>;
};
export type Activity = {
  id: string;
  lead_id: string;
  kind: string;
  body: string;
  metadata: Record<string, unknown>;
  occurred_at: string;
  actor_name: string | null;
  lead_name?: string;
};
export type FollowUp = {
  id: string;
  lead_id: string;
  title: string;
  due_at: string;
  status: string;
  version: number;
  assigned_staff_id: string;
  assigned_name: string;
  lead_name?: string;
};
export type Appointment = {
  id: string;
  lead_id: string;
  request_id: string | null;
  staff_id: string | null;
  status: string;
  requested_date: string | null;
  starts_at: string | null;
  ends_at: string | null;
  notes: string;
  version: number;
  created_at: string;
  lead_name?: string;
  email?: string | null;
  phone?: string | null;
  project_name?: string | null;
  staff_name?: string | null;
};
export type CrmOptions = {
  projects: { id: string; name: string }[];
  units: {
    id: string;
    identifier: string;
    project_id: string;
    project_name: string;
  }[];
  staff: { id: string; display_name: string; role: string }[];
  lossReasons: { id: string; name: string; active: boolean }[];
  settings: {
    time_zone: string;
    retention_days: number | null;
    version: number;
  };
  leadStages: string[];
  leadTransitions: Record<string, string[]>;
  appointmentTransitions: Record<string, string[]>;
};
export type PageResult<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};
export type Detail = {
  lead: Lead;
  activities: Activity[];
  tasks: FollowUp[];
  appointments: Appointment[];
};
export type Bars = { label: string; value: number }[];
export type Report = {
  totals: Record<string, number>;
  stages: Bars;
  timeZone: string;
  projects?: Bars;
  workloads?: Bars;
  inquiryTrend?: Bars;
  appointmentRequests?: Bars;
  appointmentCompletions?: Bars;
  followUps?: Bars;
};
export type Notice = {
  id: string;
  kind: string;
  lead_id: string;
  appointment_id: string | null;
  task_id: string | null;
  available_at: string;
  read_at: string | null;
};
