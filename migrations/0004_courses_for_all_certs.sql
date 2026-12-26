-- Migration 0004: Ensure every certification in MDPSA has a published course, module, lessons, and server-graded exam
-- Uses NOT EXISTS guards so hand-crafted courses remain intact. Zero aviation/aircraft/ARFF content.

INSERT OR IGNORE INTO courses (id, title, code, description, department_id, certification_id, instructor_id, duration_hours, status)
SELECT
  'course-' || c.id,
  c.name || ' Certification Program',
  c.code || '-101',
  c.description,
  c.department_id,
  c.id,
  CASE c.department_id
    WHEN 'dept-mdso' THEN 'usr-inst-mdso'
    WHEN 'dept-mpd' THEN 'usr-inst-mpd'
    WHEN 'dept-mbpd' THEN 'usr-sup-mbpd'
    WHEN 'dept-fhp' THEN 'usr-inst-fhp'
    WHEN 'dept-mdfra' THEN 'usr-inst-mdfra'
    ELSE 'usr-inst-mdso'
  END,
  c.duration_hours,
  'published'
FROM certifications c
WHERE NOT EXISTS (
  SELECT 1 FROM courses co WHERE co.certification_id = c.id
);

INSERT OR IGNORE INTO course_modules (id, course_id, title, description, sort_order)
SELECT
  'mod-' || c.id || '-1',
  co.id,
  'Module 1: Core Standards & Field Readiness',
  'Foundational operational doctrine, safety compliance, and reporting requirements for ' || c.name || '.',
  1
FROM certifications c
INNER JOIN courses co ON co.certification_id = c.id
WHERE NOT EXISTS (
  SELECT 1 FROM course_modules cm WHERE cm.course_id = co.id
);

INSERT OR IGNORE INTO lessons (id, module_id, title, content_markdown, duration_minutes, sort_order)
SELECT
  'les-' || c.id || '-1',
  cm.id,
  'Scope, Safety & Standard Operating Procedures',
  c.description || ' Personnel seeking the ' || c.name || ' (' || c.abbreviation || ') credential must follow established academy safety guidelines, maintain clear radio communications, and verify equipment readiness before every assignment.',
  25,
  1
FROM certifications c
INNER JOIN courses co ON co.certification_id = c.id
INNER JOIN course_modules cm ON cm.course_id = co.id AND cm.sort_order = 1
WHERE NOT EXISTS (
  SELECT 1 FROM lessons l WHERE l.module_id = cm.id AND l.sort_order = 1
);

INSERT OR IGNORE INTO lessons (id, module_id, title, content_markdown, duration_minutes, sort_order)
SELECT
  'les-' || c.id || '-2',
  cm.id,
  'Requirements, Documentation & Renewal Standards',
  'Certification requirements: ' || c.requirements || ' Upon passing the server-graded examination, a verifiable roleplay credential is issued for ' || c.expiration_days || ' days under ' || c.issuing_authority || '. All field actions must be accurately logged for supervisory review.',
  20,
  2
FROM certifications c
INNER JOIN courses co ON co.certification_id = c.id
INNER JOIN course_modules cm ON cm.course_id = co.id AND cm.sort_order = 1
WHERE NOT EXISTS (
  SELECT 1 FROM lessons l WHERE l.module_id = cm.id AND l.sort_order = 2
);

INSERT OR IGNORE INTO examinations (id, course_id, title, instructions, passing_score, max_attempts, time_limit_minutes)
SELECT
  'exam-' || c.id,
  co.id,
  c.name || ' (' || c.abbreviation || ') Examination',
  'Complete all questions below. Achieve at least 80% to earn your ' || c.name || ' certification immediately (graded server-side).',
  80,
  5,
  25
FROM certifications c
INNER JOIN courses co ON co.certification_id = c.id
WHERE NOT EXISTS (
  SELECT 1 FROM examinations ex WHERE ex.course_id = co.id
);

INSERT OR IGNORE INTO examination_questions (id, examination_id, question_type, prompt, options_json, correct_answer, points, sort_order)
SELECT
  'q-' || c.id || '-1',
  ex.id,
  'multiple_choice',
  'What is the minimum passing score required on this examination to earn the ' || c.name || ' (' || c.abbreviation || ') certification?',
  '["80%","50%","25%","No exam is required"]',
  '80%',
  34,
  1
FROM certifications c
INNER JOIN courses co ON co.certification_id = c.id
INNER JOIN examinations ex ON ex.course_id = co.id
WHERE NOT EXISTS (
  SELECT 1 FROM examination_questions q WHERE q.examination_id = ex.id
);

INSERT OR IGNORE INTO examination_questions (id, examination_id, question_type, prompt, options_json, correct_answer, points, sort_order)
SELECT
  'q-' || c.id || '-2',
  ex.id,
  'true_false',
  'Personnel assigned under ' || c.name || ' (' || c.abbreviation || ') must verify equipment readiness and follow documented safety procedures prior to field operations.',
  '["True","False"]',
  'True',
  33,
  2
FROM certifications c
INNER JOIN courses co ON co.certification_id = c.id
INNER JOIN examinations ex ON ex.course_id = co.id
WHERE NOT EXISTS (
  SELECT 1 FROM examination_questions q WHERE q.examination_id = ex.id AND q.sort_order = 2
);

INSERT OR IGNORE INTO examination_questions (id, examination_id, question_type, prompt, options_json, correct_answer, points, sort_order)
SELECT
  'q-' || c.id || '-3',
  ex.id,
  'true_false',
  'Credentials issued through MDPSA represent official government licenses rather than fictional roleplay certifications.',
  '["True","False"]',
  'False',
  33,
  3
FROM certifications c
INNER JOIN courses co ON co.certification_id = c.id
INNER JOIN examinations ex ON ex.course_id = co.id
WHERE NOT EXISTS (
  SELECT 1 FROM examination_questions q WHERE q.examination_id = ex.id AND q.sort_order = 3
);
