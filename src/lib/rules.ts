import type { CertificateStatus, RoleCode } from '../shared/types';

export const BANNED_AVIATION_PATTERNS: readonly RegExp[] = [
  /\baviation\b/i,
  /\baircraft\b/i,
  /\bairplane\b/i,
  /\bairfield\b/i,
  /\barff\b/i,
  /\bavu\b/i,
  /\bhelicopter\b/i,
  /\bhelipad\b/i,
  /\baviaci[oó]n\b/i,
  /\bavi[oó]n\b/i,
  /\baviones\b/i,
  /\bfixed[- ]wing\b/i,
  /\brotorcraft\b/i,
];

export function containsProhibitedAviationTerm(text: string): boolean {
  return BANNED_AVIATION_PATTERNS.some((pattern) => pattern.test(text));
}

export function resolveEffectiveCertificateStatus(
  storedStatus: CertificateStatus,
  expiresAt: string | null | undefined,
  now: Date = new Date()
): CertificateStatus {
  if (storedStatus === 'REVOKED' || storedStatus === 'SUSPENDED') {
    return storedStatus;
  }
  if (expiresAt) {
    const expiryDate = new Date(expiresAt);
    if (!Number.isNaN(expiryDate.getTime()) && expiryDate.getTime() < now.getTime()) {
      return 'EXPIRED';
    }
  }
  return 'VALID';
}

export interface ExamQuestionForGrading {
  id: string;
  correct_answer: string;
  points: number;
}

export interface ExamGradingResult {
  score_percent: number;
  earned_points: number;
  total_points: number;
  correct_count: number;
  total_questions: number;
  passed: boolean;
}

export function gradeExamination(
  questions: ExamQuestionForGrading[],
  answers: Record<string, string>,
  passingScore: number
): ExamGradingResult {
  if (questions.length === 0) {
    return {
      score_percent: 0,
      earned_points: 0,
      total_points: 0,
      correct_count: 0,
      total_questions: 0,
      passed: false,
    };
  }

  let totalPoints = 0;
  let earnedPoints = 0;
  let correctCount = 0;

  for (const q of questions) {
    const pts = q.points > 0 ? q.points : 10;
    totalPoints += pts;
    const submitted = (answers[q.id] ?? '').trim().toLowerCase();
    const expected = q.correct_answer.trim().toLowerCase();
    if (submitted.length > 0 && submitted === expected) {
      earnedPoints += pts;
      correctCount += 1;
    }
  }

  const scorePercent = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
  return {
    score_percent: scorePercent,
    earned_points: earnedPoints,
    total_points: totalPoints,
    correct_count: correctCount,
    total_questions: questions.length,
    passed: scorePercent >= passingScore,
  };
}

export function generateCertificateNumber(year: number = new Date().getUTCFullYear()): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `CERT-${year}-${suffix}`;
}

export function isValidCertificateNumber(value: string): boolean {
  return /^CERT-\d{4}-[A-Z0-9]{8}$/i.test(value.trim());
}

const ROLE_HIERARCHY: Record<RoleCode, number> = {
  student: 1,
  instructor: 2,
  supervisor: 3,
  admin: 4,
};

export function hasRoleLevel(userRole: RoleCode, minimumRole: RoleCode): boolean {
  return (ROLE_HIERARCHY[userRole] ?? 0) >= (ROLE_HIERARCHY[minimumRole] ?? 99);
}

export function canIssueCertificates(userRole: RoleCode): boolean {
  return userRole === 'instructor' || userRole === 'supervisor' || userRole === 'admin';
}

export function canManageCatalog(userRole: RoleCode): boolean {
  return userRole === 'admin';
}

export function canReviewDepartmentPersonnel(userRole: RoleCode): boolean {
  return userRole === 'supervisor' || userRole === 'admin';
}

export function calculateExpirationDate(issuedAtIso: string, expirationDays: number): string | null {
  if (!Number.isFinite(expirationDays) || expirationDays <= 0) {
    return null;
  }
  const base = new Date(issuedAtIso);
  if (Number.isNaN(base.getTime())) {
    return null;
  }
  const next = new Date(base.getTime() + expirationDays * 86400 * 1000);
  return next.toISOString();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

export function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function computeCompletionPercent(completedLessons: number, totalLessons: number): number {
  if (totalLessons <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((completedLessons / totalLessons) * 100)));
}
