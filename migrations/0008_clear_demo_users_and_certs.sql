-- Remove all seeded/demo users, certificates, applications, enrollments, attempts, and audit history.
-- Preserves all departments (with real seals), certifications, courses, modules, lessons, 48x10 exams, roles, and settings.
DELETE FROM certificate_events;
DELETE FROM certificates;
DELETE FROM certification_applications;
DELETE FROM examination_attempts;
DELETE FROM lesson_progress;
DELETE FROM enrollments;
DELETE FROM department_memberships;
DELETE FROM audit_logs;
DELETE FROM users;
