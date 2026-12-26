import {
  calculateExpirationDate,
  canIssueCertificates,
  canManageCatalog,
  canReviewDepartmentPersonnel,
  computeCompletionPercent,
  containsProhibitedAviationTerm,
  generateCertificateNumber,
  gradeExamination,
  isValidEmail,
  resolveEffectiveCertificateStatus,
  validatePasswordStrength,
} from '../lib/rules';
import type { RoleCode } from '../shared/types';
import { generateId, hashPassword, signSessionToken, verifyPassword, verifySessionToken } from './crypto';
import type { WorkerEnv } from './env';

interface AuthedUser {
  id: string;
  email: string;
  full_name: string;
  badge_number: string | null;
  rank_title: string | null;
  role_code: RoleCode;
  department_id: string | null;
  is_active: number;
}

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': status === 200 ? 'no-store' : 'no-store',
      ...extraHeaders,
    },
  });
}

function err(message: string, status = 400): Response {
  return json({ error: message }, status);
}

async function readJson<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function getAuthUser(request: Request, env: WorkerEnv): Promise<AuthedUser | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const payload = await verifySessionToken(token, env.JWT_SECRET);
  if (!payload) return null;
  const user = await env.DB.prepare(
    `SELECT id, email, full_name, badge_number, rank_title, role_code, department_id, is_active
     FROM users WHERE id = ? AND is_active = 1`
  )
    .bind(payload.sub)
    .first<AuthedUser>();
  return user ?? null;
}

async function logAudit(
  env: WorkerEnv,
  actor: AuthedUser | null,
  actorEmailFallback: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      generateId('log'),
      actor?.id ?? null,
      actor?.email ?? actorEmailFallback,
      action,
      entityType,
      entityId,
      details ? JSON.stringify(details) : null
    )
    .run();
}

function decorateCert<T extends { status: string; expires_at?: string | null }>(row: T) {
  return {
    ...row,
    effective_status: resolveEffectiveCertificateStatus(
      row.status as 'VALID' | 'EXPIRED' | 'REVOKED' | 'SUSPENDED',
      row.expires_at ?? null
    ),
  };
}

async function getAdminConfigured(env: WorkerEnv): Promise<boolean> {
  const existing = await env.DB.prepare(
    `SELECT COUNT(*) as count FROM users WHERE role_code = 'admin' AND password_hash != '!LOCKED!'`
  ).first<{ count: number }>();
  return (existing?.count ?? 0) > 0;
}

