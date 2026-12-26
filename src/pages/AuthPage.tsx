import { FormEvent, useEffect, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { apiRequest, setAuthToken } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { Department, UserProfile } from '../shared/types';

interface AuthPageProps {
  departments: Department[];
  initialMode?: 'login' | 'register' | 'setup';
  onAuthenticated: (user: UserProfile) => void;
  onNavigate: (path: string) => void;
}

export function AuthPage({ departments, initialMode = 'login', onAuthenticated }: AuthPageProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register' | 'setup'>(initialMode);
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [badgeNumber, setBadgeNumber] = useState('');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{ admin_claimed: boolean }>('/api/auth/status')
      .then((res) => {
        setAdminClaimed(res.admin_claimed);
        if (!res.admin_claimed && initialMode === 'setup') {
          setMode('setup');
        }
      })
      .catch(() => {
        setAdminClaimed(true);
      });
  }, [initialMode]);

  useEffect(() => {
    if (!departmentId && departments.length > 0) {
      setDepartmentId(departments[0].id);
    }
  }, [departments, departmentId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: {
            email,
            password,
            full_name: fullName,
            department_id: departmentId || null,
            badge_number: badgeNumber || null,
          },
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/bootstrap-admin', {
          method: 'POST',
          body: { email, full_name: fullName, password },
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[520px] mx-auto px-6 py-14">
      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
        <div className="bg-[#0B1F3A] px-8 py-6 text-white flex items-center gap-4">
          <BrandMark code="MDPSA" size={46} className="bg-white p-0.5 rounded-full" />
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#CFB05C] uppercase">
              {t('auth.kicker')}
            </p>
            <h1 className="font-serif text-xl font-semibold text-white">
              {mode === 'login'
                ? t('auth.signin_tab')
                : mode === 'register'
                  ? t('auth.submit_register')
                  : t('auth.claim_tab')}
            </h1>
          </div>
        </div>

        <div className="px-8 pt-5 border-b border-slate-200 flex gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`pb-3 border-b-2 transition-colors ${mode === 'login' ? 'border-[#0B1F3A] text-[#0B1F3A]' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t('auth.signin_tab')}
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(null); }}
            className={`pb-3 border-b-2 transition-colors ${mode === 'register' ? 'border-[#0B1F3A] text-[#0B1F3A]' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t('auth.register_tab')}
          </button>
          {!adminClaimed && (
            <button
              type="button"
              onClick={() => { setMode('setup'); setError(null); }}
              className={`pb-3 border-b-2 transition-colors ${mode === 'setup' ? 'border-[#9A7726] text-[#9A7726]' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              {t('auth.claim_tab')}
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-4">
          {!adminClaimed && mode === 'login' && (
            <div className="text-xs text-[#0B1F3A] bg-[#CFB05C]/15 border border-[#B8933A]/40 p-3 rounded-sm leading-relaxed flex flex-wrap items-center justify-between gap-2">
              <span>No Academy Administrator configured yet. Create the first admin to unlock the Supervisor &amp; Admin console.</span>
              <button
                type="button"
                onClick={() => { setMode('setup'); setError(null); }}
                className="font-semibold underline underline-offset-2 text-[#0B1F3A] hover:text-[#9A7726] whitespace-nowrap"
              >
                {t('auth.claim_tab')}
              </button>
            </div>
          )}

          {mode === 'setup' && (
            <p className="text-xs text-slate-700 bg-[#F6F7F9] border border-slate-200 p-3 rounded-sm leading-relaxed">
              No Academy Administrator password is configured yet. Create the initial administrator account below. Once claimed, this setup tab permanently locks and you can assign Department Supervisors under Personnel &amp; Roles.
            </p>
          )}

          {error && (
            <div role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-sm">
              {error}
            </div>
          )}

          {(mode === 'register' || mode === 'setup') && (
            <div>
              <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t('auth.fullname')}
              </label>
              <input
                id="auth-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jordan Ellis"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t('auth.email')}
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="member@mdpsa-roleplay.org"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t('auth.password')}
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'login' ? 1 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'login' ? 'Enter password' : 'Min 8 characters with letters & numbers'}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="auth-dept" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t('auth.department')}
                </label>
                <select
                  id="auth-dept"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white focus:border-[#0B1F3A] focus:outline-none"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.short_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="auth-badge" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t('auth.badge')}
                </label>
                <input
                  id="auth-badge"
                  type="text"
                  value={badgeNumber}
                  onChange={(e) => setBadgeNumber(e.target.value)}
                  placeholder="MD-5120"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-[#0B1F3A] focus:outline-none font-mono"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm transition-colors disabled:opacity-60"
          >
            {submitting
              ? '...'
              : mode === 'login'
                ? t('auth.submit_login')
                : mode === 'register'
                  ? t('auth.submit_register')
                  : t('auth.submit_setup')}
          </button>

          {!adminClaimed && mode === 'login' && (
            <p className="text-xs text-center text-slate-600 pt-2">
              First time launching this academy instance?{' '}
              <button
                type="button"
                onClick={() => { setMode('setup'); setError(null); }}
                className="font-semibold text-[#9A7726] underline underline-offset-2"
              >
                Claim Administrator Account
              </button>
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
