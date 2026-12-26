export type RoleCode = 'student' | 'instructor' | 'supervisor' | 'admin';

export type CertificateStatus = 'VALID' | 'EXPIRED' | 'REVOKED' | 'SUSPENDED';

export interface Department {
  id: string;
  code: string;
  slug: string;
  name: string;
  short_name: string;
  description: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  logo_url: string | null;
  seal_url: string | null;
  signatory_name: string;
  signatory_title: string;
  headquarters: string;
  established_year: number;
  is_active: number;
  cert_count?: number;
  active_certificate_count?: number;
}

export interface CertificationTier {
  id: string;
  certification_id: string;
  name: string;
  tier_order: number;
  description: string;
  min_exam_score: number;
}

export interface Certification {
  id: string;
  code: string;
  abbreviation: string;
  name: string;
  description: string;
  department_id: string | null;
  department_code?: string | null;
  department_name?: string | null;
  is_community_wide: number;
  duration_hours: number;
  expiration_days: number;
  requirements: string;
  exam_requirements: string;
  issuing_authority: string;
  training_status: 'open' | 'restricted' | 'archived';
  tiers: CertificationTier[];
  course_id?: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  badge_number: string | null;
  rank_title: string | null;
  role_code: RoleCode;
  department_id: string | null;
  department_code?: string | null;
  department_name?: string | null;
  is_active: number;
  created_at: string;
}

export interface CertificateRecord {
  id: string;
  certificate_number: string;
  user_id: string;
  holder_name: string;
  certification_id: string;
  certification_name: string;
  certification_abbreviation: string;
  department_id: string | null;
  department_code: string | null;
  department_name: string | null;
  department_primary_color?: string;
  department_secondary_color?: string;
  department_accent_color?: string;
  tier_id: string | null;
  tier_name: string;
  status: CertificateStatus;
  effective_status: CertificateStatus;
  issued_at: string;
  expires_at: string | null;
  issuing_authority: string;
  authorized_signatory: string;
  signatory_title: string;
  status_reason: string | null;
  events?: CertificateEvent[];
}

export interface CertificateEvent {
  id: string;
  certificate_id: string;
  event_type: string;
  actor_name: string;
  reason: string | null;
  previous_status: string | null;
  new_status: string;
  created_at: string;
}

export interface CourseSummary {
  id: string;
  title: string;
  code: string;
  description: string;
  department_id: string | null;
  department_code: string | null;
  department_name: string | null;
  certification_id: string;
  certification_name: string;
  certification_abbreviation: string;
  instructor_id: string | null;
  instructor_name: string | null;
  duration_hours: number;
  status: 'draft' | 'published' | 'archived';
  module_count: number;
  lesson_count: number;
  has_exam: boolean;
  enrollment_status?: string | null;
  progress_percent?: number;
}

export interface LessonItem {
  id: string;
  module_id: string;
  title: string;
  content_markdown: string;
  resource_url: string | null;
  duration_minutes: number;
  sort_order: number;
  completed?: boolean;
}

export interface CourseModule {
  id: string;
  course_id: string;
  title: string;
  description: string;
  sort_order: number;
  lessons: LessonItem[];
}

export interface ExamQuestionPublic {
  id: string;
  question_type: 'multiple_choice' | 'true_false';
  prompt: string;
  options: string[];
  points: number;
  sort_order: number;
  correct_answer?: string;
}

export interface CourseDetail extends CourseSummary {
  modules: CourseModule[];
  examination: {
    id: string;
    title: string;
    instructions: string;
    passing_score: number;
    max_attempts: number;
    time_limit_minutes: number;
    questions: ExamQuestionPublic[];
  } | null;
  enrollment: {
    id: string;
    status: string;
    progress_percent: number;
    enrolled_at: string;
    completed_at: string | null;
  } | null;
  attempts: Array<{
    id: string;
    attempt_number: number;
    score_percent: number;
    passed: number;
    instructor_notes: string | null;
    submitted_at: string;
  }>;
}

export interface Announcement {
  id: string;
  title: string;
  summary: string;
  body: string;
  department_id: string | null;
  department_code: string | null;
  author_name: string;
  published_at: string;
  is_pinned: number;
}

export interface BrandAsset {
  id: string;
  asset_key: string;
  asset_type: 'academy_logo' | 'department_logo' | 'department_seal' | 'certificate_background' | 'watermark' | 'authorized_signature' | 'instructor_signature';
  department_id: string | null;
  label: string;
  file_name: string;
  content_type: string;
  r2_key: string;
  url: string;
  updated_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details_json: string | null;
  created_at: string;
}

export interface CertificationApplication {
  id: string;
  user_id: string;
  applicant_name: string;
  applicant_email: string;
  certification_id: string;
  certification_name: string;
  certification_abbreviation: string;
  department_code: string | null;
  tier_id: string | null;
  tier_name: string | null;
  application_type: 'initial' | 'renewal';
  status: 'pending' | 'approved' | 'rejected';
  exam_score: number | null;
  notes: string | null;
  reviewer_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface AdminStats {
  total_members: number;
  active_certificates: number;
  expiring_soon: number;
  expired_certificates: number;
  revoked_certificates: number;
  suspended_certificates: number;
  courses_in_progress: number;
  pending_applications: number;
  certifications_by_department: Array<{ department: string; count: number; active: number }>;
  monthly_issued: Array<{ month: string; count: number }>;
  course_completion_rates: Array<{ course: string; completed: number; active: number }>;
  expiration_trends: Array<{ bucket: string; count: number }>;
  recent_certificates: CertificateRecord[];
}