export async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  try {
    // --- Health & Auth Status ---
    if (path === '/api/auth/status' && method === 'GET') {
      const adminClaimed = await getAdminConfigured(env);
      return json({ admin_claimed: adminClaimed, env_admin_configured: Boolean(env.ADMIN_BOOTSTRAP_PASSWORD?.trim()) });
    }

    // --- One-time First-Run Academy Administrator Claim ---
    if (path === '/api/auth/bootstrap-admin' && method === 'POST') {
      const alreadyClaimed = await getAdminConfigured(env);
      if (alreadyClaimed) {
        return err('An Academy Administrator account is already configured. Please sign in normally.', 409);
      }
      const body = await readJson<{ email?: string; full_name?: string; password?: string }>(request);
      const email = (body?.email ?? '').trim().toLowerCase();
      const fullName = (body?.full_name ?? '').trim();
      const password = body?.password ?? '';
      if (!isValidEmail(email)) return err('Enter a valid administrator email address.');
      if (fullName.length < 3) return err('Enter the administrator full name.');
      const pwError = validatePasswordStrength(password);
      if (pwError) return err(pwError);

      const passwordHash = await hashPassword(password);
      const userId = generateId('usr');
      await env.DB.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, badge_number, rank_title, role_code, department_id, is_active)
         VALUES (?, ?, ?, ?, 'HQ-001', 'Academy Director', 'admin', 'dept-mdso', 1)`
      )
        .bind(userId, email, passwordHash, fullName)
        .run();

      const token = await signSessionToken(
        { sub: userId, email, role: 'admin', exp: Math.floor(Date.now() / 1000) + 86400 * 7 },
        env.JWT_SECRET
      );
      await logAudit(env, null, email, 'ADMIN_ACCOUNT_CLAIMED', 'user', userId, { full_name: fullName });
      const profile = await env.DB.prepare(
        `SELECT u.id, u.email, u.full_name, u.badge_number, u.rank_title, u.role_code, u.department_id,
                d.code as department_code, d.name as department_name, u.is_active, u.created_at
         FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?`
      )
        .bind(userId)
        .first();
      return json({ token, user: profile }, 201);
    }

    // --- Register (Always Student/Member role) ---
    if (path === '/api/auth/register' && method === 'POST') {
      const body = await readJson<{
        email?: string;
        password?: string;
        full_name?: string;
        department_id?: string;
        badge_number?: string;
      }>(request);
      const email = (body?.email ?? '').trim().toLowerCase();
      const password = body?.password ?? '';
      const fullName = (body?.full_name ?? '').trim();
      const departmentId = body?.department_id?.trim() || null;
      const badgeNumber = body?.badge_number?.trim() || null;

      if (!isValidEmail(email)) return err('Please provide a valid email address.');
      if (fullName.length < 2) return err('Please provide your full name.');
      const pwError = validatePasswordStrength(password);
      if (pwError) return err(pwError);

      const exists = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
      if (exists) return err('An account with this email already exists.', 409);

      if (departmentId) {
        const dept = await env.DB.prepare(`SELECT id FROM departments WHERE id = ?`).bind(departmentId).first();
        if (!dept) return err('Selected department was not found.');
      }

      const passwordHash = await hashPassword(password);
      const userId = generateId('usr');
      await env.DB.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, badge_number, rank_title, role_code, department_id, is_active)
         VALUES (?, ?, ?, ?, ?, 'Academy Member', 'student', ?, 1)`
      )
        .bind(userId, email, passwordHash, fullName, badgeNumber, departmentId)
        .run();

      if (departmentId) {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO department_memberships (id, user_id, department_id, division, badge_number, status)
           VALUES (?, ?, ?, 'Recruit Training', ?, 'active')`
        )
          .bind(generateId('dm'), userId, departmentId, badgeNumber)
          .run();
      }

      const token = await signSessionToken(
        { sub: userId, email, role: 'student', exp: Math.floor(Date.now() / 1000) + 86400 * 7 },
        env.JWT_SECRET
      );
      await logAudit(env, null, email, 'MEMBER_REGISTERED', 'user', userId, { department_id: departmentId });
      const profile = await env.DB.prepare(
        `SELECT u.id, u.email, u.full_name, u.badge_number, u.rank_title, u.role_code, u.department_id,
                d.code as department_code, d.name as department_name, u.is_active, u.created_at
         FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?`
      )
        .bind(userId)
        .first();
      return json({ token, user: profile }, 201);
    }

    // --- Login ---
    if (path === '/api/auth/login' && method === 'POST') {
      const body = await readJson<{ email?: string; password?: string }>(request);
      const email = (body?.email ?? '').trim().toLowerCase();
      const password = body?.password ?? '';
      if (!email || !password) return err('Email and password are required.');

      // Optional env ADMIN_BOOTSTRAP_PASSWORD login override for server-configured admin
      const user = await env.DB.prepare(
        `SELECT u.id, u.email, u.password_hash, u.full_name, u.badge_number, u.rank_title, u.role_code,
                u.department_id, d.code as department_code, d.name as department_name, u.is_active, u.created_at
         FROM users u LEFT JOIN departments d ON u.department_id = d.id
         WHERE u.email = ?`
      )
        .bind(email)
        .first<AuthedUser & { password_hash: string; department_code?: string; department_name?: string; created_at: string }>();

      if (!user || !user.is_active) {
        return err('Invalid email or password.', 401);
      }

      const envOverrideValid =
        user.role_code === 'admin' &&
        Boolean(env.ADMIN_BOOTSTRAP_PASSWORD?.trim()) &&
        password === env.ADMIN_BOOTSTRAP_PASSWORD?.trim();

      const validPassword = envOverrideValid || (await verifyPassword(password, user.password_hash));
      if (!validPassword) {
        return err('Invalid email or password.', 401);
      }

      const token = await signSessionToken(
        { sub: user.id, email: user.email, role: user.role_code, exp: Math.floor(Date.now() / 1000) + 86400 * 7 },
        env.JWT_SECRET
      );
      await logAudit(env, user, user.email, 'USER_SIGNED_IN', 'user', user.id);
      const { password_hash: _omit, ...safeUser } = user;
      return json({ token, user: safeUser });
    }

    if (path === '/api/auth/me' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Authentication required.', 401);
      const full = await env.DB.prepare(
        `SELECT u.id, u.email, u.full_name, u.badge_number, u.rank_title, u.role_code, u.department_id,
                d.code as department_code, d.name as department_name, u.is_active, u.created_at
         FROM users u LEFT JOIN departments d ON u.department_id = d.id WHERE u.id = ?`
      )
        .bind(user.id)
        .first();
      return json({ user: full });
    }

    // --- Public Settings ---
    if (path === '/api/settings' && method === 'GET') {
      const rows = await env.DB.prepare(`SELECT setting_key, setting_value FROM academy_settings`).all<{
        setting_key: string;
        setting_value: string;
      }>();
      const settings: Record<string, string> = {};
      for (const r of rows.results) settings[r.setting_key] = r.setting_value;
      return json({ settings });
    }

    if (path === '/api/settings' && method === 'PUT') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const body = await readJson<Record<string, string>>(request);
      if (!body) return err('Invalid payload.');
      const allowed = ['academy_name', 'academy_short', 'disclaimer_banner', 'contact_email', 'campus_location', 'default_expiration_days'];
      for (const key of allowed) {
        if (typeof body[key] === 'string') {
          await env.DB.prepare(
            `INSERT INTO academy_settings (setting_key, setting_value, updated_at) VALUES (?, ?, datetime('now'))
             ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')`
          )
            .bind(key, body[key].trim())
            .run();
        }
      }
      await logAudit(env, user, user.email, 'SETTINGS_UPDATED', 'settings', 'academy', body);
      return json({ success: true });
    }

    // --- Public Departments ---
    if (path === '/api/departments' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT d.*,
                (SELECT COUNT(*) FROM certifications c WHERE c.department_id = d.id) as cert_count,
                (SELECT COUNT(*) FROM certificates ct WHERE ct.department_id = d.id AND ct.status = 'VALID') as active_certificate_count
         FROM departments d
         ORDER BY d.code ASC`
      ).all();
      return json({ departments: rows.results });
    }

    const deptMatch = path.match(/^\/api\/departments\/([a-z0-9-]+)$/i);
    if (deptMatch && method === 'GET') {
      const slug = deptMatch[1].toLowerCase();
      const dept = await env.DB.prepare(
        `SELECT * FROM departments WHERE LOWER(slug) = ? OR LOWER(code) = ?`
      )
        .bind(slug, slug)
        .first<Record<string, unknown>>();
      if (!dept) return err('Department not found.', 404);

      const certs = await env.DB.prepare(
        `SELECT c.*, (SELECT id FROM courses co WHERE co.certification_id = c.id LIMIT 1) as course_id
         FROM certifications c WHERE c.department_id = ? ORDER BY c.name ASC`
      )
        .bind(dept.id)
        .all<Record<string, unknown>>();

      const tiers = await env.DB.prepare(
        `SELECT t.* FROM certification_tiers t
         INNER JOIN certifications c ON c.id = t.certification_id
         WHERE c.department_id = ? ORDER BY t.tier_order ASC`
      )
        .bind(dept.id)
        .all<Record<string, unknown>>();

      const certsWithTiers = certs.results.map((c) => ({
        ...c,
        tiers: tiers.results.filter((t) => t.certification_id === c.id),
      }));

      const courses = await env.DB.prepare(
        `SELECT co.*, cert.name as certification_name, cert.abbreviation as certification_abbreviation,
                u.full_name as instructor_name,
                (SELECT COUNT(*) FROM course_modules cm WHERE cm.course_id = co.id) as module_count,
                (SELECT COUNT(*) FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id WHERE cm.course_id = co.id) as lesson_count,
                EXISTS(SELECT 1 FROM examinations ex WHERE ex.course_id = co.id) as has_exam
         FROM courses co
         INNER JOIN certifications cert ON cert.id = co.certification_id
         LEFT JOIN users u ON u.id = co.instructor_id
         WHERE co.department_id = ? AND co.status = 'published'
         ORDER BY co.title ASC`
      )
        .bind(dept.id)
        .all();

      const announcements = await env.DB.prepare(
        `SELECT * FROM academy_announcements WHERE department_id = ? ORDER BY published_at DESC LIMIT 5`
      )
        .bind(dept.id)
        .all();

      return json({
        department: dept,
        certifications: certsWithTiers,
        courses: courses.results,
        announcements: announcements.results,
      });
    }

    const deptIdMatch = path.match(/^\/api\/departments\/([^/]+)$/);
    if (deptIdMatch && method === 'PUT') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const id = decodeURIComponent(deptIdMatch[1]);
      const body = await readJson<Record<string, unknown>>(request);
      if (!body) return err('Invalid payload.');
      await env.DB.prepare(
        `UPDATE departments SET
           name = COALESCE(?, name),
           description = COALESCE(?, description),
           primary_color = COALESCE(?, primary_color),
           secondary_color = COALESCE(?, secondary_color),
           accent_color = COALESCE(?, accent_color),
           signatory_name = COALESCE(?, signatory_name),
           signatory_title = COALESCE(?, signatory_title),
           headquarters = COALESCE(?, headquarters),
           updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(
          body.name ?? null,
          body.description ?? null,
          body.primary_color ?? null,
          body.secondary_color ?? null,
          body.accent_color ?? null,
          body.signatory_name ?? null,
          body.signatory_title ?? null,
          body.headquarters ?? null,
          id
        )
        .run();
      await logAudit(env, user, user.email, 'DEPARTMENT_UPDATED', 'department', id);
      return json({ success: true });
    }

    // --- Certifications Catalog (Public GET, Admin POST/PUT/DELETE) ---
    if (path === '/api/certifications' && method === 'GET') {
      const deptCode = url.searchParams.get('department')?.trim().toUpperCase();
      const q = url.searchParams.get('q')?.trim().toLowerCase();
      const rows = await env.DB.prepare(
        `SELECT c.*, d.code as department_code, d.name as department_name,
                (SELECT id FROM courses co WHERE co.certification_id = c.id LIMIT 1) as course_id
         FROM certifications c
         LEFT JOIN departments d ON d.id = c.department_id
         ORDER BY c.is_community_wide ASC, d.code ASC, c.name ASC`
      ).all<Record<string, unknown>>();

      const tiers = await env.DB.prepare(`SELECT * FROM certification_tiers ORDER BY tier_order ASC`).all<Record<string, unknown>>();

      let list: Array<Record<string, unknown>> = rows.results.map((c) => ({
        ...c,
        tiers: tiers.results.filter((t) => t.certification_id === c.id),
      }));

      if (deptCode === 'COMMUNITY') {
        list = list.filter((c) => Number(c.is_community_wide) === 1);
      } else if (deptCode && deptCode !== 'ALL') {
        list = list.filter((c) => String(c.department_code || '').toUpperCase() === deptCode);
      }
      if (q) {
        list = list.filter(
          (c) =>
            String(c.name).toLowerCase().includes(q) ||
            String(c.abbreviation).toLowerCase().includes(q) ||
            String(c.description).toLowerCase().includes(q)
        );
      }
      return json({ certifications: list });
    }

    if (path === '/api/certifications' && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const body = await readJson<{
        name?: string;
        abbreviation?: string;
        code?: string;
        description?: string;
        department_id?: string | null;
        is_community_wide?: boolean;
        duration_hours?: number;
        expiration_days?: number;
        requirements?: string;
        exam_requirements?: string;
        issuing_authority?: string;
        training_status?: 'open' | 'restricted' | 'archived';
        tiers?: Array<{ name: string; description: string; min_exam_score: number }>;
      }>(request);

      const name = (body?.name ?? '').trim();
      const abbr = (body?.abbreviation ?? '').trim().toUpperCase();
      const description = (body?.description ?? '').trim();
      if (!name || !abbr || !description) {
        return err('Name, abbreviation, and description are required.');
      }
      if (containsProhibitedAviationTerm(`${name} ${abbr} ${description} ${body?.code ?? ''}`)) {
        return err('Aviation or aircraft-related certifications are strictly excluded from MDPSA.');
      }

      const id = generateId('cert');
      const isCommunity = Boolean(body?.is_community_wide) || !body?.department_id;
      const code = (body?.code ?? `${isCommunity ? 'COMM' : 'DEPT'}-${abbr}`).toUpperCase();
      await env.DB.prepare(
        `INSERT INTO certifications (
           id, code, abbreviation, name, description, department_id, is_community_wide,
           duration_hours, expiration_days, requirements, exam_requirements, issuing_authority, training_status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          code,
          abbr,
          name,
          description,
          isCommunity ? null : body?.department_id ?? null,
          isCommunity ? 1 : 0,
          Number(body?.duration_hours) || 40,
          Number(body?.expiration_days) || 730,
          (body?.requirements ?? 'Completion of academy curriculum and passing examination.').trim(),
          (body?.exam_requirements ?? 'Written assessment (80% minimum passing score).').trim(),
          (body?.issuing_authority ?? 'Miami-Dade Public Safety Academy').trim(),
          body?.training_status ?? 'open'
        )
        .run();

      const tiersInput =
        body?.tiers && body.tiers.length > 0
          ? body.tiers
          : [
              { name: 'Tier I – Basic', description: 'Foundational operational qualification.', min_exam_score: 80 },
              { name: 'Tier II – Intermediate', description: 'Expanded field proficiency.', min_exam_score: 85 },
              { name: 'Tier III – Senior Specialist', description: 'Master-level institutional qualification.', min_exam_score: 92 },
            ];

      for (let i = 0; i < tiersInput.length; i++) {
        const t = tiersInput[i];
        await env.DB.prepare(
          `INSERT INTO certification_tiers (id, certification_id, name, tier_order, description, min_exam_score)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
          .bind(generateId('tier'), id, t.name.trim(), i + 1, (t.description ?? '').trim(), Number(t.min_exam_score) || 80)
          .run();
      }

      // Automatically create a published course, module, lesson, and starter exam for the new certification
      const autoCourseId = generateId('course');
      const autoModuleId = generateId('mod');
      const autoExamId = generateId('exam');
      await env.DB.prepare(
        `INSERT INTO courses (id, title, code, description, department_id, certification_id, instructor_id, duration_hours, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published')`
      )
        .bind(autoCourseId, `${name} Certification Program`, `${code}-101`, description, isCommunity ? null : body?.department_id ?? null, id, user.id, Number(body?.duration_hours) || 40)
        .run();
      await env.DB.prepare(
        `INSERT INTO course_modules (id, course_id, title, description, sort_order) VALUES (?, ?, 'Module 1: Core Standards', ?, 1)`
      )
        .bind(autoModuleId, autoCourseId, `Foundational readiness standards for ${name}.`)
        .run();
      await env.DB.prepare(
        `INSERT INTO lessons (id, module_id, title, content_markdown, duration_minutes, sort_order) VALUES (?, ?, ?, ?, 25, 1)`
      )
        .bind(generateId('les'), autoModuleId, `${name} Safety & Operations`, description)
        .run();
      await env.DB.prepare(
        `INSERT INTO examinations (id, course_id, title, instructions, passing_score, max_attempts, time_limit_minutes)
         VALUES (?, ?, ?, 'Field training is assumed completed (roleplay). Score above 70 points (min 71%) with unlimited attempts to submit for department supervisor approval.', 71, 999999, 25)`
      )
        .bind(autoExamId, autoCourseId, `${name} (${abbr}) Examination`)
        .run();
      await env.DB.prepare(
        `INSERT INTO examination_questions (id, examination_id, question_type, prompt, options_json, correct_answer, points, sort_order)
         VALUES (?, ?, 'true_false', ?, '["True","False"]', 'True', 100, 1)`
      )
        .bind(generateId('q'), autoExamId, `Personnel pursuing ${name} (${abbr}) must follow documented academy safety procedures.`)
        .run();

      await logAudit(env, user, user.email, 'CERTIFICATION_CREATED', 'certification', id, { name, abbreviation: abbr, course_id: autoCourseId });
      return json({ id, course_id: autoCourseId, success: true }, 201);
    }

    const certMatch = path.match(/^\/api\/certifications\/([^/]+)$/);
    if (certMatch && method === 'PUT') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const id = decodeURIComponent(certMatch[1]);
      const body = await readJson<Record<string, unknown>>(request);
      if (!body) return err('Invalid payload.');
      if (containsProhibitedAviationTerm(`${body.name ?? ''} ${body.abbreviation ?? ''} ${body.description ?? ''}`)) {
        return err('Aviation or aircraft-related certifications are strictly excluded from MDPSA.');
      }
      await env.DB.prepare(
        `UPDATE certifications SET
           name = COALESCE(?, name),
           abbreviation = COALESCE(?, abbreviation),
           description = COALESCE(?, description),
           duration_hours = COALESCE(?, duration_hours),
           expiration_days = COALESCE(?, expiration_days),
           requirements = COALESCE(?, requirements),
           exam_requirements = COALESCE(?, exam_requirements),
           training_status = COALESCE(?, training_status),
           updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(
          body.name ?? null,
          typeof body.abbreviation === 'string' ? body.abbreviation.toUpperCase() : null,
          body.description ?? null,
          body.duration_hours ?? null,
          body.expiration_days ?? null,
          body.requirements ?? null,
          body.exam_requirements ?? null,
          body.training_status ?? null,
          id
        )
        .run();
      await logAudit(env, user, user.email, 'CERTIFICATION_UPDATED', 'certification', id);
      return json({ success: true });
    }

    if (certMatch && method === 'DELETE') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const id = decodeURIComponent(certMatch[1]);
      const issued = await env.DB.prepare(`SELECT COUNT(*) as count FROM certificates WHERE certification_id = ?`)
        .bind(id)
        .first<{ count: number }>();
      if ((issued?.count ?? 0) > 0) {
        return err('Cannot delete a certification that has issued certificates. Archive it instead.', 409);
      }
      await env.DB.prepare(`DELETE FROM certifications WHERE id = ?`).bind(id).run();
      await logAudit(env, user, user.email, 'CERTIFICATION_DELETED', 'certification', id);
      return json({ success: true });
    }

    // --- Public Certificate Verification ---
    if (path === '/api/verify' && method === 'GET') {
      const q = (url.searchParams.get('q') ?? '').trim();
      if (!q) {
        const recent = await env.DB.prepare(
          `SELECT ct.id, ct.certificate_number, ct.holder_name, ct.tier_name, ct.status,
                  ct.issued_at, ct.expires_at, ct.issuing_authority, ct.authorized_signatory, ct.signatory_title,
                  ct.status_reason, c.name as certification_name, c.abbreviation as certification_abbreviation,
                  d.code as department_code, d.name as department_name,
                  d.primary_color as department_primary_color, d.secondary_color as department_secondary_color,
                  d.accent_color as department_accent_color
           FROM certificates ct
           INNER JOIN certifications c ON c.id = ct.certification_id
           LEFT JOIN departments d ON d.id = ct.department_id
           ORDER BY ct.issued_at DESC LIMIT 12`
        ).all<Record<string, unknown>>();
        return json({ results: recent.results.map((r) => decorateCert(r as { status: string; expires_at?: string | null })) });
      }

      const like = `%${q}%`;
      const rows = await env.DB.prepare(
        `SELECT ct.id, ct.certificate_number, ct.holder_name, ct.tier_name, ct.status,
                ct.issued_at, ct.expires_at, ct.issuing_authority, ct.authorized_signatory, ct.signatory_title,
                ct.status_reason, c.name as certification_name, c.abbreviation as certification_abbreviation,
                d.code as department_code, d.name as department_name,
                d.primary_color as department_primary_color, d.secondary_color as department_secondary_color,
                d.accent_color as department_accent_color
         FROM certificates ct
         INNER JOIN certifications c ON c.id = ct.certification_id
         LEFT JOIN departments d ON d.id = ct.department_id
         WHERE ct.certificate_number LIKE ? OR ct.holder_name LIKE ? OR c.abbreviation LIKE ? OR c.name LIKE ?
         ORDER BY ct.issued_at DESC LIMIT 40`
      )
        .bind(like, like, like, like)
        .all<Record<string, unknown>>();

      return json({ results: rows.results.map((r) => decorateCert(r as { status: string; expires_at?: string | null })) });
    }

    const verifyMatch = path.match(/^\/api\/verify\/([^/]+)$/);
    if (verifyMatch && method === 'GET') {
      const certNum = decodeURIComponent(verifyMatch[1]).trim().toUpperCase();
      const row = await env.DB.prepare(
        `SELECT ct.id, ct.certificate_number, ct.holder_name, ct.tier_name, ct.status,
                ct.issued_at, ct.expires_at, ct.issuing_authority, ct.authorized_signatory, ct.signatory_title,
                ct.status_reason, ct.certification_id, ct.department_id,
                c.name as certification_name, c.abbreviation as certification_abbreviation,
                d.code as department_code, d.name as department_name,
                d.primary_color as department_primary_color, d.secondary_color as department_secondary_color,
                d.accent_color as department_accent_color
         FROM certificates ct
         INNER JOIN certifications c ON c.id = ct.certification_id
         LEFT JOIN departments d ON d.id = ct.department_id
         WHERE UPPER(ct.certificate_number) = ?`
      )
        .bind(certNum)
        .first<Record<string, unknown>>();

      if (!row) return err('Certificate ID not found in academy records.', 404);
      const events = await env.DB.prepare(
        `SELECT id, event_type, actor_name, reason, previous_status, new_status, created_at
         FROM certificate_events WHERE certificate_id = ? ORDER BY created_at DESC`
      )
        .bind(row.id)
        .all();

      return json({
        certificate: {
          ...decorateCert(row as { status: string; expires_at?: string | null }),
          events: events.results,
        },
      });
    }

    // --- Announcements ---
    if (path === '/api/announcements' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT a.*, d.code as department_code
         FROM academy_announcements a
         LEFT JOIN departments d ON d.id = a.department_id
         ORDER BY a.is_pinned DESC, a.published_at DESC LIMIT 20`
      ).all();
      return json({ announcements: rows.results });
    }

    if (path === '/api/announcements' && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Instructor or administrator privileges required.', 403);
      const body = await readJson<{ title?: string; summary?: string; body?: string; department_id?: string | null; is_pinned?: boolean }>(request);
      if (!body?.title?.trim() || !body?.summary?.trim() || !body?.body?.trim()) {
        return err('Title, summary, and body are required.');
      }
      const id = generateId('ann');
      await env.DB.prepare(
        `INSERT INTO academy_announcements (id, title, summary, body, department_id, author_name, is_pinned)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(id, body.title.trim(), body.summary.trim(), body.body.trim(), body.department_id || null, user.full_name, body.is_pinned ? 1 : 0)
        .run();
      await logAudit(env, user, user.email, 'ANNOUNCEMENT_CREATED', 'announcement', id, { title: body.title });
      return json({ id, success: true }, 201);
    }

    const annDeleteMatch = path.match(/^\/api\/announcements\/([^/]+)$/);
    if (annDeleteMatch && method === 'DELETE') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      await env.DB.prepare(`DELETE FROM academy_announcements WHERE id = ?`).bind(decodeURIComponent(annDeleteMatch[1])).run();
      return json({ success: true });
    }

    // --- Courses & Training (Strictly scoped to user's department + Community-Wide for non-admins) ---
    if (path === '/api/courses' && method === 'GET') {
      const user = await getAuthUser(request, env);
      const isRestrictedToDept = Boolean(user && user.role_code !== 'admin' && user.department_id);
      const rows = isRestrictedToDept
        ? await env.DB.prepare(
            `SELECT co.*, d.code as department_code, d.name as department_name,
                    c.name as certification_name, c.abbreviation as certification_abbreviation,
                    c.is_community_wide,
                    u.full_name as instructor_name,
                    (SELECT COUNT(*) FROM course_modules cm WHERE cm.course_id = co.id) as module_count,
                    (SELECT COUNT(*) FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id WHERE cm.course_id = co.id) as lesson_count,
                    EXISTS(SELECT 1 FROM examinations ex WHERE ex.course_id = co.id) as has_exam
             FROM courses co
             INNER JOIN certifications c ON c.id = co.certification_id
             LEFT JOIN departments d ON d.id = co.department_id
             LEFT JOIN users u ON u.id = co.instructor_id
             WHERE (co.status = 'published' OR ? IN ('instructor', 'supervisor'))
               AND (co.department_id = ? OR c.is_community_wide = 1 OR co.department_id IS NULL)
             ORDER BY c.is_community_wide ASC, co.title ASC`
          )
            .bind(user!.role_code, user!.department_id)
            .all<Record<string, unknown>>()
        : await env.DB.prepare(
            `SELECT co.*, d.code as department_code, d.name as department_name,
                    c.name as certification_name, c.abbreviation as certification_abbreviation,
                    c.is_community_wide,
                    u.full_name as instructor_name,
                    (SELECT COUNT(*) FROM course_modules cm WHERE cm.course_id = co.id) as module_count,
                    (SELECT COUNT(*) FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id WHERE cm.course_id = co.id) as lesson_count,
                    EXISTS(SELECT 1 FROM examinations ex WHERE ex.course_id = co.id) as has_exam
             FROM courses co
             INNER JOIN certifications c ON c.id = co.certification_id
             LEFT JOIN departments d ON d.id = co.department_id
             LEFT JOIN users u ON u.id = co.instructor_id
             WHERE co.status = 'published' OR ? = 'admin'
             ORDER BY c.is_community_wide ASC, d.code ASC, co.title ASC`
          )
            .bind(user?.role_code ?? 'guest')
            .all<Record<string, unknown>>();

      let enrollmentMap = new Map<string, { status: string; progress_percent: number }>();
      if (user) {
        const enr = await env.DB.prepare(
          `SELECT course_id, status, progress_percent FROM enrollments WHERE user_id = ?`
        )
          .bind(user.id)
          .all<{ course_id: string; status: string; progress_percent: number }>();
        for (const e of enr.results) {
          enrollmentMap.set(e.course_id, { status: e.status, progress_percent: e.progress_percent });
        }
      }

      const courses = rows.results.map((r) => {
        const e = enrollmentMap.get(String(r.id));
        return {
          ...r,
          has_exam: Boolean(r.has_exam),
          enrollment_status: e?.status ?? null,
          progress_percent: e?.progress_percent ?? 0,
        };
      });
      return json({ courses });
    }

    if (path === '/api/courses' && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Instructor or administrator privileges required.', 403);
      const body = await readJson<{
        title?: string;
        code?: string;
        description?: string;
        department_id?: string | null;
        certification_id?: string;
        duration_hours?: number;
      }>(request);
      if (!body?.title?.trim() || !body?.code?.trim() || !body?.certification_id) {
        return err('Course title, code, and certification are required.');
      }
      if (containsProhibitedAviationTerm(`${body.title} ${body.code} ${body.description ?? ''}`)) {
        return err('Aviation or aircraft-related courses are strictly excluded from MDPSA.');
      }
      const id = generateId('course');
      await env.DB.prepare(
        `INSERT INTO courses (id, title, code, description, department_id, certification_id, instructor_id, duration_hours, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published')`
      )
        .bind(
          id,
          body.title.trim(),
          body.code.trim().toUpperCase(),
          (body.description ?? '').trim(),
          body.department_id || null,
          body.certification_id,
          user.id,
          Number(body.duration_hours) || 16
        )
        .run();

      // Create default empty examination shell so instructors can add questions immediately
      await env.DB.prepare(
        `INSERT INTO examinations (id, course_id, title, instructions, passing_score, max_attempts, time_limit_minutes)
         VALUES (?, ?, ?, 'Field training is assumed completed (roleplay). Score above 70 points (min 71%) with unlimited attempts to submit for department supervisor approval.', 71, 999999, 25)`
      )
        .bind(generateId('exam'), id, `${body.title.trim()} Examination`)
        .run();

      await logAudit(env, user, user.email, 'COURSE_CREATED', 'course', id, { code: body.code });
      return json({ id, success: true }, 201);
    }

    const courseDetailMatch = path.match(/^\/api\/courses\/([^/]+)$/);
    if (courseDetailMatch && method === 'GET') {
      const courseId = decodeURIComponent(courseDetailMatch[1]);
      const user = await getAuthUser(request, env);
      const course = await env.DB.prepare(
        `SELECT co.*, d.code as department_code, d.name as department_name,
                c.name as certification_name, c.abbreviation as certification_abbreviation,
                c.is_community_wide,
                u.full_name as instructor_name
         FROM courses co
         INNER JOIN certifications c ON c.id = co.certification_id
         LEFT JOIN departments d ON d.id = co.department_id
         LEFT JOIN users u ON u.id = co.instructor_id
         WHERE co.id = ?`
      )
        .bind(courseId)
        .first<Record<string, unknown>>();
      if (!course) return err('Course not found.', 404);
      // Enforce strict department isolation for non-admin signed-in users
      if (
        user &&
        user.role_code !== 'admin' &&
        user.department_id &&
        course.department_id &&
        course.department_id !== user.department_id &&
        Number(course.is_community_wide) !== 1
      ) {
        return err('This course belongs to another department. You can only access courses for your assigned department and Community-Wide programs.', 403);
      }

      const modules = await env.DB.prepare(
        `SELECT * FROM course_modules WHERE course_id = ? ORDER BY sort_order ASC`
      )
        .bind(courseId)
        .all<Record<string, unknown>>();

      const lessons = await env.DB.prepare(
        `SELECT l.* FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id
         WHERE cm.course_id = ? ORDER BY l.sort_order ASC`
      )
        .bind(courseId)
        .all<Record<string, unknown>>();

      let enrollment: Record<string, unknown> | null = null;
      const completedSet = new Set<string>();
      if (user) {
        enrollment = await env.DB.prepare(
          `SELECT * FROM enrollments WHERE user_id = ? AND course_id = ?`
        )
          .bind(user.id, courseId)
          .first<Record<string, unknown>>();
        if (enrollment) {
          const prog = await env.DB.prepare(
            `SELECT lesson_id FROM lesson_progress WHERE enrollment_id = ?`
          )
            .bind(enrollment.id)
            .all<{ lesson_id: string }>();
          for (const p of prog.results) completedSet.add(p.lesson_id);
        }
      }

      const modulesWithLessons = modules.results.map((m) => ({
        ...m,
        lessons: lessons.results
          .filter((l) => l.module_id === m.id)
          .map((l) => ({ ...l, completed: completedSet.has(String(l.id)) })),
      }));

      const exam = await env.DB.prepare(
        `SELECT id, title, instructions, passing_score, max_attempts, time_limit_minutes
         FROM examinations WHERE course_id = ?`
      )
        .bind(courseId)
        .first<Record<string, unknown>>();

      let examPayload: Record<string, unknown> | null = null;
      let attempts: unknown[] = [];
      if (exam) {
        const showAnswers = user && canIssueCertificates(user.role_code);
        const qRows = await env.DB.prepare(
          `SELECT id, question_type, prompt, options_json, points, sort_order, correct_answer
           FROM examination_questions WHERE examination_id = ? ORDER BY sort_order ASC`
        )
          .bind(exam.id)
          .all<{
            id: string;
            question_type: string;
            prompt: string;
            options_json: string;
            points: number;
            sort_order: number;
            correct_answer: string;
          }>();

        examPayload = {
          ...exam,
          questions: qRows.results.map((q) => ({
            id: q.id,
            question_type: q.question_type,
            prompt: q.prompt,
            options: JSON.parse(q.options_json) as string[],
            points: q.points,
            sort_order: q.sort_order,
            ...(showAnswers ? { correct_answer: q.correct_answer } : {}),
          })),
        };

        if (user) {
          const attRows = await env.DB.prepare(
            `SELECT id, attempt_number, score_percent, passed, instructor_notes, submitted_at
             FROM examination_attempts WHERE examination_id = ? AND user_id = ?
             ORDER BY attempt_number DESC`
          )
            .bind(exam.id, user.id)
            .all();
          attempts = attRows.results;
        }
      }

      return json({
        course: {
          ...course,
          module_count: modules.results.length,
          lesson_count: lessons.results.length,
          has_exam: Boolean(exam),
          modules: modulesWithLessons,
          examination: examPayload,
          enrollment,
          attempts,
        },
      });
    }

    const enrollMatch = path.match(/^\/api\/courses\/([^/]+)\/enroll$/);
    if (enrollMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Please sign in to enroll in training.', 401);
      const courseId = decodeURIComponent(enrollMatch[1]);
      const course = await env.DB.prepare(
        `SELECT co.id, co.department_id, c.is_community_wide FROM courses co INNER JOIN certifications c ON c.id = co.certification_id WHERE co.id = ?`
      )
        .bind(courseId)
        .first<{ id: string; department_id: string | null; is_community_wide: number }>();
      if (!course) return err('Course not found.', 404);
      if (
        user.role_code !== 'admin' &&
        user.department_id &&
        course.department_id &&
        course.department_id !== user.department_id &&
        course.is_community_wide !== 1
      ) {
        return err('You can only enroll in courses assigned to your own department or Community-Wide tracks.', 403);
      }
      const existing = await env.DB.prepare(`SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?`)
        .bind(user.id, courseId)
        .first<{ id: string }>();
      if (existing) return json({ id: existing.id, already_enrolled: true });
      const id = generateId('enr');
      await env.DB.prepare(
        `INSERT INTO enrollments (id, user_id, course_id, status, progress_percent) VALUES (?, ?, ?, 'enrolled', 0)`
      )
        .bind(id, user.id, courseId)
        .run();
      await logAudit(env, user, user.email, 'COURSE_ENROLLED', 'course', courseId);
      return json({ id, success: true }, 201);
    }

    const modulePostMatch = path.match(/^\/api\/courses\/([^/]+)\/modules$/);
    if (modulePostMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Instructor privileges required.', 403);
      const courseId = decodeURIComponent(modulePostMatch[1]);
      const body = await readJson<{ title?: string; description?: string }>(request);
      if (!body?.title?.trim()) return err('Module title is required.');
      const countRow = await env.DB.prepare(`SELECT COUNT(*) as count FROM course_modules WHERE course_id = ?`)
        .bind(courseId)
        .first<{ count: number }>();
      const id = generateId('mod');
      await env.DB.prepare(
        `INSERT INTO course_modules (id, course_id, title, description, sort_order) VALUES (?, ?, ?, ?, ?)`
      )
        .bind(id, courseId, body.title.trim(), (body.description ?? '').trim(), (countRow?.count ?? 0) + 1)
        .run();
      return json({ id, success: true }, 201);
    }

    const lessonPostMatch = path.match(/^\/api\/modules\/([^/]+)\/lessons$/);
    if (lessonPostMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Instructor privileges required.', 403);
      const moduleId = decodeURIComponent(lessonPostMatch[1]);
      const body = await readJson<{ title?: string; content_markdown?: string; duration_minutes?: number }>(request);
      if (!body?.title?.trim() || !body?.content_markdown?.trim()) return err('Lesson title and content are required.');
      const countRow = await env.DB.prepare(`SELECT COUNT(*) as count FROM lessons WHERE module_id = ?`)
        .bind(moduleId)
        .first<{ count: number }>();
      const id = generateId('les');
      await env.DB.prepare(
        `INSERT INTO lessons (id, module_id, title, content_markdown, duration_minutes, sort_order) VALUES (?, ?, ?, ?, ?, ?)`
      )
        .bind(id, moduleId, body.title.trim(), body.content_markdown.trim(), Number(body.duration_minutes) || 20, (countRow?.count ?? 0) + 1)
        .run();
      return json({ id, success: true }, 201);
    }

    const lessonCompleteMatch = path.match(/^\/api\/lessons\/([^/]+)\/complete$/);
    if (lessonCompleteMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Please sign in to record lesson completion.', 401);
      const lessonId = decodeURIComponent(lessonCompleteMatch[1]);
      const info = await env.DB.prepare(
        `SELECT cm.course_id FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id WHERE l.id = ?`
      )
        .bind(lessonId)
        .first<{ course_id: string }>();
      if (!info) return err('Lesson not found.', 404);
      const enrollment = await env.DB.prepare(`SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?`)
        .bind(user.id, info.course_id)
        .first<{ id: string }>();
      if (!enrollment) return err('Enroll in this course before completing lessons.', 400);

      await env.DB.prepare(
        `INSERT OR IGNORE INTO lesson_progress (id, enrollment_id, lesson_id) VALUES (?, ?, ?)`
      )
        .bind(generateId('lp'), enrollment.id, lessonId)
        .run();

      const totalLessons = await env.DB.prepare(
        `SELECT COUNT(*) as count FROM lessons l INNER JOIN course_modules cm ON cm.id = l.module_id WHERE cm.course_id = ?`
      )
        .bind(info.course_id)
        .first<{ count: number }>();
      const doneLessons = await env.DB.prepare(
        `SELECT COUNT(*) as count FROM lesson_progress WHERE enrollment_id = ?`
      )
        .bind(enrollment.id)
        .first<{ count: number }>();
      const percent = computeCompletionPercent(doneLessons?.count ?? 0, totalLessons?.count ?? 1);
      await env.DB.prepare(
        `UPDATE enrollments SET progress_percent = ?, status = ? WHERE id = ?`
      )
        .bind(percent, percent >= 100 ? 'in_progress' : 'in_progress', enrollment.id)
        .run();

      return json({ success: true, progress_percent: percent });
    }

    // --- Examination Questions Management (Instructor / Admin) ---
    const examQPostMatch = path.match(/^\/api\/examinations\/([^/]+)\/questions$/);
    if (examQPostMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Instructor privileges required.', 403);
      const examId = decodeURIComponent(examQPostMatch[1]);
      const body = await readJson<{
        question_type?: 'multiple_choice' | 'true_false';
        prompt?: string;
        options?: string[];
        correct_answer?: string;
        points?: number;
      }>(request);
      if (!body?.prompt?.trim() || !body?.correct_answer?.trim()) {
        return err('Question prompt and correct answer are required.');
      }
      const qType = body.question_type === 'true_false' ? 'true_false' : 'multiple_choice';
      const options = qType === 'true_false' ? ['True', 'False'] : (body.options ?? []).map((o) => o.trim()).filter(Boolean);
      if (options.length < 2) return err('Provide at least two answer options.');
      const countRow = await env.DB.prepare(`SELECT COUNT(*) as count FROM examination_questions WHERE examination_id = ?`)
        .bind(examId)
        .first<{ count: number }>();
      const id = generateId('q');
      await env.DB.prepare(
        `INSERT INTO examination_questions (id, examination_id, question_type, prompt, options_json, correct_answer, points, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(id, examId, qType, body.prompt.trim(), JSON.stringify(options), body.correct_answer.trim(), Number(body.points) || 25, (countRow?.count ?? 0) + 1)
        .run();
      return json({ id, success: true }, 201);
    }

    const qDeleteMatch = path.match(/^\/api\/questions\/([^/]+)$/);
    if (qDeleteMatch && method === 'DELETE') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Instructor privileges required.', 403);
      await env.DB.prepare(`DELETE FROM examination_questions WHERE id = ?`).bind(decodeURIComponent(qDeleteMatch[1])).run();
      return json({ success: true });
    }

    // --- Server-Side Examination Submission & Grading ---
    const examSubmitMatch = path.match(/^\/api\/examinations\/([^/]+)\/submit$/);
    if (examSubmitMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Please sign in to submit an examination.', 401);
      const examId = decodeURIComponent(examSubmitMatch[1]);
      const exam = await env.DB.prepare(
        `SELECT ex.*, co.certification_id, co.department_id as course_department_id
         FROM examinations ex INNER JOIN courses co ON co.id = ex.course_id WHERE ex.id = ?`
      )
        .bind(examId)
        .first<{ id: string; course_id: string; certification_id: string; course_department_id: string | null; passing_score: number; max_attempts: number }>();
      if (!exam) return err('Examination not found.', 404);

      const enrollment = await env.DB.prepare(`SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?`)
        .bind(user.id, exam.course_id)
        .first<{ id: string }>();
      if (!enrollment) return err('Enroll in this course before taking its examination.', 400);

      // Unlimited attempts are allowed across all academy examinations.
      const attemptCount = await env.DB.prepare(
        `SELECT COUNT(*) as count FROM examination_attempts WHERE examination_id = ? AND user_id = ?`
      )
        .bind(examId, user.id)
        .first<{ count: number }>();
      const nextAttempt = (attemptCount?.count ?? 0) + 1;

      const body = await readJson<{ answers?: Record<string, string> }>(request);
      const answers = body?.answers ?? {};
      const questions = await env.DB.prepare(
        `SELECT id, correct_answer, points FROM examination_questions WHERE examination_id = ? ORDER BY sort_order ASC`
      )
        .bind(examId)
        .all<{ id: string; correct_answer: string; points: number }>();

      const requiredScore = Math.min(exam.passing_score || 71, 71);
      const grading = gradeExamination(questions.results, answers, requiredScore);
      const passedStrict = grading.score_percent > 70 && grading.passed;
      const attemptId = generateId('att');
      await env.DB.prepare(
        `INSERT INTO examination_attempts (id, examination_id, user_id, attempt_number, answers_json, score_percent, passed)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(attemptId, examId, user.id, nextAttempt, JSON.stringify(answers), grading.score_percent, passedStrict ? 1 : 0)
        .run();

      let applicationId: string | null = null;
      let pendingApproval = false;
      if (passedStrict) {
        const certMeta = await env.DB.prepare(
          `SELECT c.id, c.name, c.abbreviation, c.department_id, c.is_community_wide
           FROM certifications c WHERE c.id = ?`
        )
          .bind(exam.certification_id)
          .first<{ id: string; name: string; abbreviation: string; department_id: string | null; is_community_wide: number }>();

        if (
          user.role_code !== 'admin' &&
          user.department_id &&
          certMeta?.department_id &&
          certMeta.department_id !== user.department_id &&
          certMeta.is_community_wide !== 1
        ) {
          return err('You can only certify in your own department or Community-Wide tracks.', 403);
        }

        await env.DB.prepare(
          `UPDATE enrollments SET status = 'completed', progress_percent = 100, completed_at = datetime('now') WHERE id = ?`
        )
          .bind(enrollment.id)
          .run();

        const tierRow =
          (await env.DB.prepare(
            `SELECT id, name FROM certification_tiers WHERE certification_id = ? AND min_exam_score <= ? ORDER BY tier_order DESC LIMIT 1`
          )
            .bind(exam.certification_id, grading.score_percent)
            .first<{ id: string; name: string }>()) ??
          (await env.DB.prepare(
            `SELECT id, name FROM certification_tiers WHERE certification_id = ? ORDER BY tier_order ASC LIMIT 1`
          )
            .bind(exam.certification_id)
            .first<{ id: string; name: string }>());

        // Queue a pending application for the department supervisor (no auto-issuance).
        const existingPending = await env.DB.prepare(
          `SELECT id, exam_score FROM certification_applications
           WHERE user_id = ? AND certification_id = ? AND status = 'pending' LIMIT 1`
        )
          .bind(user.id, exam.certification_id)
          .first<{ id: string; exam_score: number | null }>();

        const appNotes = `Passed written exam on attempt ${nextAttempt} with ${grading.score_percent}%. Field training assumed completed (roleplay). Awaiting department supervisor approval.`;
        if (existingPending) {
          applicationId = existingPending.id;
          await env.DB.prepare(
            `UPDATE certification_applications
             SET tier_id = ?, course_id = ?, exam_score = MAX(COALESCE(exam_score, 0), ?), notes = ?
             WHERE id = ?`
          )
            .bind(tierRow?.id ?? null, exam.course_id, grading.score_percent, appNotes, existingPending.id)
            .run();
        } else {
          applicationId = generateId('app');
          await env.DB.prepare(
            `INSERT INTO certification_applications (id, user_id, certification_id, tier_id, course_id, application_type, status, exam_score, notes)
             VALUES (?, ?, ?, ?, ?, 'initial', 'pending', ?, ?)`
          )
            .bind(applicationId, user.id, exam.certification_id, tierRow?.id ?? null, exam.course_id, grading.score_percent, appNotes)
            .run();
        }
        pendingApproval = true;

        await logAudit(env, user, user.email, 'CERTIFICATE_APPLICATION_QUEUED', 'application', applicationId, {
          certification_id: exam.certification_id,
          department_id: certMeta?.department_id ?? user.department_id,
          score_percent: grading.score_percent,
          attempt_number: nextAttempt,
        });
      }

      await logAudit(env, user, user.email, 'EXAM_SUBMITTED', 'examination', examId, {
        attempt_number: nextAttempt,
        score_percent: grading.score_percent,
        passed: passedStrict,
      });

      return json({
        attempt_id: attemptId,
        attempt_number: nextAttempt,
        application_id: applicationId,
        pending_approval: pendingApproval,
        certificate_number: null,
        certificate: null,
        ...grading,
        passed: passedStrict,
      });
    }

    // --- Member Personal Data ---
    if (path === '/api/my/certificates' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Authentication required.', 401);
      const rows = await env.DB.prepare(
        `SELECT ct.*, c.name as certification_name, c.abbreviation as certification_abbreviation,
                d.code as department_code, d.name as department_name,
                d.primary_color as department_primary_color, d.secondary_color as department_secondary_color,
                d.accent_color as department_accent_color
         FROM certificates ct
         INNER JOIN certifications c ON c.id = ct.certification_id
         LEFT JOIN departments d ON d.id = ct.department_id
         WHERE ct.user_id = ? ORDER BY ct.issued_at DESC`
      )
        .bind(user.id)
        .all<Record<string, unknown>>();
      return json({ certificates: rows.results.map((r) => decorateCert(r as { status: string; expires_at?: string | null })) });
    }

    if (path === '/api/my/enrollments' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Authentication required.', 401);
      const rows = await env.DB.prepare(
        `SELECT e.*, co.title as course_title, co.code as course_code, co.duration_hours,
                c.name as certification_name, c.abbreviation as certification_abbreviation,
                d.code as department_code
         FROM enrollments e
         INNER JOIN courses co ON co.id = e.course_id
         INNER JOIN certifications c ON c.id = co.certification_id
         LEFT JOIN departments d ON d.id = co.department_id
         WHERE e.user_id = ? ORDER BY e.enrolled_at DESC`
      )
        .bind(user.id)
        .all();
      return json({ enrollments: rows.results });
    }

    if (path === '/api/my/applications' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Authentication required.', 401);
      const rows = await env.DB.prepare(
        `SELECT a.*, c.name as certification_name, c.abbreviation as certification_abbreviation,
                d.code as department_code, t.name as tier_name
         FROM certification_applications a
         INNER JOIN certifications c ON c.id = a.certification_id
         LEFT JOIN departments d ON d.id = c.department_id
         LEFT JOIN certification_tiers t ON t.id = a.tier_id
         WHERE a.user_id = ? ORDER BY a.created_at DESC`
      )
        .bind(user.id)
        .all();
      return json({ applications: rows.results });
    }

    // --- Certification Applications & Renewals ---
    if (path === '/api/applications' && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user) return err('Authentication required.', 401);
      const body = await readJson<{
        certification_id?: string;
        application_type?: 'initial' | 'renewal';
        notes?: string;
      }>(request);
      if (!body?.certification_id) return err('Certification ID is required.');
      const id = generateId('app');
      await env.DB.prepare(
        `INSERT INTO certification_applications (id, user_id, certification_id, application_type, status, notes)
         VALUES (?, ?, ?, ?, 'pending', ?)`
      )
        .bind(id, user.id, body.certification_id, body.application_type === 'renewal' ? 'renewal' : 'initial', (body.notes ?? '').trim())
        .run();
      await logAudit(env, user, user.email, 'APPLICATION_SUBMITTED', 'application', id, { type: body.application_type });
      return json({ id, success: true }, 201);
    }

    if (path === '/api/applications' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Staff privileges required.', 403);
      const isDeptScoped = user.role_code !== 'admin' && Boolean(user.department_id);
      const rows = isDeptScoped
        ? await env.DB.prepare(
            `SELECT a.*, u.full_name as applicant_name, u.email as applicant_email,
                    c.name as certification_name, c.abbreviation as certification_abbreviation,
                    d.code as department_code, t.name as tier_name
             FROM certification_applications a
             INNER JOIN users u ON u.id = a.user_id
             INNER JOIN certifications c ON c.id = a.certification_id
             LEFT JOIN departments d ON d.id = COALESCE(c.department_id, u.department_id)
             LEFT JOIN certification_tiers t ON t.id = a.tier_id
             WHERE COALESCE(c.department_id, u.department_id) = ?
             ORDER BY CASE a.status WHEN 'pending' THEN 0 ELSE 1 END, a.created_at DESC`
          )
            .bind(user.department_id)
            .all()
        : await env.DB.prepare(
            `SELECT a.*, u.full_name as applicant_name, u.email as applicant_email,
                    c.name as certification_name, c.abbreviation as certification_abbreviation,
                    d.code as department_code, t.name as tier_name
             FROM certification_applications a
             INNER JOIN users u ON u.id = a.user_id
             INNER JOIN certifications c ON c.id = a.certification_id
             LEFT JOIN departments d ON d.id = COALESCE(c.department_id, u.department_id)
             LEFT JOIN certification_tiers t ON t.id = a.tier_id
             ORDER BY CASE a.status WHEN 'pending' THEN 0 ELSE 1 END, a.created_at DESC`
          ).all();
      return json({ applications: rows.results });
    }

    const appReviewMatch = path.match(/^\/api\/applications\/([^/]+)\/review$/);
    if (appReviewMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canReviewDepartmentPersonnel(user.role_code)) {
        return err('Department supervisor or administrator privileges required to approve or reject certificates.', 403);
      }
      const appId = decodeURIComponent(appReviewMatch[1]);
      const body = await readJson<{ decision?: 'approved' | 'rejected'; reviewer_notes?: string; tier_id?: string }>(request);
      if (body?.decision !== 'approved' && body?.decision !== 'rejected') {
        return err('Decision must be approved or rejected.');
      }
      const appRow = await env.DB.prepare(
        `SELECT a.*, u.full_name as applicant_name, u.department_id as user_dept_id,
                c.expiration_days, c.issuing_authority, c.department_id as cert_dept_id
         FROM certification_applications a
         INNER JOIN users u ON u.id = a.user_id
         INNER JOIN certifications c ON c.id = a.certification_id
         WHERE a.id = ?`
      )
        .bind(appId)
        .first<Record<string, unknown>>();
      if (!appRow) return err('Application not found.', 404);
      if (appRow.status !== 'pending') return err('Application has already been reviewed.', 409);

      const effectiveDeptId = (appRow.cert_dept_id || appRow.user_dept_id) as string | null;
      if (user.role_code !== 'admin' && user.department_id && effectiveDeptId && effectiveDeptId !== user.department_id) {
        return err('Supervisors can only review certification applications for their own department.', 403);
      }

      await env.DB.prepare(
        `UPDATE certification_applications SET status = ?, reviewer_id = ?, reviewer_notes = ?, reviewed_at = datetime('now') WHERE id = ?`
      )
        .bind(body.decision, user.id, (body.reviewer_notes ?? '').trim(), appId)
        .run();

      let issuedCertificateNumber: string | null = null;
      if (body.decision === 'approved') {
        const chosenTierId = body.tier_id || (appRow.tier_id as string | null);
        const tier = chosenTierId
          ? await env.DB.prepare(`SELECT id, name FROM certification_tiers WHERE id = ?`).bind(chosenTierId).first<{ id: string; name: string }>()
          : await env.DB.prepare(`SELECT id, name FROM certification_tiers WHERE certification_id = ? ORDER BY tier_order ASC LIMIT 1`)
              .bind(appRow.certification_id)
              .first<{ id: string; name: string }>();

        const deptId = (appRow.cert_dept_id || appRow.user_dept_id) as string | null;
        const dept = deptId
          ? await env.DB.prepare(`SELECT signatory_name, signatory_title FROM departments WHERE id = ?`).bind(deptId).first<{ signatory_name: string; signatory_title: string }>()
          : null;

        const nowIso = new Date().toISOString();
        const expiresAt = calculateExpirationDate(nowIso, Number(appRow.expiration_days) || 730);
        issuedCertificateNumber = generateCertificateNumber();
        const certId = generateId('crt');
        await env.DB.prepare(
          `INSERT INTO certificates (
             id, certificate_number, user_id, holder_name, certification_id, department_id,
             tier_id, tier_name, status, issued_at, expires_at, issuing_authority,
             authorized_signatory, signatory_title, issued_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            certId,
            issuedCertificateNumber,
            appRow.user_id,
            appRow.applicant_name,
            appRow.certification_id,
            deptId,
            tier?.id ?? null,
            tier?.name ?? 'Tier I – Basic',
            nowIso,
            expiresAt,
            appRow.issuing_authority,
            dept?.signatory_name ?? user.full_name,
            dept?.signatory_title ?? 'Authorized Academy Signatory (Fictional)',
            user.id
          )
          .run();

        await env.DB.prepare(
          `INSERT INTO certificate_events (id, certificate_id, event_type, actor_id, actor_name, reason, previous_status, new_status)
           VALUES (?, ?, 'ISSUED', ?, ?, ?, NULL, 'VALID')`
        )
          .bind(generateId('ce'), certId, user.id, user.full_name, `Approved application (${appRow.application_type}).`)
          .run();
      }

      await logAudit(env, user, user.email, `APPLICATION_${body.decision.toUpperCase()}`, 'application', appId, {
        issued_certificate_number: issuedCertificateNumber,
      });

      return json({ success: true, certificate_number: issuedCertificateNumber });
    }

    // --- Certificates Management (Staff & Admin) ---
    if (path === '/api/certificates' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Staff privileges required.', 403);
      const q = (url.searchParams.get('q') ?? '').trim();
      const statusFilter = (url.searchParams.get('status') ?? '').trim().toUpperCase();
      const deptFilter = (url.searchParams.get('department') ?? '').trim().toUpperCase();

      const isDeptScoped = user.role_code !== 'admin' && Boolean(user.department_id);
      const rows = isDeptScoped
        ? await env.DB.prepare(
            `SELECT ct.*, c.name as certification_name, c.abbreviation as certification_abbreviation,
                    d.code as department_code, d.name as department_name,
                    d.primary_color as department_primary_color, d.secondary_color as department_secondary_color,
                    d.accent_color as department_accent_color
             FROM certificates ct
             INNER JOIN certifications c ON c.id = ct.certification_id
             LEFT JOIN departments d ON d.id = ct.department_id
             WHERE ct.department_id = ?
             ORDER BY ct.issued_at DESC`
          )
            .bind(user.department_id)
            .all<Record<string, unknown>>()
        : await env.DB.prepare(
            `SELECT ct.*, c.name as certification_name, c.abbreviation as certification_abbreviation,
                    d.code as department_code, d.name as department_name,
                    d.primary_color as department_primary_color, d.secondary_color as department_secondary_color,
                    d.accent_color as department_accent_color
             FROM certificates ct
             INNER JOIN certifications c ON c.id = ct.certification_id
             LEFT JOIN departments d ON d.id = ct.department_id
             ORDER BY ct.issued_at DESC`
          ).all<Record<string, unknown>>();

      let list = rows.results.map((r) => decorateCert(r as { status: string; expires_at?: string | null }));
      if (q) {
        const lower = q.toLowerCase();
        list = list.filter(
          (r) =>
            String((r as Record<string, unknown>).certificate_number).toLowerCase().includes(lower) ||
            String((r as Record<string, unknown>).holder_name).toLowerCase().includes(lower) ||
            String((r as Record<string, unknown>).certification_abbreviation).toLowerCase().includes(lower)
        );
      }
      if (statusFilter && statusFilter !== 'ALL') {
        list = list.filter((r) => r.effective_status === statusFilter);
      }
      if (deptFilter && deptFilter !== 'ALL') {
        list = list.filter((r) => String((r as Record<string, unknown>).department_code || '').toUpperCase() === deptFilter);
      }
      return json({ certificates: list });
    }

    if (path === '/api/certificates' && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Instructor, supervisor, or admin privileges required.', 403);
      const body = await readJson<{
        user_id?: string;
        certification_id?: string;
        tier_id?: string;
        department_id?: string | null;
        reason?: string;
      }>(request);
      if (!body?.user_id || !body?.certification_id) return err('Recipient and certification are required.');

      const recipient = await env.DB.prepare(`SELECT id, full_name, department_id FROM users WHERE id = ?`)
        .bind(body.user_id)
        .first<{ id: string; full_name: string; department_id: string | null }>();
      if (!recipient) return err('Recipient user not found.', 404);

      const cert = await env.DB.prepare(`SELECT * FROM certifications WHERE id = ?`)
        .bind(body.certification_id)
        .first<Record<string, unknown>>();
      if (!cert) return err('Certification not found.', 404);

      const tier = body.tier_id
        ? await env.DB.prepare(`SELECT id, name FROM certification_tiers WHERE id = ?`).bind(body.tier_id).first<{ id: string; name: string }>()
        : await env.DB.prepare(`SELECT id, name FROM certification_tiers WHERE certification_id = ? ORDER BY tier_order ASC LIMIT 1`)
            .bind(body.certification_id)
            .first<{ id: string; name: string }>();

      const deptId = body.department_id || (cert.department_id as string | null) || recipient.department_id;
      const dept = deptId
        ? await env.DB.prepare(`SELECT signatory_name, signatory_title FROM departments WHERE id = ?`).bind(deptId).first<{ signatory_name: string; signatory_title: string }>()
        : null;

      const nowIso = new Date().toISOString();
      const expiresAt = calculateExpirationDate(nowIso, Number(cert.expiration_days) || 730);
      const certNumber = generateCertificateNumber();
      const id = generateId('crt');

      await env.DB.prepare(
        `INSERT INTO certificates (
           id, certificate_number, user_id, holder_name, certification_id, department_id,
           tier_id, tier_name, status, issued_at, expires_at, issuing_authority,
           authorized_signatory, signatory_title, issued_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          certNumber,
          recipient.id,
          recipient.full_name,
          body.certification_id,
          deptId,
          tier?.id ?? null,
          tier?.name ?? 'Tier I – Basic',
          nowIso,
          expiresAt,
          cert.issuing_authority,
          dept?.signatory_name ?? user.full_name,
          dept?.signatory_title ?? 'Authorized Academy Signatory (Fictional)',
          user.id
        )
        .run();

      await env.DB.prepare(
        `INSERT INTO certificate_events (id, certificate_id, event_type, actor_id, actor_name, reason, previous_status, new_status)
         VALUES (?, ?, 'ISSUED', ?, ?, ?, NULL, 'VALID')`
      )
        .bind(generateId('ce'), id, user.id, user.full_name, (body.reason ?? 'Authorized academy issuance.').trim())
        .run();

      await logAudit(env, user, user.email, 'CERTIFICATE_ISSUED', 'certificate', id, {
        certificate_number: certNumber,
        holder: recipient.full_name,
      });

      return json({ id, certificate_number: certNumber, success: true }, 201);
    }

    const certActionMatch = path.match(/^\/api\/certificates\/([^/]+)\/action$/);
    if (certActionMatch && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canReviewDepartmentPersonnel(user.role_code)) {
        return err('Supervisor or administrator privileges required.', 403);
      }
      const id = decodeURIComponent(certActionMatch[1]);
      const body = await readJson<{ action?: 'renew' | 'suspend' | 'reinstate' | 'revoke'; reason?: string }>(request);
      const action = body?.action;
      if (!action || !['renew', 'suspend', 'reinstate', 'revoke'].includes(action)) {
        return err('Action must be renew, suspend, reinstate, or revoke.');
      }

      const existing = await env.DB.prepare(
        `SELECT ct.*, c.expiration_days FROM certificates ct INNER JOIN certifications c ON c.id = ct.certification_id WHERE ct.id = ?`
      )
        .bind(id)
        .first<{ id: string; certificate_number: string; department_id: string | null; status: string; expiration_days: number }>();
      if (!existing) return err('Certificate not found.', 404);
      if (user.role_code !== 'admin' && user.department_id && existing.department_id && existing.department_id !== user.department_id) {
        return err('Supervisors can only suspend, revoke, reinstate, or renew certificates in their own department.', 403);
      }

      const reason = (body?.reason ?? '').trim() || `Administrative ${action} action.`;
      let newStatus = existing.status;
      let eventType = 'RENEWED';
      let newExpiresAt: string | null | undefined = undefined;

      if (action === 'renew') {
        newStatus = 'VALID';
        eventType = 'RENEWED';
        newExpiresAt = calculateExpirationDate(new Date().toISOString(), existing.expiration_days || 730);
      } else if (action === 'suspend') {
        newStatus = 'SUSPENDED';
        eventType = 'SUSPENDED';
      } else if (action === 'reinstate') {
        newStatus = 'VALID';
        eventType = 'REINSTATED';
      } else if (action === 'revoke') {
        newStatus = 'REVOKED';
        eventType = 'REVOKED';
      }

      if (newExpiresAt !== undefined) {
        await env.DB.prepare(
          `UPDATE certificates SET status = ?, expires_at = ?, status_reason = ?, updated_at = datetime('now') WHERE id = ?`
        )
          .bind(newStatus, newExpiresAt, action === 'renew' ? null : reason, id)
          .run();
      } else {
        await env.DB.prepare(
          `UPDATE certificates SET status = ?, status_reason = ?, updated_at = datetime('now') WHERE id = ?`
        )
          .bind(newStatus, action === 'reinstate' ? null : reason, id)
          .run();
      }

      await env.DB.prepare(
        `INSERT INTO certificate_events (id, certificate_id, event_type, actor_id, actor_name, reason, previous_status, new_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(generateId('ce'), id, eventType, user.id, user.full_name, reason, existing.status, newStatus)
        .run();

      await logAudit(env, user, user.email, `CERTIFICATE_${eventType}`, 'certificate', id, {
        certificate_number: existing.certificate_number,
        reason,
      });

      return json({ success: true, status: newStatus });
    }

    // --- Personnel (Supervisor & Admin) ---
    if (path === '/api/personnel' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Staff privileges required.', 403);
      const deptId = url.searchParams.get('department_id')?.trim();
      const rows = deptId
        ? await env.DB.prepare(
            `SELECT u.id, u.email, u.full_name, u.badge_number, u.rank_title, u.role_code, u.department_id,
                    d.code as department_code, d.name as department_name, u.is_active, u.created_at
             FROM users u LEFT JOIN departments d ON d.id = u.department_id
             WHERE u.department_id = ? ORDER BY u.full_name ASC`
          )
            .bind(deptId)
            .all()
        : await env.DB.prepare(
            `SELECT u.id, u.email, u.full_name, u.badge_number, u.rank_title, u.role_code, u.department_id,
                    d.code as department_code, d.name as department_name, u.is_active, u.created_at
             FROM users u LEFT JOIN departments d ON d.id = u.department_id
             ORDER BY u.full_name ASC`
          ).all();
      return json({ personnel: rows.results });
    }

    // --- Admin Dashboard Statistics & Audit Logs ---
    if (path === '/api/admin/stats' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user || !canIssueCertificates(user.role_code)) return err('Staff privileges required.', 403);

      const isDeptScoped = user.role_code !== 'admin' && Boolean(user.department_id);
      const memberCount = isDeptScoped
        ? await env.DB.prepare(`SELECT COUNT(*) as count FROM users WHERE department_id = ?`).bind(user.department_id).first<{ count: number }>()
        : await env.DB.prepare(`SELECT COUNT(*) as count FROM users`).first<{ count: number }>();
      const inProgress = isDeptScoped
        ? await env.DB.prepare(
            `SELECT COUNT(*) as count FROM enrollments e INNER JOIN courses co ON co.id = e.course_id
             WHERE e.status IN ('enrolled','in_progress') AND (co.department_id = ? OR co.department_id IS NULL)`
          ).bind(user.department_id).first<{ count: number }>()
        : await env.DB.prepare(`SELECT COUNT(*) as count FROM enrollments WHERE status IN ('enrolled','in_progress')`).first<{ count: number }>();
      const pendingApps = isDeptScoped
        ? await env.DB.prepare(
            `SELECT COUNT(*) as count FROM certification_applications a
             INNER JOIN users u ON u.id = a.user_id
             INNER JOIN certifications c ON c.id = a.certification_id
             WHERE a.status = 'pending' AND COALESCE(c.department_id, u.department_id) = ?`
          ).bind(user.department_id).first<{ count: number }>()
        : await env.DB.prepare(`SELECT COUNT(*) as count FROM certification_applications WHERE status = 'pending'`).first<{ count: number }>();

      const allCerts = isDeptScoped
        ? await env.DB.prepare(
            `SELECT ct.*, c.name as certification_name, c.abbreviation as certification_abbreviation,
                    d.code as department_code, d.name as department_name
             FROM certificates ct
             INNER JOIN certifications c ON c.id = ct.certification_id
             LEFT JOIN departments d ON d.id = ct.department_id
             WHERE ct.department_id = ?
             ORDER BY ct.issued_at DESC`
          ).bind(user.department_id).all<Record<string, unknown>>()
        : await env.DB.prepare(
            `SELECT ct.*, c.name as certification_name, c.abbreviation as certification_abbreviation,
                    d.code as department_code, d.name as department_name
             FROM certificates ct
             INNER JOIN certifications c ON c.id = ct.certification_id
             LEFT JOIN departments d ON d.id = ct.department_id
             ORDER BY ct.issued_at DESC`
          ).all<Record<string, unknown>>();

      const now = Date.now();
      const soonMs = 45 * 86400 * 1000;
      let active = 0;
      let expiringSoon = 0;
      let expired = 0;
      let revoked = 0;
      let suspended = 0;
      const monthCounts = new Map<string, number>();
      const deptMap = new Map<string, { count: number; active: number }>();
      const expBuckets = { 'Expired': 0, '0–30 days': 0, '31–90 days': 0, '91–365 days': 0, '> 1 year': 0 };

      const decorated = allCerts.results.map((r) => decorateCert(r as { status: string; expires_at?: string | null }));
      for (const ct of decorated) {
        const st = ct.effective_status;
        if (st === 'VALID') active++;
        else if (st === 'EXPIRED') expired++;
        else if (st === 'REVOKED') revoked++;
        else if (st === 'SUSPENDED') suspended++;

        const rec = ct as Record<string, unknown>;
        const dc = String(rec.department_code || 'COMM');
        const dm = deptMap.get(dc) ?? { count: 0, active: 0 };
        dm.count += 1;
        if (st === 'VALID') dm.active += 1;
        deptMap.set(dc, dm);

        const issuedDate = new Date(String(rec.issued_at));
        if (!Number.isNaN(issuedDate.getTime())) {
          const mKey = issuedDate.toISOString().slice(0, 7);
          monthCounts.set(mKey, (monthCounts.get(mKey) ?? 0) + 1);
        }

        if (rec.expires_at) {
          const expMs = new Date(String(rec.expires_at)).getTime() - now;
          const expDays = expMs / 86400000;
          if (st === 'VALID' && expMs > 0 && expMs <= soonMs) expiringSoon++;
          if (expMs < 0) expBuckets['Expired']++;
          else if (expDays <= 30) expBuckets['0–30 days']++;
          else if (expDays <= 90) expBuckets['31–90 days']++;
          else if (expDays <= 365) expBuckets['91–365 days']++;
          else expBuckets['> 1 year']++;
        }
      }

      const courseRates = await env.DB.prepare(
        `SELECT co.code as course,
                SUM(CASE WHEN e.status = 'completed' THEN 1 ELSE 0 END) as completed,
                SUM(CASE WHEN e.status IN ('enrolled','in_progress') THEN 1 ELSE 0 END) as active
         FROM courses co LEFT JOIN enrollments e ON e.course_id = co.id
         GROUP BY co.id ORDER BY co.code ASC LIMIT 8`
      ).all<{ course: string; completed: number; active: number }>();

      return json({
        total_members: memberCount?.count ?? 0,
        active_certificates: active,
        expiring_soon: expiringSoon,
        expired_certificates: expired,
        revoked_certificates: revoked,
        suspended_certificates: suspended,
        courses_in_progress: inProgress?.count ?? 0,
        pending_applications: pendingApps?.count ?? 0,
        certifications_by_department: Array.from(deptMap.entries()).map(([department, v]) => ({ department, ...v })),
        monthly_issued: Array.from(monthCounts.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(-10)
          .map(([month, count]) => ({ month, count })),
        course_completion_rates: courseRates.results.map((r) => ({
          course: r.course,
          completed: Number(r.completed) || 0,
          active: Number(r.active) || 0,
        })),
        expiration_trends: Object.entries(expBuckets).map(([bucket, count]) => ({ bucket, count })),
        recent_certificates: decorated.slice(0, 8),
      });
    }

    if (path === '/api/admin/audit-logs' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user || !canReviewDepartmentPersonnel(user.role_code)) return err('Supervisor or administrator privileges required.', 403);
      const rows = await env.DB.prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`).all();
      return json({ logs: rows.results });
    }

    if (path === '/api/admin/users' && method === 'GET') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const rows = await env.DB.prepare(
        `SELECT u.id, u.email, u.full_name, u.badge_number, u.rank_title, u.role_code, u.department_id,
                d.code as department_code, d.name as department_name, u.is_active, u.created_at
         FROM users u LEFT JOIN departments d ON d.id = u.department_id ORDER BY u.created_at DESC`
      ).all();
      return json({ users: rows.results });
    }

    const adminUserMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (adminUserMatch && method === 'PATCH') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const targetId = decodeURIComponent(adminUserMatch[1]);
      const body = await readJson<{ role_code?: RoleCode; department_id?: string | null; is_active?: number; rank_title?: string }>(request);
      if (body?.role_code && !['student', 'instructor', 'supervisor', 'admin'].includes(body.role_code)) {
        return err('Invalid role code.');
      }
      await env.DB.prepare(
        `UPDATE users SET
           role_code = COALESCE(?, role_code),
           department_id = COALESCE(?, department_id),
           is_active = COALESCE(?, is_active),
           rank_title = COALESCE(?, rank_title),
           updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(body?.role_code ?? null, body?.department_id ?? null, body?.is_active ?? null, body?.rank_title ?? null, targetId)
        .run();
      await logAudit(env, user, user.email, 'USER_ROLE_UPDATED', 'user', targetId, body ?? undefined);
      return json({ success: true });
    }

    // --- Brand Asset Management (R2 Storage) ---
    if (path === '/api/assets' && method === 'GET') {
      const rows = await env.DB.prepare(
        `SELECT * FROM brand_assets ORDER BY updated_at DESC`
      ).all<Record<string, unknown>>();
      return json({
        assets: rows.results.map((r) => ({ ...r, url: `/api/assets/${encodeURIComponent(String(r.r2_key))}` })),
      });
    }

    if (path === '/api/assets' && method === 'POST') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      if (!env.STORAGE) return err('R2 storage binding is not configured.', 503);

      const body = await readJson<{
        asset_key?: string;
        asset_type?: string;
        department_id?: string | null;
        label?: string;
        file_name?: string;
        content_type?: string;
        data_base64?: string;
      }>(request);

      const allowedTypes = ['image/png', 'image/webp', 'image/svg+xml'];
      const contentType = (body?.content_type ?? '').trim().toLowerCase();
      if (!allowedTypes.includes(contentType)) {
        return err('Only PNG, WebP, and SVG brand assets are accepted.');
      }
      if (!body?.data_base64 || !body?.asset_key || !body?.label || !body?.asset_type) {
        return err('Asset key, label, type, and file data are required.');
      }

      const rawBase64 = body.data_base64.includes(',') ? body.data_base64.split(',')[1] : body.data_base64;
      const binaryStr = atob(rawBase64);
      if (binaryStr.length > 2 * 1024 * 1024) {
        return err('Asset exceeds 2 MB maximum size.');
      }
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);

      const safeKey = body.asset_key.replace(/[^a-zA-Z0-9_-]/g, '_');
      const ext = contentType === 'image/svg+xml' ? 'svg' : contentType === 'image/webp' ? 'webp' : 'png';
      const r2Key = `brand_${safeKey}_${Date.now()}.${ext}`;

      await env.STORAGE.put(r2Key, bytes, { httpMetadata: { contentType } });

      const id = generateId('asset');
      await env.DB.prepare(
        `INSERT INTO brand_assets (id, asset_key, asset_type, department_id, label, file_name, content_type, r2_key, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(asset_key) DO UPDATE SET
           file_name = excluded.file_name,
           content_type = excluded.content_type,
           r2_key = excluded.r2_key,
           label = excluded.label,
           uploaded_by = excluded.uploaded_by,
           updated_at = datetime('now')`
      )
        .bind(id, safeKey, body.asset_type, body.department_id || null, body.label.trim(), body.file_name ?? r2Key, contentType, r2Key, user.id)
        .run();

      // Automatically link department logos/seals when uploaded
      if (body.department_id && body.asset_type === 'department_logo') {
        await env.DB.prepare(`UPDATE departments SET logo_url = ?, updated_at = datetime('now') WHERE id = ?`)
          .bind(`/api/assets/${encodeURIComponent(r2Key)}`, body.department_id)
          .run();
      } else if (body.department_id && body.asset_type === 'department_seal') {
        await env.DB.prepare(`UPDATE departments SET seal_url = ?, updated_at = datetime('now') WHERE id = ?`)
          .bind(`/api/assets/${encodeURIComponent(r2Key)}`, body.department_id)
          .run();
      }

      await logAudit(env, user, user.email, 'BRAND_ASSET_UPLOADED', 'brand_asset', safeKey, { content_type: contentType });
      return json({ success: true, url: `/api/assets/${encodeURIComponent(r2Key)}`, r2_key: r2Key }, 201);
    }

    const assetGetMatch = path.match(/^\/api\/assets\/([^/]+)$/);
    if (assetGetMatch && method === 'GET') {
      if (!env.STORAGE) return err('Storage not configured.', 503);
      const r2Key = decodeURIComponent(assetGetMatch[1]);
      if (r2Key.includes('..') || r2Key.includes('/') || r2Key.includes('\\')) {
        return err('Invalid asset key.', 400);
      }
      const obj = await env.STORAGE.get(r2Key);
      if (!obj) return err('Asset not found.', 404);
      const buf = await obj.arrayBuffer();
      const ct = obj.httpMetadata?.contentType || 'application/octet-stream';
      const headers: Record<string, string> = {
        'Content-Type': ct,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400',
      };
      if (ct === 'image/svg+xml') {
        headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'";
      }
      return new Response(buf, { status: 200, headers });
    }

    const assetDeleteMatch = path.match(/^\/api\/assets\/id\/([^/]+)$/);
    if (assetDeleteMatch && method === 'DELETE') {
      const user = await getAuthUser(request, env);
      if (!user || !canManageCatalog(user.role_code)) return err('Administrator privileges required.', 403);
      const assetId = decodeURIComponent(assetDeleteMatch[1]);
      const row = await env.DB.prepare(`SELECT r2_key FROM brand_assets WHERE id = ?`).bind(assetId).first<{ r2_key: string }>();
      if (!row) return err('Asset not found.', 404);
      if (env.STORAGE) await env.STORAGE.delete(row.r2_key);
      await env.DB.prepare(`DELETE FROM brand_assets WHERE id = ?`).bind(assetId).run();
      await logAudit(env, user, user.email, 'BRAND_ASSET_DELETED', 'brand_asset', assetId);
      return json({ success: true });
    }

    return err(`API route not found: ${method} ${path}`, 404);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Internal server error';
    return json({ error: message }, 500);
  }
}
