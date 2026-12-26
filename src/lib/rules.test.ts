import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateExpirationDate,
  canIssueCertificates,
  canManageCatalog,
  canReviewDepartmentPersonnel,
  computeCompletionPercent,
  containsProhibitedAviationTerm,
  generateCertificateNumber,
  gradeExamination,
  hasRoleLevel,
  isValidCertificateNumber,
  isValidEmail,
  resolveEffectiveCertificateStatus,
  validatePasswordStrength,
} from './rules';

test('aviation exclusion guard detects banned terms in English and Spanish', () => {
  assert.equal(containsProhibitedAviationTerm('Aviation Unit (AVU)'), true);
  assert.equal(containsProhibitedAviationTerm('Aircraft Rescue and Firefighting'), true);
  assert.equal(containsProhibitedAviationTerm('ARFF Specialist'), true);
  assert.equal(containsProhibitedAviationTerm('Certificado de Aviación'), true);
  assert.equal(containsProhibitedAviationTerm('Aerial Apparatus Operator fire ladder truck'), false);
  assert.equal(containsProhibitedAviationTerm('K9 Handler'), false);
  assert.equal(containsProhibitedAviationTerm('Marine Patrol'), false);
});

test('seed migrations strictly exclude all aviation, aircraft, and ARFF certifications', () => {
  const migDir = path.resolve(process.cwd(), 'migrations');
  const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const rawSql = fs.readFileSync(path.join(migDir, file), 'utf-8');
    const cleanSql = rawSql.replace(/--.*$/gm, '');
    assert.equal(containsProhibitedAviationTerm(cleanSql), false, `${file} must not contain any aviation/aircraft/ARFF terms`);
  }
});

test('certificate status resolves expiration, revoked, and suspended accurately', () => {
  const now = new Date('2026-12-26T12:00:00.000Z');
  assert.equal(resolveEffectiveCertificateStatus('VALID', '2027-06-01T00:00:00.000Z', now), 'VALID');
  assert.equal(resolveEffectiveCertificateStatus('VALID', '2026-01-01T00:00:00.000Z', now), 'EXPIRED');
  assert.equal(resolveEffectiveCertificateStatus('REVOKED', '2028-01-01T00:00:00.000Z', now), 'REVOKED');
  assert.equal(resolveEffectiveCertificateStatus('SUSPENDED', '2028-01-01T00:00:00.000Z', now), 'SUSPENDED');
  assert.equal(resolveEffectiveCertificateStatus('VALID', null, now), 'VALID');
});

test('server-side examination grading scores multiple choice and true/false properly', () => {
  const questions = [
    { id: 'q1', correct_answer: 'Option A', points: 25 },
    { id: 'q2', correct_answer: 'False', points: 25 },
    { id: 'q3', correct_answer: 'Option C', points: 25 },
    { id: 'q4', correct_answer: 'True', points: 25 },
  ];
  const passRes = gradeExamination(
    questions,
    { q1: 'option a', q2: 'False', q3: 'Option C', q4: 'False' },
    71
  );
  assert.equal(passRes.score_percent, 75);
  assert.equal(passRes.correct_count, 3);
  assert.equal(passRes.passed, true);

  const exact70 = gradeExamination(
    [
      { id: 'a', correct_answer: 'yes', points: 70 },
      { id: 'b', correct_answer: 'yes', points: 30 },
    ],
    { a: 'yes', b: 'no' },
    71
  );
  assert.equal(exact70.score_percent, 70);
  assert.equal(exact70.passed, false);

  const failRes = gradeExamination(
    questions,
    { q1: 'Option A', q2: 'True', q3: 'Wrong', q4: 'False' },
    71
  );
  assert.equal(failRes.score_percent, 25);
  assert.equal(failRes.passed, false);
});

test('certificate number generation produces unique non-guessable CERT-YYYY-XXXXXXXX IDs', () => {
  const a = generateCertificateNumber(2026);
  const b = generateCertificateNumber(2026);
  assert.equal(isValidCertificateNumber(a), true);
  assert.equal(isValidCertificateNumber(b), true);
  assert.notEqual(a, b);
  assert.equal(isValidCertificateNumber('INVALID-123'), false);
});

test('RBAC role helpers enforce hierarchy correctly', () => {
  assert.equal(hasRoleLevel('student', 'instructor'), false);
  assert.equal(hasRoleLevel('instructor', 'instructor'), true);
  assert.equal(canIssueCertificates('student'), false);
  assert.equal(canIssueCertificates('instructor'), true);
  assert.equal(canIssueCertificates('supervisor'), true);
  assert.equal(canReviewDepartmentPersonnel('instructor'), false);
  assert.equal(canReviewDepartmentPersonnel('supervisor'), true);
  assert.equal(canReviewDepartmentPersonnel('admin'), true);
  assert.equal(canManageCatalog('supervisor'), false);
  assert.equal(canManageCatalog('admin'), true);
});

test('expiration date, progress percent, email, and password validation work cleanly', () => {
  assert.equal(calculateExpirationDate('2026-01-01T00:00:00.000Z', 365), '2027-01-01T00:00:00.000Z');
  assert.equal(calculateExpirationDate('2026-01-01T00:00:00.000Z', 0), null);
  assert.equal(computeCompletionPercent(2, 4), 50);
  assert.equal(computeCompletionPercent(5, 4), 100);
  assert.equal(isValidEmail('officer@mdpsa-roleplay.org'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(validatePasswordStrength('short1'), 'Password must be at least 8 characters long.');
  assert.equal(validatePasswordStrength('lettersonly'), 'Password must contain at least one letter and one number.');
  assert.equal(validatePasswordStrength('StrongPass2026'), null);
});
