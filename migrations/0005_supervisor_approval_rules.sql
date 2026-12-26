-- Migration 0005: >70 passing threshold (min 71%), unlimited attempts, field training assumed completed, supervisor approval workflow.
-- Strictly zero aviation, aircraft, or ARFF content.

UPDATE examinations
SET passing_score = 71,
    max_attempts = 999999,
    instructions = 'Field training is assumed completed (roleplay). Score above 70 points (minimum 71%) with unlimited attempts to submit your certification request for department supervisor approval.',
    updated_at = datetime('now');

UPDATE certification_tiers
SET min_exam_score = 71
WHERE tier_order = 1 AND min_exam_score > 71;

UPDATE certifications
SET exam_requirements = 'Written assessment (> 70 pts / min 71%), unlimited attempts, field training assumed completed, department supervisor approval required.',
    updated_at = datetime('now');
