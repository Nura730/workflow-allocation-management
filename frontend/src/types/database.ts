export type UserRole = "super_admin" | "admin" | "worker";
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
  require_admin_mfa: boolean;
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
