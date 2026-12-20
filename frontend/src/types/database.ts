export type UserRole =
  | "super_admin"
  | "owner"
  | "admin"
  | "manager"
  | "team_lead"
  | "worker";
export type MemberStatus = "active" | "suspended" | "invited";
export type ProjectStatus = "active" | "completed" | "archived";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskStatus =
  | "draft"
  | "assigned"
  | "in_progress"
  | "submitted"
  | "changes_requested"
  | "approved"
  | "cancelled";
export type ReviewStatus = "pending" | "approved" | "rejected";
export type RequestStatus = "pending" | "approved" | "rejected";
export type LanguageCode = "en" | "ta";

export interface Company {
  id: string;
  name: string;
  slug: string;
  employee_code_prefix: string;
  next_employee_seq: number;
  default_language: LanguageCode;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  preferred_language: LanguageCode;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface CompanyMember {
  id: string;
  company_id: string;
  user_id: string | null;
  email: string;
  full_name: string;
  role: UserRole;
  employee_code: string;
  department_id: string | null;
  designation: string | null;
  phone: string | null;
  joining_date: string | null;
  status: MemberStatus;
  internal_remarks: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  department?: Department | null;
}

export interface Client {
  id: string;
  company_id: string;
  name: string;
  contact_name: string | null;
  contact_email: string | null;
  notes: string | null;
  status: "active" | "archived";
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  company_id: string;
  client_id: string | null;
  name: string;
  description: string | null;
  manager_id: string | null;
  deadline: string | null;
  status: ProjectStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  company_id: string;
  project_id: string | null;
  assigned_to: string;
  created_by: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  start_date: string | null;
  deadline: string;
  custom_fields: Record<string, string | number | boolean>;
  is_recurring: boolean;
  recurrence_rule: string | null;
  template_id?: string | null;
  recurring_schedule_id?: string | null;
  occurrence_key?: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskSubmission {
  id: string;
  company_id: string;
  task_id: string;
  submitted_by: string;
  version: number;
  drive_url: string;
  comments: string | null;
  review_status: ReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_feedback: string | null;
  submitted_at: string;
}

export interface TaskActivity {
  id: string;
  company_id: string;
  task_id: string;
  actor_id: string | null;
  event_type: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  company_id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ExtensionRequest {
  id: string;
  company_id: string;
  task_id: string;
  requested_by: string;
  current_deadline: string;
  requested_deadline: string;
  reason: string;
  status: RequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
}

export interface CancellationRequest {
  id: string;
  company_id: string;
  task_id: string;
  requested_by: string;
  reason: string;
  status: RequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string;
}

export interface AuditEvent {
  id: string;
  company_id: string;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
}

export interface LoginActivity {
  id: string;
  company_id: string | null;
  user_id: string;
  event_type: string;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface TaskImportBatch {
  id: string;
  company_id: string;
  created_by: string;
  source_type: "csv" | "xlsx" | "manual_bulk";
  file_name: string | null;
  idempotency_key: string;
  total_rows: number;
  imported_count: number;
  failed_count: number;
  status: "completed" | "partial" | "failed";
  summary: Record<string, unknown>;
  created_at: string;
}

export type TemplateStatus = "active" | "archived";
export type RecurrenceType = "daily" | "weekly" | "monthly" | "custom_interval";
export type ScheduleStatus = "active" | "paused" | "cancelled" | "completed";
export type GenerationLogStatus =
  | "generated"
  | "skipped_duplicate"
  | "skipped_inactive"
  | "failed";

export interface TaskTemplate {
  id: string;
  company_id: string;
  name: string;
  title: string;
  description: string | null;
  default_priority: TaskPriority;
  deadline_offset_hours: number;
  default_project_id: string | null;
  default_client_id: string | null;
  custom_fields: Record<string, string | number | boolean>;
  status: TemplateStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecurringTaskSchedule {
  id: string;
  company_id: string;
  template_id: string | null;
  title: string;
  description: string | null;
  assigned_to: string;
  project_id: string | null;
  priority: TaskPriority;
  custom_fields: Record<string, string | number | boolean>;
  recurrence_type: RecurrenceType;
  interval_value: number;
  weekdays: number[];
  monthly_day: number | null;
  timezone: string;
  run_time_hhmm: string;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  generated_count: number;
  deadline_offset_hours: number;
  status: ScheduleStatus;
  next_run_at: string | null;
  last_run_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RecurringGenerationLog {
  id: string;
  company_id: string;
  schedule_id: string;
  occurrence_key: string;
  scheduled_for: string;
  task_id: string | null;
  status: GenerationLogStatus;
  attempt_count: number;
  error_message: string | null;
  triggered_by: "cron" | "manual" | "api";
  created_at: string;
}

export type AnnouncementStatus = "draft" | "scheduled" | "published" | "archived";
export type AnnouncementScope = "all" | "departments" | "project" | "selected";

export interface Announcement {
  id: string;
  company_id: string;
  title: string;
  body: string;
  target_scope: AnnouncementScope;
  target_department_ids: string[];
  target_project_id: string | null;
  status: AnnouncementStatus;
  published_at: string | null;
  expires_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementView {
  id: string;
  company_id: string;
  announcement_id: string;
  user_id: string;
  read_at: string;
}

export type SupportTicketStatus =
  | "open"
  | "in_progress"
  | "waiting_for_response"
  | "resolved"
  | "closed";

export interface SupportTicket {
  id: string;
  company_id: string;
  created_by: string;
  category: string;
  priority: TaskPriority;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  assigned_to: string | null;
  resolution_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupportTicketComment {
  id: string;
  company_id: string;
  ticket_id: string;
  author_id: string;
  body: string;
  created_at: string;
}

export interface SupportTicketAttachment {
  id: string;
  company_id: string;
  ticket_id: string;
  uploaded_by: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  storage_path: string;
  created_at: string;
}

export type SubscriptionPlanId =
  | "free_trial"
  | "starter"
  | "professional"
  | "business"
  | "enterprise";

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "expired";

export type BillingCycle = "monthly" | "annual";

export interface SubscriptionPlanFeatures {
  bulkImport?: boolean;
  recurringTasks?: boolean;
  reportsExport?: boolean;
  customDomain?: boolean;
  prioritySupport?: boolean;
}

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  tagline: string;
  monthly_price_cents: number;
  annual_price_cents: number;
  max_members: number;
  max_projects: number;
  max_tasks: number;
  features: SubscriptionPlanFeatures;
  is_active: boolean;
  sort_order: number;
}

export interface CompanySubscription {
  id: string;
  company_id: string;
  plan_id: SubscriptionPlanId;
  status: SubscriptionStatus;
  billing_cycle: BillingCycle;
  trial_starts_at: string | null;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  external_provider: string | null;
  external_customer_id: string | null;
  external_subscription_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionEvent {
  id: string;
  company_id: string;
  actor_id: string | null;
  event_type: string;
  from_plan_id: string | null;
  to_plan_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface OrganizationMembershipSummary {
  companyId: string;
  companyName: string;
  companySlug: string;
  role: UserRole;
  status: MemberStatus;
  employeeCode: string;
}

export interface PlatformOrganizationOverview {
  company_id: string;
  company_name: string;
  company_slug: string;
  created_at: string;
  plan_id: string;
  subscription_status: string;
  member_count: number;
  project_count: number;
  task_count: number;
}
